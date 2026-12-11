"""Supervisor Link history ORM model (SRS 6.1, 6.2, FR-SUP-01..08)."""

from datetime import datetime
import uuid

from sqlalchemy import DateTime, ForeignKey, Index, String, Uuid, func, text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin


class SupervisorLink(Base, TimestampMixin):
    """Append-only student-to-supervisor relationship with at most one open link per membership."""

    __tablename__ = "supervisor_links"
    __table_args__ = (
        Index("ix_supervisor_links_membership_id", "membership_id"),
        Index("ix_supervisor_links_supervisor_id", "supervisor_id"),
        Index(
            "uq_supervisor_links_open_membership",
            "membership_id",
            unique=True,
            postgresql_where=text("ended_at IS NULL"),
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    membership_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("institutional_memberships.id", ondelete="RESTRICT"),
        nullable=False,
    )
    supervisor_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("university_supervisors.id", ondelete="RESTRICT"),
        nullable=False,
    )
    linked_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    end_reason: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
