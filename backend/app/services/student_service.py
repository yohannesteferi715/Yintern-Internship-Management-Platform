"""Student institutional enrollment and self-service profile / supervisor-link service."""

from datetime import datetime, timezone
import logging
import uuid

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from starlette import status

from app.auth.policies import require_same_tenant
from app.core.config import Settings
from app.core.exceptions import AppError
from app.core.rate_limit import rate_limiter
from app.core.security import hash_password
from app.models.department import Department
from app.models.enums import UserRole, UserStatus
from app.models.institutional_membership import InstitutionalMembership
from app.models.student import Student
from app.models.supervisor_link import SupervisorLink
from app.models.university import University
from app.models.university_supervisor import UniversitySupervisor
from app.models.user import User
from app.repositories.department_repository import DepartmentRepository
from app.repositories.student_repository import StudentRepository
from app.repositories.supervisor_link_repository import SupervisorLinkRepository
from app.repositories.supervisor_repository import SupervisorRepository
from app.repositories.user_repository import UserRepository, normalize_email
from app.schemas.enrollment import (
    EnrolledStudentCreateRequest,
    EnrolledStudentPublic,
    EnrolledStudentUpdateRequest,
)
from app.schemas.student import (
    EligibleSupervisorOption,
    IndependentStudentRegisterRequest,
    StudentPortalProfile,
    StudentProfileUpdateRequest,
    SupervisorLinkCreateRequest,
    SupervisorLinkRecord,
)
from app.services.user_lifecycle import (
    create_pending_user,
    issue_active_reset_code,
    regenerate_pending_activation_code,
    set_invited_user_deactivated,
)

logger = logging.getLogger(__name__)


def _to_enrolled_student_public(
    student: Student,
    membership: InstitutionalMembership,
    user: User,
    department: Department,
    supervisor: UniversitySupervisor | None = None,
) -> EnrolledStudentPublic:
    return EnrolledStudentPublic(
        id=student.id,
        user_id=student.user_id,
        membership_id=membership.id,
        university_id=membership.university_id,
        department_id=membership.department_id,
        department_name=department.name,
        student_code=membership.student_code,
        full_name=student.full_name,
        email=user.email,
        batch=membership.batch,
        phone=student.phone,
        user_status=user.status,
        status_reason=user.status_reason,
        linked_supervisor_name=supervisor.full_name if supervisor is not None else None,
        linked_supervisor_code=supervisor.supervisor_code if supervisor is not None else None,
        last_login_at=user.last_login_at,
        created_at=student.created_at,
        updated_at=student.updated_at,
    )


def _to_link_record(
    link: SupervisorLink,
    supervisor: UniversitySupervisor,
    department: Department,
    sup_user: User,
) -> SupervisorLinkRecord:
    return SupervisorLinkRecord(
        id=link.id,
        supervisor_id=supervisor.id,
        supervisor_code=supervisor.supervisor_code,
        supervisor_name=supervisor.full_name,
        supervisor_email=sup_user.email,
        department_name=department.name,
        linked_at=link.linked_at,
        ended_at=link.ended_at,
        end_reason=link.end_reason,
    )


