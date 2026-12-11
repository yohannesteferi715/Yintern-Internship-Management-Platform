"""University administration and department management service (FR-UNI-01, FR-UNI-02)."""

import uuid

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from starlette import status

from app.auth.policies import require_same_tenant
from app.core.config import Settings
from app.core.exceptions import AppError
from app.models.department import Department
from app.models.university import University
from app.models.user import User
from app.repositories.department_repository import DepartmentRepository
from app.schemas.university import (
    DepartmentCreateRequest,
    DepartmentUpdateRequest,
    UniversityProfileUpdateRequest,
)
from app.services.institution_service import InstitutionService


class UniversityService:
    """Scoped business logic for University Admin profile and department operations."""

    def __init__(self, db: Session, settings: Settings) -> None:
        self.db = db
        self.settings = settings
        self.dept_repo = DepartmentRepository(db)
        self.inst_service = InstitutionService(db, settings)

    def get_own_university(self, actor: User, for_update: bool = False) -> University:
        """Load the university belonging to the authenticated UNIVERSITY_ADMIN."""
        if actor.university_id is None:
            raise AppError(
                code="FORBIDDEN",
                message="User is not linked to a university account.",
                status_code=status.HTTP_403_FORBIDDEN,
            )
        uni = self.db.get(University, actor.university_id, with_for_update=for_update)
        if uni is None:
            raise AppError(
                code="UNIVERSITY_NOT_FOUND",
                message="Associated university record was not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        return uni

    def update_own_university(
        self,
        actor: User,
        payload: UniversityProfileUpdateRequest,
    ) -> University:
        """Update own university profile/registration info (allowed in all statuses)."""
        uni = self.get_own_university(actor, for_update=True)
        updated = self.inst_service.apply_profile_updates(uni, payload)
        assert isinstance(updated, University)
        return updated

    def resubmit_own_university(
        self,
        actor: User,
        payload: UniversityProfileUpdateRequest | None = None,
    ) -> University:
        """Correct and resubmit a REJECTED university for verification (FR-INS-06)."""
        uni = self.get_own_university(actor, for_update=True)
        updated = self.inst_service.resubmit_institution(uni, payload)
        assert isinstance(updated, University)
        return updated

    def list_departments(
        self,
        actor: User,
        include_inactive: bool = False,
        search: str | None = None,
    ) -> list[Department]:
        """List departments belonging strictly to the caller's university."""
        uni = self.get_own_university(actor)
        return self.dept_repo.list_for_university(
            university_id=uni.id,
            include_inactive=include_inactive,
            search=search,
        )

    def create_department(
        self,
        actor: User,
        university: University,
        payload: DepartmentCreateRequest,
    ) -> Department:
        """Create a department inside a verified university (FR-UNI-02)."""
        if self.dept_repo.get_by_university_and_name(university.id, payload.name) is not None:
            raise AppError(
                code="DEPARTMENT_ALREADY_EXISTS",
                message="A department with this name already exists in your university.",
                status_code=status.HTTP_409_CONFLICT,
            )
        department = Department(
            university_id=university.id,
            name=payload.name,
            code=payload.code,
            is_active=True,
            created_by=actor.id,
            updated_by=actor.id,
        )
        try:
            self.dept_repo.create(department)
            self.db.commit()
        except IntegrityError as exc:
            self.db.rollback()
            raise AppError(
                code="DEPARTMENT_ALREADY_EXISTS",
                message="A department with this name already exists in your university.",
                status_code=status.HTTP_409_CONFLICT,
            ) from exc
        self.db.refresh(department)
        return department

    def _get_scoped_department(
        self,
        actor: User,
        university: University,
        department_id: uuid.UUID,
    ) -> Department:
        department = self.dept_repo.get_by_id(department_id, for_update=True)
        if department is None:
            raise AppError(
                code="DEPARTMENT_NOT_FOUND",
                message="Department record was not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        require_same_tenant(actor, university.id, department.university_id)
        return department

    def update_department(
        self,
        actor: User,
        university: University,
        department_id: uuid.UUID,
        payload: DepartmentUpdateRequest,
    ) -> Department:
        """Edit an existing department in the verified university."""
        department = self._get_scoped_department(actor, university, department_id)
        if "name" in payload.model_fields_set and payload.name is not None:
            conflict = self.dept_repo.get_by_university_and_name(
                university.id,
                payload.name,
                exclude_department_id=department.id,
            )
            if conflict is not None:
                raise AppError(
                    code="DEPARTMENT_ALREADY_EXISTS",
                    message="A department with this name already exists in your university.",
                    status_code=status.HTTP_409_CONFLICT,
                )
            department.name = payload.name
        if "code" in payload.model_fields_set:
            department.code = payload.code
        department.updated_by = actor.id
        try:
            self.db.commit()
        except IntegrityError as exc:
            self.db.rollback()
            raise AppError(
                code="DEPARTMENT_ALREADY_EXISTS",
                message="A department with this name already exists in your university.",
                status_code=status.HTTP_409_CONFLICT,
            ) from exc
        self.db.refresh(department)
        return department

    def set_department_active(
        self,
        actor: User,
        university: University,
        department_id: uuid.UUID,
        is_active: bool,
    ) -> Department:
        """Deactivate or reactivate a department without hard deletion (FR-UNI-02)."""
        department = self._get_scoped_department(actor, university, department_id)
        if department.is_active == is_active:
            state_label = "active" if is_active else "inactive"
            raise AppError(
                code="INVALID_STATUS_TRANSITION",
                message=f"Department is already {state_label}.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        department.is_active = is_active
        department.updated_by = actor.id
        self.db.commit()
        self.db.refresh(department)
        return department
