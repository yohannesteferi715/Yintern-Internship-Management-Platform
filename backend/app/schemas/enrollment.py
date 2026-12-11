"""Pydantic schemas for university supervisors, exports, and student enrollment (FR-UNI-03..11)."""

from datetime import datetime
from enum import StrEnum
import uuid

from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator

from app.models.enums import UserStatus
from app.schemas.institutions import strip_optional_text, strip_required_text
from app.schemas.university import reject_explicit_nulls


class SupervisorExportFormat(StrEnum):
    """Supported supervisor directory export formats (FR-UNI-05)."""

    CSV = "csv"
    XLSX = "xlsx"


class SupervisorCreateRequest(BaseModel):
    """Payload for a verified University Admin registering a supervisor (FR-UNI-03, FR-UNI-04)."""

    supervisor_code: str = Field(min_length=1, max_length=64)
    full_name: str = Field(min_length=2, max_length=255)
    department_id: uuid.UUID
    email: EmailStr
    phone: str | None = Field(default=None, max_length=50)

    @field_validator("supervisor_code")
    @classmethod
    def check_code(cls, value: str) -> str:
        return strip_required_text(value, 1, "Supervisor ID")

    @field_validator("full_name")
    @classmethod
    def check_name(cls, value: str) -> str:
        return strip_required_text(value, 2, "Supervisor full name")

    @field_validator("phone")
    @classmethod
    def check_phone(cls, value: str | None) -> str | None:
        return strip_optional_text(value)


class SupervisorUpdateRequest(BaseModel):
    """Payload to edit an existing supervisor in own verified university."""

    supervisor_code: str | None = Field(default=None, min_length=1, max_length=64)
    full_name: str | None = Field(default=None, min_length=2, max_length=255)
    department_id: uuid.UUID | None = None
    phone: str | None = Field(default=None, max_length=50)

    @field_validator("supervisor_code")
    @classmethod
    def check_code(cls, value: str | None) -> str | None:
        return None if value is None else strip_required_text(value, 1, "Supervisor ID")

    @field_validator("full_name")
    @classmethod
    def check_name(cls, value: str | None) -> str | None:
        return None if value is None else strip_required_text(value, 2, "Supervisor full name")

    @field_validator("phone")
    @classmethod
    def check_phone(cls, value: str | None) -> str | None:
        return strip_optional_text(value)

    @model_validator(mode="after")
    def validate_required_updates(self) -> "SupervisorUpdateRequest":
        reject_explicit_nulls(self, ("supervisor_code", "full_name", "department_id"))
        return self


class SupervisorPublic(BaseModel):
    """Supervisor profile combined with user account and department info."""

    id: uuid.UUID
    user_id: uuid.UUID
    university_id: uuid.UUID
    university_name: str | None = None
    department_id: uuid.UUID
    department_name: str
    supervisor_code: str
    full_name: str
    email: EmailStr
    phone: str | None = None
    user_status: UserStatus
    status_reason: str | None = None
    last_login_at: datetime | None = None
    created_at: datetime
    updated_at: datetime


class SupervisorCreateResponse(BaseModel):
    """Registered supervisor plus one-time activation code (FR-IAM-10)."""

    supervisor: SupervisorPublic
    activation_code: str
    expires_at: datetime


class SupervisorStatusResponse(BaseModel):
    """Status update response reporting how many student links closed on supervisor deactivation."""

    supervisor: SupervisorPublic
    closed_link_count: int = 0


class SupervisorListResponse(BaseModel):
    """Paginated supervisor registry list."""

    items: list[SupervisorPublic]
    total: int
    page: int
    page_size: int


