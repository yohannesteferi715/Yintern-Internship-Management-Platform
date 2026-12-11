"""Pydantic schemas for Student self-service profile and Supervisor Links (FR-STU-01, FR-SUP-01..09)."""

from datetime import datetime
from typing import Literal
import uuid

from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator

from app.schemas.auth import UserPublic, _validate_password_strength
from app.schemas.institutions import (
    normalize_website_url,
    strip_optional_text,
    strip_required_text,
)
from app.schemas.university import reject_explicit_nulls


class IndependentStudentRegisterRequest(BaseModel):
    """Public self-registration payload for individuals not enrolled through a university."""

    full_name: str = Field(min_length=2, max_length=255)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    phone: str | None = Field(default=None, max_length=50)

    @field_validator("full_name")
    @classmethod
    def check_full_name(cls, value: str) -> str:
        return strip_required_text(value, 2, "Full name")

    @field_validator("password")
    @classmethod
    def check_password(cls, value: str) -> str:
        return _validate_password_strength(value)

    @field_validator("phone")
    @classmethod
    def check_phone(cls, value: str | None) -> str | None:
        return strip_optional_text(value)


class StudentProfileUpdateRequest(BaseModel):
    """Self-service profile fields editable by the authenticated Student (FR-STU-01)."""

    full_name: str | None = Field(default=None, min_length=2, max_length=255)
    phone: str | None = Field(default=None, max_length=50)
    bio: str | None = Field(default=None, max_length=2000)
    skills: str | None = Field(default=None, max_length=1000)
    github_url: str | None = Field(default=None, max_length=255)
    linkedin_url: str | None = Field(default=None, max_length=255)

    @field_validator("full_name")
    @classmethod
    def check_full_name(cls, value: str | None) -> str | None:
        return None if value is None else strip_required_text(value, 2, "Full name")

    @field_validator("phone", "bio", "skills")
    @classmethod
    def check_optional_text(cls, value: str | None) -> str | None:
        return strip_optional_text(value)

    @field_validator("github_url", "linkedin_url")
    @classmethod
    def check_profile_url(cls, value: str | None) -> str | None:
        return normalize_website_url(value)

    @model_validator(mode="after")
    def validate_required_updates(self) -> "StudentProfileUpdateRequest":
        reject_explicit_nulls(self, ("full_name",))
        return self


class EligibleSupervisorOption(BaseModel):
    """Active supervisor in the student's university selectable for supervision link."""

    id: uuid.UUID
    supervisor_code: str
    full_name: str
    email: EmailStr
    department_id: uuid.UUID
    department_name: str
    is_own_department: bool


class EligibleSupervisorListResponse(BaseModel):
    """Ordered list of active supervisors (student's department listed first per FR-SUP-02)."""

    items: list[EligibleSupervisorOption]
    total: int


class SupervisorLinkRecord(BaseModel):
    """Current or historical supervisor link entry (FR-SUP-03)."""

    id: uuid.UUID
    supervisor_id: uuid.UUID
    supervisor_code: str
    supervisor_name: str
    supervisor_email: EmailStr
    department_name: str
    linked_at: datetime
    ended_at: datetime | None = None
    end_reason: str | None = None


class SupervisorLinkCreateRequest(BaseModel):
    """Request for student recording or changing their university supervisor (FR-SUP-01, FR-SUP-09)."""

    supervisor_id: uuid.UUID | None = None
    supervisor_code: str | None = Field(default=None, max_length=64)
    acknowledge_privacy_notice: bool

    @field_validator("supervisor_code")
    @classmethod
    def check_code(cls, value: str | None) -> str | None:
        return strip_optional_text(value)

    @model_validator(mode="after")
    def validate_selection_and_notice(self) -> "SupervisorLinkCreateRequest":
        if self.supervisor_id is None and self.supervisor_code is None:
            raise ValueError("Please select a supervisor or enter their supervisor ID.")
        if not self.acknowledge_privacy_notice:
            raise ValueError(
                "You must acknowledge that your supervisor will see your institutional internship records."
            )
        return self


class StudentPortalProfile(BaseModel):
    """Complete authenticated student/individual profile, optional enrollment, and supervisor links."""

    id: uuid.UUID
    user_id: uuid.UUID
    account_type: Literal["INSTITUTIONAL", "INDEPENDENT"]
    membership_id: uuid.UUID | None = None
    email: EmailStr
    full_name: str
    phone: str | None = None
    bio: str | None = None
    skills: str | None = None
    github_url: str | None = None
    linkedin_url: str | None = None
    university_id: uuid.UUID | None = None
    university_name: str | None = None
    department_id: uuid.UUID | None = None
    department_name: str | None = None
    student_code: str | None = None
    batch: str | None = None
    current_supervisor_link: SupervisorLinkRecord | None = None
    supervisor_link_history: list[SupervisorLinkRecord] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime


class IndependentStudentRegisterResponse(BaseModel):
    """Response returned after self-registering an independent individual account."""

    user: UserPublic
    profile: StudentPortalProfile
