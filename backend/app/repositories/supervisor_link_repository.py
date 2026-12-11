"""Repository for append-only student-to-supervisor links (FR-SUP-01..08, FR-UNI-11)."""

from datetime import datetime
import uuid

from sqlalchemy import select

from app.models.department import Department
from app.models.institutional_membership import InstitutionalMembership
from app.models.student import Student
from app.models.supervisor_link import SupervisorLink
from app.models.university_supervisor import UniversitySupervisor
from app.models.user import User
from app.repositories.base import BaseRepository


class SupervisorLinkRepository(BaseRepository):
    """Persistence helpers managing open links and link history rows."""

    def get_open_for_membership(
        self,
        membership_id: uuid.UUID,
        for_update: bool = False,
    ) -> SupervisorLink | None:
        """Fetch currently active (ended_at IS NULL) supervisor link for one membership."""
        stmt = select(SupervisorLink).where(
            SupervisorLink.membership_id == membership_id,
            SupervisorLink.ended_at.is_(None),
        )
        if for_update:
            stmt = stmt.with_for_update()
        return self.db.execute(stmt).scalar_one_or_none()

    def get_open_detail_for_membership(
        self,
        membership_id: uuid.UUID,
    ) -> tuple[SupervisorLink, UniversitySupervisor, Department, User] | None:
        """Fetch current supervisor link joined with supervisor, department, and user details."""
        stmt = (
            select(SupervisorLink, UniversitySupervisor, Department, User)
            .join(UniversitySupervisor, SupervisorLink.supervisor_id == UniversitySupervisor.id)
            .join(Department, UniversitySupervisor.department_id == Department.id)
            .join(User, UniversitySupervisor.user_id == User.id)
            .where(
                SupervisorLink.membership_id == membership_id,
                SupervisorLink.ended_at.is_(None),
            )
        )
        row = self.db.execute(stmt).first()
        return (row[0], row[1], row[2], row[3]) if row is not None else None

    def list_history_for_membership(
        self,
        membership_id: uuid.UUID,
    ) -> list[tuple[SupervisorLink, UniversitySupervisor, Department, User]]:
        """List all supervisor links (current and past) for one student membership."""
        stmt = (
            select(SupervisorLink, UniversitySupervisor, Department, User)
            .join(UniversitySupervisor, SupervisorLink.supervisor_id == UniversitySupervisor.id)
            .join(Department, UniversitySupervisor.department_id == Department.id)
            .join(User, UniversitySupervisor.user_id == User.id)
            .where(SupervisorLink.membership_id == membership_id)
            .order_by(SupervisorLink.linked_at.desc(), SupervisorLink.created_at.desc())
        )
        return [(r[0], r[1], r[2], r[3]) for r in self.db.execute(stmt).all()]

    def close_open_links_for_supervisor(
        self,
        supervisor_id: uuid.UUID,
        ended_at: datetime,
        end_reason: str,
    ) -> list[uuid.UUID]:
        """Close all open student links when a supervisor is deactivated; return affected student user IDs (FR-UNI-11)."""
        stmt = (
            select(SupervisorLink, Student.user_id)
            .join(InstitutionalMembership, SupervisorLink.membership_id == InstitutionalMembership.id)
            .join(Student, InstitutionalMembership.student_id == Student.id)
            .where(
                SupervisorLink.supervisor_id == supervisor_id,
                SupervisorLink.ended_at.is_(None),
            )
            .with_for_update()
        )
        rows = self.db.execute(stmt).all()
        affected_student_user_ids: list[uuid.UUID] = []
        for link, student_user_id in rows:
            link.ended_at = ended_at
            link.end_reason = end_reason
            affected_student_user_ids.append(student_user_id)
        self.db.flush()
        return affected_student_user_ids

    def create(self, link: SupervisorLink) -> SupervisorLink:
        """Persist a new SupervisorLink row and flush."""
        self.db.add(link)
        self.db.flush()
        return link
