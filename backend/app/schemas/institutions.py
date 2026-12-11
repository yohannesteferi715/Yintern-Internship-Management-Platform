"""Pydantic schemas for public institution registration and Super Admin verification (FR-INS-01..10)."""

from datetime import datetime
from typing import Literal
import uuid

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

from app.models.enums import InstitutionStatus, InstitutionType, UserStatus, VerificationDecision
from app.schemas.auth import UserPublic, _validate_password_strength


def strip_required_text(value: str, min_len: int, label: str) -> str:
    """Trim whitespace and enforce minimum length on required text fields."""
    cleaned = value.strip()
    if len(cleaned) < min_len:
        raise ValueError(f"{label} must contain at least {min_len} characters.")
    return cleaned


def strip_optional_text(value: str | None) -> str | None:
    """Trim optional strings, converting blank values to None."""
    if value is None:
        return None
    cleaned = value.strip()
    return cleaned if cleaned else None


def normalize_website_url(value: str | None) -> str | None:
    """Normalize optional website URL and validate http(s) scheme."""
    cleaned = strip_optional_text(value)
    if cleaned is None:
        return None
    lowered = cleaned.lower()
    if not (lowered.startswith("http://") or lowered.startswith("https://")):
        raise ValueError("Website must start with http:// or https://.")
    return cleaned


class InstitutionFieldsBase(BaseModel):
    """Shared profile attributes for both Universities and Organizations."""

    name: str = Field(min_length=2, max_length=255)
    country: str = Field(min_length=2, max_length=120)
    city: str = Field(min_length=2, max_length=120)
    official_email: EmailStr
    phone: str = Field(min_length=3, max_length=50)
    website: str | None = Field(default=None, max_length=255)
    registration_no: str = Field(min_length=2, max_length=120)
    description: str | None = Field(default=None, max_length=2000)

    @field_validator("name")
    @classmethod
    def check_name(cls, value: str) -> str:
        return strip_required_text(value, 2, "Official name")

    @field_validator("country")
    @classmethod
    def check_country(cls, value: str) -> str:
        return strip_required_text(value, 2, "Country")

    @field_validator("city")
    @classmethod
    def check_city(cls, value: str) -> str:
        return strip_required_text(value, 2, "City")

    @field_validator("phone")
    @classmethod
    def check_phone(cls, value: str) -> str:
        return strip_required_text(value, 3, "Phone")

    @field_validator("registration_no")
    @classmethod
    def check_registration_no(cls, value: str) -> str:
        return strip_required_text(value, 2, "Registration number")

    @field_validator("website")
    @classmethod
    def check_website(cls, value: str | None) -> str | None:
        return normalize_website_url(value)

    @field_validator("description")
    @classmethod
    def check_description(cls, value: str | None) -> str | None:
        return strip_optional_text(value)


class FirstAdminFieldsMixin(BaseModel):
    """First administrator details supplied at public institution registration (FR-IAM-11)."""

    admin_full_name: str = Field(min_length=2, max_length=255)
    admin_position: str = Field(min_length=2, max_length=150)
    admin_email: EmailStr
    admin_password: str = Field(min_length=8, max_length=128)

    @field_validator("admin_full_name")
    @classmethod
    def check_admin_full_name(cls, value: str) -> str:
        return strip_required_text(value, 2, "Administrator full name")

    @field_validator("admin_position")
    @classmethod
    def check_admin_position(cls, value: str) -> str:
        return strip_required_text(value, 2, "Administrator position")

    @field_validator("admin_password")
    @classmethod
    def check_admin_password(cls, value: str) -> str:
        return _validate_password_strength(value)


class UniversityRegistrationRequest(InstitutionFieldsBase, FirstAdminFieldsMixin):
    """Public registration payload for a University and its first admin (FR-INS-02)."""


class OrganizationRegistrationRequest(InstitutionFieldsBase, FirstAdminFieldsMixin):
    """Public registration payload for an Organization and its first admin (FR-INS-03)."""

    industry: str | None = Field(default=None, max_length=120)

    @field_validator("industry")
    @classmethod
    def check_industry(cls, value: str | None) -> str | None:
        return strip_optional_text(value)


class UniversityPublic(BaseModel):
    """Public/authenticated representation of a University record."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    country: str
    city: str
    official_email: EmailStr
    phone: str
    website: str | None = None
    registration_no: str
    description: str | None = None
    status: InstitutionStatus
    submitted_at: datetime
    reviewed_at: datetime | None = None
    review_reason: str | None = None
    created_at: datetime
    updated_at: datetime


class OrganizationPublic(BaseModel):
    """Public/authenticated representation of an Organization record."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    country: str
    city: str
    official_email: EmailStr
    phone: str
    website: str | None = None
    registration_no: str
    industry: str | None = None
    description: str | None = None
    status: InstitutionStatus
    submitted_at: datetime
    reviewed_at: datetime | None = None
    review_reason: str | None = None
    created_at: datetime
    updated_at: datetime


class UniversityRegistrationResponse(BaseModel):
    """Response returned upon University public registration (AC-01)."""

    university: UniversityPublic
    admin_user: UserPublic


class OrganizationRegistrationResponse(BaseModel):
    """Response returned upon Organization public registration."""

    organization: OrganizationPublic
    admin_user: UserPublic


class DuplicateInstitutionWarning(BaseModel):
    """Duplicate official name or registration number match warning (FR-INS-09)."""

    id: uuid.UUID
    name: str
    registration_no: str
    status: InstitutionStatus
    matched_on: list[Literal["name", "registration_no"]]


class PrimaryAdminSummary(BaseModel):
    """Summary of the institution's administrator for Super Admin verification review."""

    id: uuid.UUID
    full_name: str
    email: EmailStr
    position: str | None = None
    status: UserStatus


class InstitutionVerificationItem(BaseModel):
    """Unified queue entry for Universities and Organizations pending/reviewed by Super Admin."""

    id: uuid.UUID
    institution_type: InstitutionType
    name: str
    country: str
    city: str
    official_email: EmailStr
    phone: str
    website: str | None = None
    registration_no: str
    industry: str | None = None
    description: str | None = None
    status: InstitutionStatus
    submitted_at: datetime
    reviewed_by: uuid.UUID | None = None
    reviewed_at: datetime | None = None
    review_reason: str | None = None
    primary_admin: PrimaryAdminSummary | None = None
    duplicate_warnings: list[DuplicateInstitutionWarning] = Field(default_factory=list)


class InstitutionVerificationListResponse(BaseModel):
    """Paginated Super Admin institution verification queue response."""

    items: list[InstitutionVerificationItem]
    total: int
    page: int
    page_size: int


class InstitutionReviewRequest(BaseModel):
    """Super Admin approval or rejection decision with mandatory rejection reason (FR-INS-05, FR-INS-10)."""

    decision: VerificationDecision
    reason: str | None = Field(default=None, max_length=500)

    @model_validator(mode="after")
    def validate_reason_for_rejection(self) -> "InstitutionReviewRequest":
        cleaned = strip_optional_text(self.reason)
        self.reason = cleaned
        if self.decision == VerificationDecision.REJECT and (cleaned is None or len(cleaned) < 3):
            raise ValueError("A rejection reason of at least 3 characters is required.")
        return self
