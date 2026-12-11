"""Institutional Membership ORM model (SRS 6.1, FR-UNI-08, FR-UNI-10, OI-09)."""

import uuid

from sqlalchemy import ForeignKey, Index, String, Uuid, text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin


class InstitutionalMembership(Base, TimestampMixin):
    """Enrollment link between a Student and their sponsoring University and Department."""

    __tablename__ = "institutional_memberships"
    __table_args__ = (
        Index("ix_institutional_memberships_university_id", "university_id"),
        Index("ix_institutional_memberships_department_id", "department_id"),
        Index(
            "uq_institutional_memberships_uni_lower_code",
            "university_id",
            text("lower(student_code)"),
            unique=True,
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    student_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("students.id", ondelete="RESTRICT"),
        nullable=False,
        unique=True,
    )
    university_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("universities.id", ondelete="RESTRICT"),
        nullable=False,
    )
    department_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("departments.id", ondelete="RESTRICT"),
        nullable=False,
    )
    student_code: Mapped[str] = mapped_column(String(64), nullable=False)
    batch: Mapped[str] = mapped_column(String(64), nullable=False)
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    updated_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
