"""Repository for university departments (FR-UNI-01, FR-UNI-02)."""

import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.department import Department
from app.repositories.base import BaseRepository


class DepartmentRepository(BaseRepository):
    """Persistence helpers for university-scoped departments."""

    def get_by_id(self, department_id: uuid.UUID, for_update: bool = False) -> Department | None:
        """Fetch a department by UUID."""
        stmt = select(Department).where(Department.id == department_id)
        if for_update:
            stmt = stmt.with_for_update()
        return self.db.execute(stmt).scalar_one_or_none()

    def get_by_university_and_name(
        self,
        university_id: uuid.UUID,
        name: str,
        exclude_department_id: uuid.UUID | None = None,
    ) -> Department | None:
        """Look up a department case-insensitively within a university."""
        stmt = select(Department).where(
            Department.university_id == university_id,
            func.lower(Department.name) == name.strip().lower(),
        )
        if exclude_department_id is not None:
            stmt = stmt.where(Department.id != exclude_department_id)
        return self.db.execute(stmt).scalar_one_or_none()

    def list_for_university(
        self,
        university_id: uuid.UUID,
        include_inactive: bool = False,
        search: str | None = None,
    ) -> list[Department]:
        """List departments belonging strictly to one university."""
        filters = [Department.university_id == university_id]
        if not include_inactive:
            filters.append(Department.is_active.is_(True))
        if search:
            term = f"%{search.strip().lower()}%"
            filters.append(func.lower(Department.name).like(term))
        stmt = (
            select(Department)
            .where(*filters)
            .order_by(Department.is_active.desc(), func.lower(Department.name).asc())
        )
        return list(self.db.execute(stmt).scalars().all())

    def create(self, department: Department) -> Department:
        """Persist a new Department row and flush defaults."""
        self.db.add(department)
        self.db.flush()
        return department
