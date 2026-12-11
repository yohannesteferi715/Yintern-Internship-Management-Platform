"""Repository for students and institutional memberships (FR-UNI-07..10, FR-STU-01)."""

import uuid

from sqlalchemy import and_, func, or_, select

from app.models.department import Department
from app.models.enums import UserStatus
from app.models.institutional_membership import InstitutionalMembership
from app.models.student import Student
from app.models.supervisor_link import SupervisorLink
from app.models.university import University
from app.models.university_supervisor import UniversitySupervisor
from app.models.user import User
from app.repositories.base import BaseRepository


class StudentRepository(BaseRepository):
    """Persistence helpers for Students and their InstitutionalMemberships."""

    def get_by_id(
        self,
        student_id: uuid.UUID,
        for_update: bool = False,
    ) -> tuple[Student, InstitutionalMembership, User, Department, University] | None:
        """Fetch student joined with membership, user, department, and university."""
        stmt = (
            select(Student, InstitutionalMembership, User, Department, University)
            .join(InstitutionalMembership, InstitutionalMembership.student_id == Student.id)
            .join(User, Student.user_id == User.id)
            .join(Department, InstitutionalMembership.department_id == Department.id)
            .join(University, InstitutionalMembership.university_id == University.id)
            .where(Student.id == student_id)
        )
        if for_update:
            stmt = stmt.with_for_update()
        row = self.db.execute(stmt).first()
        return (row[0], row[1], row[2], row[3], row[4]) if row is not None else None

    def get_by_user_id(
        self,
        user_id: uuid.UUID,
        for_update: bool = False,
    ) -> tuple[Student, InstitutionalMembership, User, Department, University] | None:
        """Fetch authenticated student's institutional profile and membership."""
        stmt = (
            select(Student, InstitutionalMembership, User, Department, University)
            .join(InstitutionalMembership, InstitutionalMembership.student_id == Student.id)
            .join(User, Student.user_id == User.id)
            .join(Department, InstitutionalMembership.department_id == Department.id)
            .join(University, InstitutionalMembership.university_id == University.id)
            .where(Student.user_id == user_id)
        )
        if for_update:
            stmt = stmt.with_for_update()
        row = self.db.execute(stmt).first()
        return (row[0], row[1], row[2], row[3], row[4]) if row is not None else None

    def get_portal_record_by_user_id(
        self,
        user_id: uuid.UUID,
        for_update: bool = False,
    ) -> tuple[Student, User, InstitutionalMembership | None, Department | None, University | None] | None:
        """Fetch either a university-enrolled student or self-registered independent profile."""
        stmt = (
            select(Student, User, InstitutionalMembership, Department, University)
            .join(User, Student.user_id == User.id)
            .outerjoin(InstitutionalMembership, InstitutionalMembership.student_id == Student.id)
            .outerjoin(Department, InstitutionalMembership.department_id == Department.id)
            .outerjoin(University, InstitutionalMembership.university_id == University.id)
            .where(Student.user_id == user_id)
        )
        if for_update:
            stmt = stmt.with_for_update(of=Student)
        row = self.db.execute(stmt).first()
        return (row[0], row[1], row[2], row[3], row[4]) if row is not None else None

    def get_membership_by_university_and_code(
        self,
        university_id: uuid.UUID,
        student_code: str,
        exclude_membership_id: uuid.UUID | None = None,
    ) -> InstitutionalMembership | None:
        """Check uniqueness of student_code within one university (FR-UNI-10)."""
        stmt = select(InstitutionalMembership).where(
            InstitutionalMembership.university_id == university_id,
            func.lower(InstitutionalMembership.student_code) == student_code.strip().lower(),
        )
        if exclude_membership_id is not None:
            stmt = stmt.where(InstitutionalMembership.id != exclude_membership_id)
        return self.db.execute(stmt).scalar_one_or_none()

    def list_for_university(
        self,
        university_id: uuid.UUID,
        *,
        department_id: uuid.UUID | None = None,
        batch: str | None = None,
        status_filter: UserStatus | None = None,
        search: str | None = None,
        page: int = 1,
        page_size: int = 20,
    ) -> tuple[
        list[
            tuple[
                Student,
                InstitutionalMembership,
                User,
                Department,
                UniversitySupervisor | None,
            ]
        ],
        int,
    ]:
        """List enrolled students for one university with read-only active supervisor indicator."""
        filters = [InstitutionalMembership.university_id == university_id]
        if department_id is not None:
            filters.append(InstitutionalMembership.department_id == department_id)
        if batch:
            filters.append(func.lower(InstitutionalMembership.batch) == batch.strip().lower())
        if status_filter is not None:
            filters.append(User.status == status_filter)
        if search:
            term = f"%{search.strip().lower()}%"
            filters.append(
                or_(
                    func.lower(Student.full_name).like(term),
                    func.lower(InstitutionalMembership.student_code).like(term),
                    func.lower(User.email).like(term),
                    func.lower(InstitutionalMembership.batch).like(term),
                )
            )

        count_stmt = (
            select(func.count(Student.id))
            .join(InstitutionalMembership, InstitutionalMembership.student_id == Student.id)
            .join(User, Student.user_id == User.id)
            .where(*filters)
        )
        total = int(self.db.execute(count_stmt).scalar_one())

        rows_stmt = (
            select(Student, InstitutionalMembership, User, Department, UniversitySupervisor)
            .join(InstitutionalMembership, InstitutionalMembership.student_id == Student.id)
            .join(User, Student.user_id == User.id)
            .join(Department, InstitutionalMembership.department_id == Department.id)
            .outerjoin(
                SupervisorLink,
                and_(
                    SupervisorLink.membership_id == InstitutionalMembership.id,
                    SupervisorLink.ended_at.is_(None),
                ),
            )
            .outerjoin(
                UniversitySupervisor,
                UniversitySupervisor.id == SupervisorLink.supervisor_id,
            )
            .where(*filters)
            .order_by(
                Student.created_at.desc(),
                func.lower(Student.full_name).asc(),
            )
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        rows = [(r[0], r[1], r[2], r[3], r[4]) for r in self.db.execute(rows_stmt).all()]
        return rows, total

    def create(
        self,
        student: Student,
        membership: InstitutionalMembership | None = None,
    ) -> tuple[Student, InstitutionalMembership | None]:
        """Persist Student row and optional InstitutionalMembership row, then flush."""
        self.db.add(student)
        self.db.flush()
        if membership is not None:
            membership.student_id = student.id
            self.db.add(membership)
            self.db.flush()
        return student, membership
