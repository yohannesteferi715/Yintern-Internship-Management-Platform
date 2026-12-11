"""Repository for university supervisors and eligible supervisor lookups (FR-UNI-03..05, FR-SUP-01..02)."""

import uuid

from sqlalchemy import case, func, or_, select

from app.models.department import Department
from app.models.enums import UserStatus
from app.models.university import University
from app.models.university_supervisor import UniversitySupervisor
from app.models.user import User
from app.repositories.base import BaseRepository


class SupervisorRepository(BaseRepository):
    """Persistence helpers for university-scoped academic supervisors."""

    def get_by_id(
        self,
        supervisor_id: uuid.UUID,
        for_update: bool = False,
    ) -> UniversitySupervisor | None:
        """Fetch supervisor record by UUID."""
        stmt = select(UniversitySupervisor).where(UniversitySupervisor.id == supervisor_id)
        if for_update:
            stmt = stmt.with_for_update()
        return self.db.execute(stmt).scalar_one_or_none()

    def get_detail_by_id(
        self,
        supervisor_id: uuid.UUID,
    ) -> tuple[UniversitySupervisor, User, Department] | None:
        """Fetch supervisor joined with linked User and Department."""
        stmt = (
            select(UniversitySupervisor, User, Department)
            .join(User, UniversitySupervisor.user_id == User.id)
            .join(Department, UniversitySupervisor.department_id == Department.id)
            .where(UniversitySupervisor.id == supervisor_id)
        )
        row = self.db.execute(stmt).first()
        return (row[0], row[1], row[2]) if row is not None else None

    def get_by_user_id(
        self,
        user_id: uuid.UUID,
    ) -> tuple[UniversitySupervisor, User, Department, University] | None:
        """Fetch authenticated supervisor's own profile joined with department & university."""
        stmt = (
            select(UniversitySupervisor, User, Department, University)
            .join(User, UniversitySupervisor.user_id == User.id)
            .join(Department, UniversitySupervisor.department_id == Department.id)
            .join(University, UniversitySupervisor.university_id == University.id)
            .where(UniversitySupervisor.user_id == user_id)
        )
        row = self.db.execute(stmt).first()
        return (row[0], row[1], row[2], row[3]) if row is not None else None

    def get_by_university_and_code(
        self,
        university_id: uuid.UUID,
        supervisor_code: str,
        exclude_id: uuid.UUID | None = None,
    ) -> UniversitySupervisor | None:
        """Check uniqueness of supervisor_code within one university (FR-UNI-04)."""
        stmt = select(UniversitySupervisor).where(
            UniversitySupervisor.university_id == university_id,
            func.lower(UniversitySupervisor.supervisor_code) == supervisor_code.strip().lower(),
        )
        if exclude_id is not None:
            stmt = stmt.where(UniversitySupervisor.id != exclude_id)
        return self.db.execute(stmt).scalar_one_or_none()

    def resolve_within_university(
        self,
        university_id: uuid.UUID,
        *,
        supervisor_id: uuid.UUID | None = None,
        supervisor_code: str | None = None,
    ) -> tuple[UniversitySupervisor, User, Department] | None:
        """Resolve a supervisor within university by UUID or exact supervisor_code."""
        filters = [UniversitySupervisor.university_id == university_id]
        if supervisor_id is not None:
            filters.append(UniversitySupervisor.id == supervisor_id)
        elif supervisor_code:
            filters.append(
                func.lower(UniversitySupervisor.supervisor_code) == supervisor_code.strip().lower()
            )
        else:
            return None

        stmt = (
            select(UniversitySupervisor, User, Department)
            .join(User, UniversitySupervisor.user_id == User.id)
            .join(Department, UniversitySupervisor.department_id == Department.id)
            .where(*filters)
        )
        row = self.db.execute(stmt).first()
        return (row[0], row[1], row[2]) if row is not None else None

    def list_for_university(
        self,
        university_id: uuid.UUID,
        *,
        department_id: uuid.UUID | None = None,
        status_filter: UserStatus | None = None,
        search: str | None = None,
        page: int = 1,
        page_size: int = 20,
    ) -> tuple[list[tuple[UniversitySupervisor, User, Department]], int]:
        """List supervisors scoped to one university with filters and pagination."""
        filters = [UniversitySupervisor.university_id == university_id]
        if department_id is not None:
            filters.append(UniversitySupervisor.department_id == department_id)
        if status_filter is not None:
            filters.append(User.status == status_filter)
        if search:
            term = f"%{search.strip().lower()}%"
            filters.append(
                or_(
                    func.lower(UniversitySupervisor.full_name).like(term),
                    func.lower(UniversitySupervisor.supervisor_code).like(term),
                    func.lower(User.email).like(term),
                )
            )

        count_stmt = (
            select(func.count(UniversitySupervisor.id))
            .join(User, UniversitySupervisor.user_id == User.id)
            .where(*filters)
        )
        total = int(self.db.execute(count_stmt).scalar_one())

        rows_stmt = (
            select(UniversitySupervisor, User, Department)
            .join(User, UniversitySupervisor.user_id == User.id)
            .join(Department, UniversitySupervisor.department_id == Department.id)
            .where(*filters)
            .order_by(
                func.lower(Department.name).asc(),
                func.lower(UniversitySupervisor.full_name).asc(),
            )
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        rows = [(r[0], r[1], r[2]) for r in self.db.execute(rows_stmt).all()]
        return rows, total

    def list_for_export(
        self,
        university_id: uuid.UUID,
        department_id: uuid.UUID | None = None,
    ) -> list[tuple[UniversitySupervisor, User, Department]]:
        """Fetch all supervisors for CSV/Excel export, optionally filtered by department (FR-UNI-05)."""
        filters = [UniversitySupervisor.university_id == university_id]
        if department_id is not None:
            filters.append(UniversitySupervisor.department_id == department_id)
        stmt = (
            select(UniversitySupervisor, User, Department)
            .join(User, UniversitySupervisor.user_id == User.id)
            .join(Department, UniversitySupervisor.department_id == Department.id)
            .where(*filters)
            .order_by(
                func.lower(Department.name).asc(),
                func.lower(UniversitySupervisor.full_name).asc(),
                func.lower(UniversitySupervisor.supervisor_code).asc(),
            )
        )
        return [(r[0], r[1], r[2]) for r in self.db.execute(stmt).all()]

    def list_eligible_for_student(
        self,
        university_id: uuid.UUID,
        own_department_id: uuid.UUID,
        search: str | None = None,
    ) -> list[tuple[UniversitySupervisor, User, Department]]:
        """List ACTIVE supervisors of student's university with student's own department listed FIRST (FR-SUP-02)."""
        filters = [
            UniversitySupervisor.university_id == university_id,
            User.status == UserStatus.ACTIVE,
        ]
        if search:
            term = f"%{search.strip().lower()}%"
            filters.append(
                or_(
                    func.lower(UniversitySupervisor.full_name).like(term),
                    func.lower(UniversitySupervisor.supervisor_code).like(term),
                    func.lower(Department.name).like(term),
                )
            )
        stmt = (
            select(UniversitySupervisor, User, Department)
            .join(User, UniversitySupervisor.user_id == User.id)
            .join(Department, UniversitySupervisor.department_id == Department.id)
            .where(*filters)
            .order_by(
                case((UniversitySupervisor.department_id == own_department_id, 0), else_=1),
                func.lower(UniversitySupervisor.full_name).asc(),
            )
        )
        return [(r[0], r[1], r[2]) for r in self.db.execute(stmt).all()]

    def create(self, supervisor: UniversitySupervisor) -> UniversitySupervisor:
        """Persist a new UniversitySupervisor row and flush."""
        self.db.add(supervisor)
        self.db.flush()
        return supervisor