class EnrolledStudentCreateRequest(BaseModel):
    """Payload for a verified University Admin registering an eligible student (FR-UNI-07..10)."""

    student_code: str = Field(min_length=1, max_length=64)
    full_name: str = Field(min_length=2, max_length=255)
    email: EmailStr
    department_id: uuid.UUID
    batch: str = Field(min_length=1, max_length=64)
    phone: str | None = Field(default=None, max_length=50)

    @field_validator("student_code")
    @classmethod
    def check_student_code(cls, value: str) -> str:
        return strip_required_text(value, 1, "Student ID")

    @field_validator("full_name")
    @classmethod
    def check_full_name(cls, value: str) -> str:
        return strip_required_text(value, 2, "Student full name")

    @field_validator("batch")
    @classmethod
    def check_batch(cls, value: str) -> str:
        return strip_required_text(value, 1, "Academic year or batch")

    @field_validator("phone")
    @classmethod
    def check_phone(cls, value: str | None) -> str | None:
        return strip_optional_text(value)


class EnrolledStudentUpdateRequest(BaseModel):
    """Payload for updating an enrolled student's university record."""

    student_code: str | None = Field(default=None, min_length=1, max_length=64)
    full_name: str | None = Field(default=None, min_length=2, max_length=255)
    department_id: uuid.UUID | None = None
    batch: str | None = Field(default=None, min_length=1, max_length=64)
    phone: str | None = Field(default=None, max_length=50)

    @field_validator("student_code")
    @classmethod
    def check_student_code(cls, value: str | None) -> str | None:
        return None if value is None else strip_required_text(value, 1, "Student ID")

    @field_validator("full_name")
    @classmethod
    def check_full_name(cls, value: str | None) -> str | None:
        return None if value is None else strip_required_text(value, 2, "Student full name")

    @field_validator("batch")
    @classmethod
    def check_batch(cls, value: str | None) -> str | None:
        return None if value is None else strip_required_text(value, 1, "Academic year or batch")

    @field_validator("phone")
    @classmethod
    def check_phone(cls, value: str | None) -> str | None:
        return strip_optional_text(value)

    @model_validator(mode="after")
    def validate_required_updates(self) -> "EnrolledStudentUpdateRequest":
        reject_explicit_nulls(self, ("student_code", "full_name", "department_id", "batch"))
        return self


class EnrolledStudentPublic(BaseModel):
    """Enrolled student record visible to own University Admin."""

    id: uuid.UUID
    user_id: uuid.UUID
    membership_id: uuid.UUID
    university_id: uuid.UUID
    department_id: uuid.UUID
    department_name: str
    student_code: str
    full_name: str
    email: EmailStr
    batch: str
    phone: str | None = None
    user_status: UserStatus
    status_reason: str | None = None
    linked_supervisor_name: str | None = None
    linked_supervisor_code: str | None = None
    last_login_at: datetime | None = None
    created_at: datetime
    updated_at: datetime


class EnrolledStudentCreateResponse(BaseModel):
    """Registered eligible student plus one-time activation code (FR-UNI-09, FR-IAM-10)."""

    student: EnrolledStudentPublic
    activation_code: str
    expires_at: datetime


class EnrolledStudentListResponse(BaseModel):
    """Paginated list of enrolled students in own university."""

    items: list[EnrolledStudentPublic]
    total: int
    page: int
    page_size: int


class BulkStudentCreatedRow(BaseModel):
    """Successfully enrolled student row from CSV/Excel bulk upload."""

    row_number: int
    student: EnrolledStudentPublic
    activation_code: str
    expires_at: datetime


class BulkStudentErrorRow(BaseModel):
    """Row-level validation or duplicate failure reported during bulk upload."""

    row_number: int
    student_code: str | None = None
    email: str | None = None
    field: str | None = None
    message: str


class BulkStudentUploadResponse(BaseModel):
    """Summary of processed rows, enrolled students, and row-by-row validation errors."""

    total_rows: int
    created_count: int
    failed_count: int
    created: list[BulkStudentCreatedRow] = Field(default_factory=list)
    errors: list[BulkStudentErrorRow] = Field(default_factory=list)


class MemberStatusChangeRequest(BaseModel):
    """Mandatory reason when deactivating or reactivating a supervisor or student."""

    reason: str = Field(min_length=3, max_length=500)

    @field_validator("reason")
    @classmethod
    def check_reason(cls, value: str) -> str:
        return strip_required_text(value, 3, "Reason")
