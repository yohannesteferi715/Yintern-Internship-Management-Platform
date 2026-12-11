"""Repository for organization workplace mentors (FR-ORG-02)."""

import uuid

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.models.enums import UserStatus
from app.models.organization_mentor import OrganizationMentor
from app.models.user import User
from app.repositories.base import BaseRepository


class MentorRepository(BaseRepository):
    """Persistence helpers for organization-scoped workplace mentors."""

    def get_by_id(
        self,
        mentor_id: uuid.UUID,
        for_update: bool = False,
    ) -> OrganizationMentor | None:
        """Fetch a workplace mentor record by UUID."""
        stmt = select(OrganizationMentor).where(OrganizationMentor.id == mentor_id)
        if for_update:
            stmt = stmt.with_for_update()
        return self.db.execute(stmt).scalar_one_or_none()

    def get_by_user_id(self, user_id: uuid.UUID) -> tuple[OrganizationMentor, User] | None:
        """Fetch mentor profile and linked User by authenticated user_id."""
        stmt = (
            select(OrganizationMentor, User)
            .join(User, OrganizationMentor.user_id == User.id)
            .where(OrganizationMentor.user_id == user_id)
        )
        row = self.db.execute(stmt).first()
        return (row[0], row[1]) if row is not None else None

    def list_for_organization(
        self,
        organization_id: uuid.UUID,
        status_filter: UserStatus | None = None,
        search: str | None = None,
        page: int = 1,
        page_size: int = 20,
    ) -> tuple[list[tuple[OrganizationMentor, User]], int]:
        """Return paginated mentors (joined with User status/email) for one organization."""
        filters = [OrganizationMentor.organization_id == organization_id]
        if status_filter is not None:
            filters.append(User.status == status_filter)
        if search:
            term = f"%{search.strip().lower()}%"
            filters.append(
                or_(
                    func.lower(OrganizationMentor.full_name).like(term),
                    func.lower(User.email).like(term),
                    func.lower(func.coalesce(OrganizationMentor.job_title, "")).like(term),
                )
            )

        count_stmt = (
            select(func.count(OrganizationMentor.id))
            .join(User, OrganizationMentor.user_id == User.id)
            .where(*filters)
        )
        total = int(self.db.execute(count_stmt).scalar_one())

        rows_stmt = (
            select(OrganizationMentor, User)
            .join(User, OrganizationMentor.user_id == User.id)
            .where(*filters)
            .order_by(OrganizationMentor.created_at.desc(), func.lower(OrganizationMentor.full_name).asc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        rows = [(row[0], row[1]) for row in self.db.execute(rows_stmt).all()]
        return rows, total

    def create(self, mentor: OrganizationMentor) -> OrganizationMentor:
        """Persist a new OrganizationMentor row and flush defaults."""
        self.db.add(mentor)
        self.db.flush()
        return mentor