class StudentService:
    """Coordinates University Admin student registration and Student Portal self-service."""

    def __init__(self, db: Session, settings: Settings) -> None:
        self.db = db
        self.settings = settings
        self.student_repo = StudentRepository(db)
        self.dept_repo = DepartmentRepository(db)
        self.supervisor_repo = SupervisorRepository(db)
        self.link_repo = SupervisorLinkRepository(db)
        self.user_repo = UserRepository(db)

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

    def _get_scoped_student(
        self,
        actor: User,
        university: University,
        student_id: uuid.UUID,
    ) -> tuple[Student, InstitutionalMembership, User, Department]:
        found = self.student_repo.get_by_id(student_id, for_update=True)
        if found is None:
            raise AppError(
                code="STUDENT_NOT_FOUND",
                message="Student record was not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        student, membership, user, dept, _ = found
        require_same_tenant(actor, university.id, membership.university_id)
        return student, membership, user, dept

    # ---------------------------------------------------------
    # University Admin Enrollment Operations (FR-UNI-07..13)
    # ---------------------------------------------------------
    def list_enrolled_students(
        self,
        university_id: uuid.UUID,
        *,
        department_id: uuid.UUID | None = None,
        batch: str | None = None,
        status_filter: UserStatus | None = None,
        search: str | None = None,
        page: int = 1,
        page_size: int = 20,
    ) -> tuple[list[EnrolledStudentPublic], int]:
        """List eligible students enrolled under own university."""
        rows, total = self.student_repo.list_for_university(
            university_id=university_id,
            department_id=department_id,
            batch=batch,
            status_filter=status_filter,
            search=search,
            page=page,
            page_size=page_size,
        )
        return [
            _to_enrolled_student_public(student, membership, user, dept, supervisor)
            for student, membership, user, dept, supervisor in rows
        ], total

    def register_enrolled_student(
        self,
        actor: User,
        university: University,
        payload: EnrolledStudentCreateRequest,
    ) -> tuple[EnrolledStudentPublic, str, datetime]:
        """Register an eligible student with membership and activation code (no supervisor field)."""
        dept = self._validate_active_own_department(actor, university.id, payload.department_id)
        if (
            self.student_repo.get_membership_by_university_and_code(
                university.id,
                payload.student_code,
            )
            is not None
        ):
            raise AppError(
                code="STUDENT_CODE_EXISTS",
                message="A student with this Student ID already exists in your university.",
                status_code=status.HTTP_409_CONFLICT,
            )

        user, raw_code, expires_at = create_pending_user(
            db=self.db,
            settings=self.settings,
            actor_id=actor.id,
            email=str(payload.email),
            full_name=payload.full_name,
            role=UserRole.STUDENT,
            status_reason="Registered by University Admin",
            university_id=university.id,
        )
        student = Student(
            user_id=user.id,
            full_name=payload.full_name,
            phone=payload.phone,
            created_by=actor.id,
            updated_by=actor.id,
        )
        membership = InstitutionalMembership(
            student_id=uuid.uuid4(),
            university_id=university.id,
            department_id=dept.id,
            student_code=payload.student_code,
            batch=payload.batch,
            created_by=actor.id,
            updated_by=actor.id,
        )
        try:
            self.student_repo.create(student, membership)
            self.db.commit()
        except IntegrityError as exc:
            self.db.rollback()
            raise AppError(
                code="DUPLICATE_STUDENT",
                message="Email or Student ID already exists.",
                status_code=status.HTTP_409_CONFLICT,
            ) from exc

        self.db.refresh(user)
        self.db.refresh(student)
        self.db.refresh(membership)
        return (
            _to_enrolled_student_public(student, membership, user, dept, None),
            raw_code,
            expires_at,
        )

    def update_enrolled_student(
        self,
        actor: User,
        university: University,
        student_id: uuid.UUID,
        payload: EnrolledStudentUpdateRequest,
    ) -> EnrolledStudentPublic:
        """Edit an enrolled student's university record within own university."""
        student, membership, user, dept = self._get_scoped_student(actor, university, student_id)
        if "student_code" in payload.model_fields_set and payload.student_code is not None:
            conflict = self.student_repo.get_membership_by_university_and_code(
                university.id,
                payload.student_code,
                exclude_membership_id=membership.id,
            )
            if conflict is not None:
                raise AppError(
                    code="STUDENT_CODE_EXISTS",
                    message="A student with this Student ID already exists in your university.",
                    status_code=status.HTTP_409_CONFLICT,
                )
            membership.student_code = payload.student_code
        if "department_id" in payload.model_fields_set and payload.department_id is not None:
            dept = self._validate_active_own_department(actor, university.id, payload.department_id)
            membership.department_id = dept.id
        if "batch" in payload.model_fields_set and payload.batch is not None:
            membership.batch = payload.batch
        if "full_name" in payload.model_fields_set and payload.full_name is not None:
            student.full_name = payload.full_name
            user.full_name = payload.full_name
        if "phone" in payload.model_fields_set:
            student.phone = payload.phone
        student.updated_by = actor.id
        membership.updated_by = actor.id

        try:
            self.db.commit()
        except IntegrityError as exc:
            self.db.rollback()
            raise AppError(
                code="STUDENT_CODE_EXISTS",
                message="A student with this Student ID already exists in your university.",
                status_code=status.HTTP_409_CONFLICT,
            ) from exc

        self.db.refresh(student)
        self.db.refresh(membership)
        self.db.refresh(user)
        open_detail = self.link_repo.get_open_detail_for_membership(membership.id)
        sup = open_detail[1] if open_detail is not None else None
        return _to_enrolled_student_public(student, membership, user, dept, sup)

    def regenerate_student_activation_code(
        self,
        actor: User,
        university: University,
        student_id: uuid.UUID,
    ) -> tuple[uuid.UUID, str, datetime]:
        """Regenerate activation code for an unactivated student (FR-IAM-10)."""
        _, _, user, _ = self._get_scoped_student(actor, university, student_id)
        user_id, raw_code, expires_at = regenerate_pending_activation_code(
            db=self.db,
            settings=self.settings,
            actor_id=actor.id,
            user=user,
        )
        self.db.commit()
        return user_id, raw_code, expires_at

    def issue_student_reset_code(
        self,
        actor: User,
        university: University,
        student_id: uuid.UUID,
    ) -> tuple[uuid.UUID, str, datetime]:
        """Issue password reset code for an active student (FR-IAM-13)."""
        _, _, user, _ = self._get_scoped_student(actor, university, student_id)
        user_id, raw_code, expires_at = issue_active_reset_code(
            db=self.db,
            settings=self.settings,
            actor_id=actor.id,
            user=user,
        )
        self.db.commit()
        return user_id, raw_code, expires_at

    def change_student_status(
        self,
        actor: User,
        university: University,
        student_id: uuid.UUID,
        deactivate: bool,
        reason: str,
    ) -> EnrolledStudentPublic:
        """Non-destructively deactivate/reactivate student account and revoke active sessions."""
        student, membership, user, dept = self._get_scoped_student(actor, university, student_id)
        set_invited_user_deactivated(
            db=self.db,
            actor_id=actor.id,
            user=user,
            deactivate=deactivate,
            reason=reason,
            label="Student",
        )
        student.updated_by = actor.id
        self.db.commit()
        self.db.refresh(student)
        self.db.refresh(user)
        open_detail = self.link_repo.get_open_detail_for_membership(membership.id)
        sup = open_detail[1] if open_detail is not None else None
        return _to_enrolled_student_public(student, membership, user, dept, sup)

    # ---------------------------------------------------------
    # Independent Self-Registration & Student Portal Self-Service
    # ---------------------------------------------------------
    def register_independent_student(
        self,
        payload: IndependentStudentRegisterRequest,
        client_ip: str,
    ) -> tuple[User, StudentPortalProfile]:
        """Register an active independent individual without university enrollment."""
        rate_limiter.check_and_record(
            key=f"independent_register:{client_ip}",
            max_attempts=self.settings.registration_ip_rate_limit_max,
            window_seconds=self.settings.registration_ip_rate_limit_window_seconds,
        )

        email = normalize_email(str(payload.email))
        if self.user_repo.get_by_email(email) is not None:
            raise AppError(
                code="EMAIL_ALREADY_EXISTS",
                message="An account with this email address already exists.",
                status_code=status.HTTP_409_CONFLICT,
            )

        now = datetime.now(timezone.utc)
        user = User(
            email=email,
            full_name=payload.full_name,
            password_hash=hash_password(payload.password),
            role=UserRole.STUDENT,
            status=UserStatus.ACTIVE,
            university_id=None,
            organization_id=None,
            status_changed_at=now,
            status_reason="Self-registered independent individual",
        )
        try:
            self.user_repo.create(user)
            user.created_by = user.id
            student = Student(
                user_id=user.id,
                full_name=payload.full_name,
                phone=payload.phone,
                created_by=user.id,
                updated_by=user.id,
            )
            self.student_repo.create(student)
            self.db.commit()
        except IntegrityError as exc:
            self.db.rollback()
            raise AppError(
                code="EMAIL_ALREADY_EXISTS",
                message="An account with this email address already exists.",
                status_code=status.HTTP_409_CONFLICT,
            ) from exc

        self.db.refresh(user)
        self.db.refresh(student)
        logger.info("Independent individual registered user_id=%s student_id=%s", user.id, student.id)
        return user, self._build_portal_profile(student, user, None, None, None)

    def _load_self(
        self,
        actor: User,
        for_update: bool = False,
    ) -> tuple[Student, User, InstitutionalMembership | None, Department | None, University | None]:
        found = self.student_repo.get_portal_record_by_user_id(actor.id, for_update=for_update)
        if found is None:
            raise AppError(
                code="STUDENT_PROFILE_NOT_FOUND",
                message="Student profile was not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        return found

    def _require_institutional_membership(
        self,
        membership: InstitutionalMembership | None,
    ) -> InstitutionalMembership:
        if membership is None:
            raise AppError(
                code="INDEPENDENT_ACCOUNT_NO_SUPERVISOR",
                message="Independent accounts apply directly without a university supervisor link.",
                status_code=status.HTTP_403_FORBIDDEN,
            )
        return membership

    def _build_portal_profile(
        self,
        student: Student,
        user: User,
        membership: InstitutionalMembership | None,
        dept: Department | None,
        university: University | None,
    ) -> StudentPortalProfile:
        if membership is not None and dept is not None and university is not None:
            history_rows = self.link_repo.list_history_for_membership(membership.id)
            history = [
                _to_link_record(link, sup, sup_dept, sup_user)
                for link, sup, sup_dept, sup_user in history_rows
            ]
            current = next((item for item in history if item.ended_at is None), None)
            return StudentPortalProfile(
                id=student.id,
                user_id=student.user_id,
                account_type="INSTITUTIONAL",
                membership_id=membership.id,
                email=user.email,
                full_name=student.full_name,
                phone=student.phone,
                bio=student.bio,
                skills=student.skills,
                github_url=student.github_url,
                linkedin_url=student.linkedin_url,
                university_id=university.id,
                university_name=university.name,
                department_id=dept.id,
                department_name=dept.name,
                student_code=membership.student_code,
                batch=membership.batch,
                current_supervisor_link=current,
                supervisor_link_history=history,
                created_at=student.created_at,
                updated_at=student.updated_at,
            )

        return StudentPortalProfile(
            id=student.id,
            user_id=student.user_id,
            account_type="INDEPENDENT",
            membership_id=None,
            email=user.email,
            full_name=student.full_name,
            phone=student.phone,
            bio=student.bio,
            skills=student.skills,
            github_url=student.github_url,
            linkedin_url=student.linkedin_url,
            university_id=None,
            university_name=None,
            department_id=None,
            department_name=None,
            student_code=None,
            batch=None,
            current_supervisor_link=None,
            supervisor_link_history=[],
            created_at=student.created_at,
            updated_at=student.updated_at,
        )

    def get_my_profile(self, actor: User) -> StudentPortalProfile:
        """Return authenticated student or independent individual profile and supervisor links."""
        student, user, membership, dept, uni = self._load_self(actor)
        return self._build_portal_profile(student, user, membership, dept, uni)

    def update_my_profile(
        self,
        actor: User,
        payload: StudentProfileUpdateRequest,
    ) -> StudentPortalProfile:
        """Update authenticated student's own editable profile fields (FR-STU-01, FR-STU-05)."""
        student, user, membership, dept, uni = self._load_self(actor, for_update=True)
        for field_name in payload.model_fields_set:
            value = getattr(payload, field_name)
            setattr(student, field_name, value)
        if "full_name" in payload.model_fields_set and payload.full_name is not None:
            user.full_name = payload.full_name
        student.updated_by = actor.id
        self.db.commit()
        self.db.refresh(student)
        self.db.refresh(user)
        return self._build_portal_profile(student, user, membership, dept, uni)

    def list_eligible_supervisors(
        self,
        actor: User,
        search: str | None = None,
    ) -> list[EligibleSupervisorOption]:
        """List active supervisors in student's own university with own department first (FR-SUP-01..02)."""
        _, _, membership, _, _ = self._load_self(actor)
        own_membership = self._require_institutional_membership(membership)
        rows = self.supervisor_repo.list_eligible_for_student(
            university_id=own_membership.university_id,
            own_department_id=own_membership.department_id,
            search=search,
        )
        return [
            EligibleSupervisorOption(
                id=sup.id,
                supervisor_code=sup.supervisor_code,
                full_name=sup.full_name,
                email=sup_user.email,
                department_id=dept.id,
                department_name=dept.name,
                is_own_department=(dept.id == own_membership.department_id),
            )
            for sup, sup_user, dept in rows
        ]

    def link_supervisor(
        self,
        actor: User,
        payload: SupervisorLinkCreateRequest,
    ) -> StudentPortalProfile:
        """Record or switch current supervisor, preserving history cleanly (FR-SUP-01/03/07, AC-08..10)."""
        student, user, membership, dept, uni = self._load_self(actor)
        own_membership = self._require_institutional_membership(membership)

        if payload.supervisor_id is not None:
            found = self.supervisor_repo.get_detail_by_id(payload.supervisor_id)
            if found is None:
                raise AppError(
                    code="SUPERVISOR_NOT_FOUND",
                    message="Selected supervisor was not found.",
                    status_code=status.HTTP_404_NOT_FOUND,
                )
            target_sup, target_user, _ = found
            if target_sup.university_id != own_membership.university_id:
                raise AppError(
                    code="CROSS_UNIVERSITY_SUPERVISOR_FORBIDDEN",
                    message="You can only link to a supervisor from your own university.",
                    status_code=status.HTTP_403_FORBIDDEN,
                )
        else:
            found = self.supervisor_repo.resolve_within_university(
                own_membership.university_id,
                supervisor_code=payload.supervisor_code,
            )
            if found is None:
                raise AppError(
                    code="SUPERVISOR_NOT_FOUND",
                    message="No supervisor with that ID was found in your university.",
                    status_code=status.HTTP_404_NOT_FOUND,
                )
            target_sup, target_user, _ = found

        if target_user.status != UserStatus.ACTIVE:
            raise AppError(
                code="SUPERVISOR_NOT_ACTIVE",
                message="Selected supervisor is not currently active.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        now = datetime.now(timezone.utc)
        open_link = self.link_repo.get_open_for_membership(own_membership.id, for_update=True)
        if open_link is not None:
            if open_link.supervisor_id == target_sup.id:
                raise AppError(
                    code="ALREADY_LINKED",
                    message="You are already linked to this supervisor.",
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
            open_link.ended_at = now
            open_link.end_reason = "Changed by student"
            self.db.flush()

        new_link = SupervisorLink(
            membership_id=own_membership.id,
            supervisor_id=target_sup.id,
            linked_at=now,
            created_by=actor.id,
        )
        self.link_repo.create(new_link)
        self.db.commit()
        logger.info(
            "Supervisor linked student_id=%s membership_id=%s supervisor_id=%s",
            student.id,
            own_membership.id,
            target_sup.id,
        )
        return self._build_portal_profile(student, user, own_membership, dept, uni)
