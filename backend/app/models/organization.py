"""Organization ORM model (SRS 6.1, FR-INS-01..10, FR-ORG-01)."""

from datetime import datetime
import uuid

from sqlalchemy import CheckConstraint, DateTime, Enum as SAEnum, ForeignKey, Index, String, Text, Uuid, func, text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin
from app.models.enums import InstitutionStatus


class Organization(Base, TimestampMixin):
    """Registered host employer/organization with Super Admin verification state."""

    __tablename__ = "organizations"
    __table_args__ = (
        CheckConstraint("official_email = lower(official_email)", name="official_email_lowercase"),
        Index("ix_organizations_status", "status"),
        Index("ix_organizations_lower_name", text("lower(name)")),
        Index("ix_organizations_lower_reg_no", text("lower(registration_no)")),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    country: Mapped[str] = mapped_column(String(120), nullable=False)
    city: Mapped[str] = mapped_column(String(120), nullable=False)
    official_email: Mapped[str] = mapped_column(String(320), nullable=False)
    phone: Mapped[str] = mapped_column(String(50), nullable=False)
    website: Mapped[str | None] = mapped_column(String(255), nullable=True)
    registration_no: Mapped[str] = mapped_column(String(120), nullable=False)
    industry: Mapped[str | None] = mapped_column(String(120), nullable=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[InstitutionStatus] = mapped_column(
        SAEnum(InstitutionStatus, native_enum=False, length=32),
        nullable=False,
        default=InstitutionStatus.PENDING_VERIFICATION,
    )
    submitted_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    reviewed_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    review_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
