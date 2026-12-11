"""University supervisor management, deactivation link-closure, and CSV/Excel export service."""

import csv
from datetime import datetime, timezone
import io
import logging
import uuid

from openpyxl import Workbook
from openpyxl.styles import Font
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from starlette import status

from app.auth.policies import require_same_tenant
from app.core.config import Settings
from app.core.exceptions import AppError
from app.models.department import Department
from app.models.enums import UserRole, UserStatus
from app.models.university import University
from app.models.university_supervisor import UniversitySupervisor
from app.models.user import User
from app.repositories.department_repository import DepartmentRepository
from app.repositories.supervisor_link_repository import SupervisorLinkRepository
from app.repositories.supervisor_repository import SupervisorRepository
from app.repositories.user_repository import UserRepository
from app.schemas.enrollment import (
    SupervisorCreateRequest,
    SupervisorExportFormat,
    SupervisorPublic,
    SupervisorUpdateRequest,
)
from app.services.user_lifecycle import (
    create_pending_user,
    issue_active_reset_code,
    regenerate_pending_activation_code,
    set_invited_user_deactivated,
)

logger = logging.getLogger(__name__)


def _sanitize_spreadsheet_cell(value: str) -> str:
    """Neutralize spreadsheet formula prefixes (CWE-1236) while keeping standard phone numbers intact."""
    if value.startswith(("=", "@", "\t", "\r")):
        return f"'{value}"
    return value


def _to_supervisor_public(
    supervisor: UniversitySupervisor,
    user: User,
    department: Department,
    university_name: str | None = None,
) -> SupervisorPublic:
    return SupervisorPublic(
        id=supervisor.id,
        user_id=supervisor.user_id,
        university_id=supervisor.university_id,
        university_name=university_name,
        department_id=supervisor.department_id,
        department_name=department.name,
        supervisor_code=supervisor.supervisor_code,
        full_name=supervisor.full_name,
        email=user.email,
        phone=supervisor.phone,
        user_status=user.status,
        status_reason=user.status_reason,
        last_login_at=user.last_login_at,
        created_at=supervisor.created_at,
        updated_at=supervisor.updated_at,
    )


