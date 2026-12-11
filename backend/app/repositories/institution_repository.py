"""Data access repository for Universities and Organizations (FR-INS-01..10)."""

import uuid

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.models.enums import InstitutionStatus, InstitutionType, UserRole
from app.models.organization import Organization
from app.models.university import University
from app.models.user import User
from app.repositories.base import BaseRepository
from app.repositories.user_repository import normalize_email

InstitutionModel = University | Organization


def _model_for_type(institution_type: InstitutionType) -> type[University] | type[Organization]:
    return University if institution_type == InstitutionType.UNIVERSITY else Organization


class InstitutionRepository(BaseRepository):
    """Shared persistence operations across Universities and Organizations."""

    def get_by_id(
        self,
        institution_type: InstitutionType,
        institution_id: uuid.UUID,
        for_update: bool = False,
    ) -> InstitutionModel | None:
        """Fetch an institution by type and UUID, optionally locking the row."""
        model = _model_for_type(institution_type)
        stmt = select(model).where(model.id == institution_id)
        if for_update:
            stmt = stmt.with_for_update()
        return self.db.execute(stmt).scalar_one_or_none()

    def create(self, institution: InstitutionModel) -> InstitutionModel:
        """Persist a new University or Organization with lowercase official_email."""
        institution.official_email = normalize_email(institution.official_email)
        self.db.add(institution)
        self.db.flush()
        return institution

    def find_duplicates(
        self,
        institution_type: InstitutionType,
        exclude_id: uuid.UUID,
        name: str,
        registration_no: str,
    ) -> list[InstitutionModel]:
        """Find other institutions with matching name or registration number (FR-INS-09)."""
        model = _model_for_type(institution_type)
        norm_name = name.strip().lower()
        norm_reg = registration_no.strip().lower()
        stmt = (
            select(model)
            .where(
                model.id != exclude_id,
                or_(
                    func.lower(model.name) == norm_name,
                    func.lower(model.registration_no) == norm_reg,
                ),
            )
            .order_by(model.submitted_at.desc())
        )
        return list(self.db.execute(stmt).scalars().all())

    def get_primary_admins_map(
        self,
        institution_type: InstitutionType,
        institution_ids: list[uuid.UUID],
    ) -> dict[uuid.UUID, User]:
        """Batch-load earliest registered admin user per institution ID."""
        if not institution_ids:
            return {}
        if institution_type == InstitutionType.UNIVERSITY:
            fk_col = User.university_id
            admin_role = UserRole.UNIVERSITY_ADMIN
        else:
            fk_col = User.organization_id
            admin_role = UserRole.ORGANIZATION_ADMIN

        stmt = (
            select(User)
            .where(fk_col.in_(institution_ids), User.role == admin_role)
            .order_by(User.created_at.asc())
        )
        mapping: dict[uuid.UUID, User] = {}
        for user in self.db.execute(stmt).scalars().all():
            inst_id = user.university_id if institution_type == InstitutionType.UNIVERSITY else user.organization_id
            if inst_id is not None and inst_id not in mapping:
                mapping[inst_id] = user
        return mapping

    def list_by_type(
        self,
        institution_type: InstitutionType,
        status_filter: InstitutionStatus | None = None,
        search: str | None = None,
    ) -> list[InstitutionModel]:
        """Return matching institutions of one type ordered newest submission first."""
        model = _model_for_type(institution_type)
        filters = []
        if status_filter is not None:
            filters.append(model.status == status_filter)
        if search:
            term = f"%{search.strip().lower()}%"
            filters.append(
                or_(
                    func.lower(model.name).like(term),
                    func.lower(model.registration_no).like(term),
                    func.lower(model.official_email).like(term),
                    func.lower(model.city).like(term),
                )
            )
        stmt = select(model).where(*filters).order_by(model.submitted_at.desc(), model.created_at.desc())
        return list(self.db.execute(stmt).scalars().all())
