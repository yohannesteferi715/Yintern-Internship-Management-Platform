"""Pydantic schemas for Organization profile and Workplace Mentors (FR-ORG-01, FR-ORG-02)."""

from datetime import datetime
import uuid

from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator

from app.models.enums import UserStatus
from app.schemas.institutions import (
    strip_optional_text,
    strip_required_text,
)
from app.schemas.university import UniversityProfileUpdateRequest, reject_explicit_nulls


class OrganizationProfileUpdateRequest(UniversityProfileUpdateRequest):
    """Fields allowed when updating or resubmitting an Organization profile (FR-INS-06/07, FR-ORG-01)."""

    industry: str | None = Field(default=None, max_length=120)

    @field_validator("industry")
    @classmethod
    def check_industry(cls, value: str | None) -> str | None:
        return strip_optional_text(value)


class MentorCreateRequest(BaseModel):
    """Payload for a verified Organization Admin creating a workplace mentor account (FR-ORG-02)."""

    email: EmailStr
    full_name: str = Field(min_length=2, max_length=255)
    job_title: str | None = Field(default=None, max_length=150)
    phone: str | None = Field(default=None, max_length=50)

    @field_validator("full_name")
    @classmethod
    def check_full_name(cls, value: str) -> str:
        return strip_required_text(value, 2, "Mentor full name")

    @field_validator("job_title")
    @classmethod
    def check_job_title(cls, value: str | None) -> str | None:
        return strip_optional_text(value)

    @field_validator("phone")
    @classmethod
    def check_phone(cls, value: str | None) -> str | None:
        return strip_optional_text(value)

    @model_validator(mode="after")
    def validate_required_updates(self) -> "MentorUpdateRequest":
        reject_explicit_nulls(self, ("full_name",))
        return self


class MentorUpdateRequest(BaseModel):
    """Payload to update mentor profile attributes within own organization."""

    full_name: str | None = Field(default=None, min_length=2, max_length=255)
    job_title: str | None = Field(default=None, max_length=150)
    phone: str | None = Field(default=None, max_length=50)

    @field_validator("full_name")
    @classmethod
    def check_full_name(cls, value: str | None) -> str | None:
        return None if value is None else strip_required_text(value, 2, "Mentor full name")

    @field_validator("job_title")
    @classmethod
    def check_job_title(cls, value: str | None) -> str | None:
        return strip_optional_text(value)

    @field_validator("phone")
    @classmethod
    def check_phone(cls, value: str | None) -> str | None:
        return strip_optional_text(value)

    @model_validator(mode="after")
    def validate_required_updates(self) -> "MentorUpdateRequest":
        reject_explicit_nulls(self, ("full_name",))
        return self


class MentorStatusChangeRequest(BaseModel):
    """Mandatory reason when deactivating or reactivating a mentor account."""

    reason: str = Field(min_length=3, max_length=500)

    @field_validator("reason")
    @classmethod
    def check_reason(cls, value: str) -> str:
        return strip_required_text(value, 3, "Reason")


class MentorPublic(BaseModel):
    """Combined mentor profile and account status representation."""

    id: uuid.UUID
    user_id: uuid.UUID
    organization_id: uuid.UUID
    full_name: str
    email: EmailStr
    job_title: str | None = None
    phone: str | None = None
    user_status: UserStatus
    status_reason: str | None = None
    last_login_at: datetime | None = None
    created_at: datetime
    updated_at: datetime


class MentorCreateResponse(BaseModel):
    """Created workplace mentor plus one-time activation code (FR-IAM-10)."""

    mentor: MentorPublic
    activation_code: str
    expires_at: datetime


class MentorListResponse(BaseModel):
    """Paginated organization mentor list."""

    items: list[MentorPublic]
    total: int
    page: int
    page_size: int