class SupervisorService:
    """Business logic for University Admin supervisor registry, export, and supervisor self-view."""

    def __init__(self, db: Session, settings: Settings) -> None:
        self.db = db
        self.settings = settings
        self.supervisor_repo = SupervisorRepository(db)
        self.dept_repo = DepartmentRepository(db)
        self.user_repo = UserRepository(db)
        self.link_repo = SupervisorLinkRepository(db)

    def _validate_active_own_department(
        self,
        actor: User,
        university_id: uuid.UUID,
        department_id: uuid.UUID,
    ) -> Department:
        dept = self.dept_repo.get_by_id(department_id)
        if dept is None:
            raise AppError(
                code="DEPARTMENT_NOT_FOUND",
                message="Selected department was not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        require_same_tenant(actor, university_id, dept.university_id)
        if not dept.is_active:
            raise AppError(
                code="DEPARTMENT_INACTIVE",
                message="Selected department is inactive. Choose an active department.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        return dept

    def _get_scoped_supervisor(
        self,
        actor: User,
        university: University,
        supervisor_id: uuid.UUID,
    ) -> tuple[UniversitySupervisor, User, Department]:
        sup = self.supervisor_repo.get_by_id(supervisor_id, for_update=True)
        if sup is None:
            raise AppError(
                code="SUPERVISOR_NOT_FOUND",
                message="Supervisor record was not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        require_same_tenant(actor, university.id, sup.university_id)
        user = self.user_repo.get_by_id(sup.user_id, for_update=True)
        dept = self.dept_repo.get_by_id(sup.department_id)
        if user is None or dept is None:
            raise AppError(
                code="SUPERVISOR_NOT_FOUND",
                message="Supervisor account record is incomplete.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        return sup, user, dept

    def get_own_supervisor_profile(self, actor: User) -> SupervisorPublic:
        """Return authenticated UNIVERSITY_SUPERVISOR's own profile (SRS Section 9)."""
        row = self.supervisor_repo.get_by_user_id(actor.id)
        if row is None:
            raise AppError(
                code="SUPERVISOR_NOT_FOUND",
                message="Supervisor profile was not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        return _to_supervisor_public(row[0], row[1], row[2], university_name=row[3].name)

    def list_supervisors(
        self,
        university_id: uuid.UUID,
        *,
        department_id: uuid.UUID | None = None,
        status_filter: UserStatus | None = None,
        search: str | None = None,
        page: int = 1,
        page_size: int = 20,
    ) -> tuple[list[SupervisorPublic], int]:
        """List supervisors scoped to own university."""
        rows, total = self.supervisor_repo.list_for_university(
            university_id=university_id,
            department_id=department_id,
            status_filter=status_filter,
            search=search,
            page=page,
            page_size=page_size,
        )
        return [_to_supervisor_public(sup, user, dept) for sup, user, dept in rows], total

    def create_supervisor(
        self,
        actor: User,
        university: University,
        payload: SupervisorCreateRequest,
    ) -> tuple[SupervisorPublic, str, datetime]:
        """Register a university supervisor with unique supervisor ID, email, and activation code."""
        dept = self._validate_active_own_department(actor, university.id, payload.department_id)
        if (
            self.supervisor_repo.get_by_university_and_code(university.id, payload.supervisor_code)
            is not None
        ):
            raise AppError(
                code="SUPERVISOR_CODE_EXISTS",
                message="A supervisor with this Supervisor ID already exists in your university.",
                status_code=status.HTTP_409_CONFLICT,
            )

        user, raw_code, expires_at = create_pending_user(
            db=self.db,
            settings=self.settings,
            actor_id=actor.id,
            email=str(payload.email),
            full_name=payload.full_name,
            role=UserRole.UNIVERSITY_SUPERVISOR,
            status_reason="Registered by University Admin",
            university_id=university.id,
        )
        supervisor = UniversitySupervisor(
            user_id=user.id,
            university_id=university.id,
            department_id=dept.id,
            supervisor_code=payload.supervisor_code,
            full_name=payload.full_name,
            phone=payload.phone,
            created_by=actor.id,
            updated_by=actor.id,
        )
        try:
            self.supervisor_repo.create(supervisor)
            self.db.commit()
        except IntegrityError as exc:
            self.db.rollback()
            raise AppError(
                code="DUPLICATE_SUPERVISOR",
                message="Email or Supervisor ID already exists.",
                status_code=status.HTTP_409_CONFLICT,
            ) from exc

        self.db.refresh(user)
        self.db.refresh(supervisor)
        return _to_supervisor_public(supervisor, user, dept, university.name), raw_code, expires_at

    def update_supervisor(
        self,
        actor: User,
        university: University,
        supervisor_id: uuid.UUID,
        payload: SupervisorUpdateRequest,
    ) -> SupervisorPublic:
        """Edit supervisor details within own verified university."""
        sup, user, dept = self._get_scoped_supervisor(actor, university, supervisor_id)
        if "supervisor_code" in payload.model_fields_set and payload.supervisor_code is not None:
            conflict = self.supervisor_repo.get_by_university_and_code(
                university.id,
                payload.supervisor_code,
                exclude_id=sup.id,
            )
            if conflict is not None:
                raise AppError(
                    code="SUPERVISOR_CODE_EXISTS",
                    message="A supervisor with this Supervisor ID already exists in your university.",
                    status_code=status.HTTP_409_CONFLICT,
                )
            sup.supervisor_code = payload.supervisor_code
        if "department_id" in payload.model_fields_set and payload.department_id is not None:
            dept = self._validate_active_own_department(actor, university.id, payload.department_id)
            sup.department_id = dept.id
        if "full_name" in payload.model_fields_set and payload.full_name is not None:
            sup.full_name = payload.full_name
            user.full_name = payload.full_name
        if "phone" in payload.model_fields_set:
            sup.phone = payload.phone
        sup.updated_by = actor.id
        try:
            self.db.commit()
        except IntegrityError as exc:
            self.db.rollback()
            raise AppError(
                code="SUPERVISOR_CODE_EXISTS",
                message="A supervisor with this Supervisor ID already exists in your university.",
                status_code=status.HTTP_409_CONFLICT,
            ) from exc
        self.db.refresh(sup)
        self.db.refresh(user)
        return _to_supervisor_public(sup, user, dept, university.name)

    def regenerate_activation_code(
        self,
        actor: User,
        university: University,
        supervisor_id: uuid.UUID,
    ) -> tuple[uuid.UUID, str, datetime]:
        """Regenerate activation code for an unactivated supervisor (FR-IAM-10)."""
        _, user, _ = self._get_scoped_supervisor(actor, university, supervisor_id)
        user_id, raw_code, expires_at = regenerate_pending_activation_code(
            db=self.db,
            settings=self.settings,
            actor_id=actor.id,
            user=user,
        )
        self.db.commit()
        return user_id, raw_code, expires_at

    def issue_reset_code(
        self,
        actor: User,
        university: University,
        supervisor_id: uuid.UUID,
    ) -> tuple[uuid.UUID, str, datetime]:
        """Issue one-time reset code for an active supervisor (FR-IAM-13)."""
        _, user, _ = self._get_scoped_supervisor(actor, university, supervisor_id)
        user_id, raw_code, expires_at = issue_active_reset_code(
            db=self.db,
            settings=self.settings,
            actor_id=actor.id,
            user=user,
        )
        self.db.commit()
        return user_id, raw_code, expires_at

    def change_supervisor_status(
        self,
        actor: User,
        university: University,
        supervisor_id: uuid.UUID,
        deactivate: bool,
        reason: str,
    ) -> tuple[SupervisorPublic, int]:
        """Deactivate/reactivate supervisor; deactivation revokes sessions & closes open student links (FR-UNI-11)."""
        sup, user, dept = self._get_scoped_supervisor(actor, university, supervisor_id)
        set_invited_user_deactivated(
            db=self.db,
            actor_id=actor.id,
            user=user,
            deactivate=deactivate,
            reason=reason,
            label="Supervisor",
        )
        closed_link_count = 0
        if deactivate:
            now = datetime.now(timezone.utc)
            affected_student_user_ids = self.link_repo.close_open_links_for_supervisor(
                supervisor_id=sup.id,
                ended_at=now,
                end_reason="Supervisor deactivated by university administrator",
            )
            closed_link_count = len(affected_student_user_ids)
            # Stage 12 hook: notify affected_student_user_ids in-app (FR-UNI-11) after commit.
            logger.info(
                "Supervisor deactivated supervisor_id=%s closed_links=%d",
                sup.id,
                closed_link_count,
            )

        sup.updated_by = actor.id
        self.db.commit()
        self.db.refresh(sup)
        self.db.refresh(user)
        return _to_supervisor_public(sup, user, dept, university.name), closed_link_count

    def export_supervisors(
        self,
        actor: User,
        university: University,
        export_format: SupervisorExportFormat,
        department_id: uuid.UUID | None = None,
    ) -> tuple[bytes, str, str]:
        """Export registered supervisors as CSV or Excel workbook (FR-UNI-05, AC-04)."""
        if department_id is not None:
            dept = self.dept_repo.get_by_id(department_id)
            if dept is None:
                raise AppError(
                    code="DEPARTMENT_NOT_FOUND",
                    message="Selected department was not found.",
                    status_code=status.HTTP_404_NOT_FOUND,
                )
            require_same_tenant(actor, university.id, dept.university_id)

        rows = self.supervisor_repo.list_for_export(university.id, department_id=department_id)
        headers = ["Supervisor ID", "Full Name", "Department", "E-mail", "Phone", "Status"]
        formatted_rows = [
            [
                _sanitize_spreadsheet_cell(sup.supervisor_code),
                _sanitize_spreadsheet_cell(sup.full_name),
                _sanitize_spreadsheet_cell(dept.name),
                _sanitize_spreadsheet_cell(user.email),
                _sanitize_spreadsheet_cell(sup.phone or ""),
                user.status.value,
            ]
            for sup, user, dept in rows
        ]

        if export_format == SupervisorExportFormat.CSV:
            text_buf = io.StringIO()
            writer = csv.writer(text_buf)
            writer.writerow(headers)
            writer.writerows(formatted_rows)
            return (
                text_buf.getvalue().encode("utf-8"),
                "text/csv; charset=utf-8",
                'attachment; filename="supervisors.csv"',
            )

        wb = Workbook()
        ws = wb.active
        assert ws is not None
        ws.title = "Supervisors"
        ws.append(headers)
        for cell in ws[1]:
            cell.font = Font(bold=True)
        for row_vals in formatted_rows:
            ws.append(row_vals)
        byte_buf = io.BytesIO()
        wb.save(byte_buf)
        return (
            byte_buf.getvalue(),
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            'attachment; filename="supervisors.xlsx"',
        )
