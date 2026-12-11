"""Pydantic schemas for University profile management and Departments (FR-UNI-01, FR-UNI-02)."""

from datetime import datetime
import uuid

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

from app.schemas.institutions import (
    normalize_website_url,
    strip_optional_text,
    strip_required_text,
)


def reject_explicit_nulls(model: BaseModel, required_fields: tuple[str, ...]) -> None:
    """Reject JSON null passed explicitly for non-nullable fields during partial updates."""
    for field_name in required_fields:
        if field_name in model.model_fields_set and getattr(model, field_name) is None:
            raise ValueError(f"{field_name} cannot be null.")


class UniversityProfileUpdateRequest(BaseModel):
    """Fields allowed when updating or resubmitting a University profile (FR-INS-06/07, FR-UNI-01)."""

    name: str | None = Field(default=None, min_length=2, max_length=255)
    country: str | None = Field(default=None, min_length=2, max_length=120)
    city: str | None = Field(default=None, min_length=2, max_length=120)
    official_email: EmailStr | None = None
    phone: str | None = Field(default=None, min_length=3, max_length=50)
    website: str | None = Field(default=None, max_length=255)
    registration_no: str | None = Field(default=None, min_length=2, max_length=120)
    description: str | None = Field(default=None, max_length=2000)

    @field_validator("name")
    @classmethod
    def check_name(cls, value: str | None) -> str | None:
        return None if value is None else strip_required_text(value, 2, "Official name")

    @field_validator("country")
    @classmethod
    def check_country(cls, value: str | None) -> str | None:
        return None if value is None else strip_required_text(value, 2, "Country")

    @field_validator("city")
    @classmethod
    def check_city(cls, value: str | None) -> str | None:
        return None if value is None else strip_required_text(value, 2, "City")

    @field_validator("phone")
    @classmethod
    def check_phone(cls, value: str | None) -> str | None:
        return None if value is None else strip_required_text(value, 3, "Phone")

    @field_validator("registration_no")
    @classmethod
    def check_reg(cls, value: str | None) -> str | None:
        return None if value is None else strip_required_text(value, 2, "Registration number")

    @field_validator("website")
    @classmethod
    def check_website(cls, value: str | None) -> str | None:
        return normalize_website_url(value)

    @field_validator("description")
    @classmethod
    def check_description(cls, value: str | None) -> str | None:
        return strip_optional_text(value)

    @model_validator(mode="after")
    def validate_required_updates(self) -> "UniversityProfileUpdateRequest":
        reject_explicit_nulls(
            self,
            ("name", "country", "city", "official_email", "phone", "registration_no"),
        )
        return self


class DepartmentCreateRequest(BaseModel):
    """Payload to create a department in a verified university (FR-UNI-02)."""

    name: str = Field(min_length=2, max_length=150)
    code: str | None = Field(default=None, max_length=50)

    @field_validator("name")
    @classmethod
    def check_name(cls, value: str) -> str:
        return strip_required_text(value, 2, "Department name")

    @field_validator("code")
    @classmethod
    def check_code(cls, value: str | None) -> str | None:
        return strip_optional_text(value)

    @model_validator(mode="after")
    def validate_required_updates(self) -> "DepartmentUpdateRequest":
        reject_explicit_nulls(self, ("name",))
        return self


class DepartmentUpdateRequest(BaseModel):
    """Payload to update an existing department."""

    name: str | None = Field(default=None, min_length=2, max_length=150)
    code: str | None = Field(default=None, max_length=50)

    @field_validator("name")
    @classmethod
    def check_name(cls, value: str | None) -> str | None:
        return None if value is None else strip_required_text(value, 2, "Department name")

    @field_validator("code")
    @classmethod
    def check_code(cls, value: str | None) -> str | None:
        return strip_optional_text(value)

    @model_validator(mode="after")
    def validate_required_updates(self) -> "DepartmentUpdateRequest":
        reject_explicit_nulls(self, ("name",))
        return self


class DepartmentPublic(BaseModel):
    """Public/authenticated department representation."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    university_id: uuid.UUID
    name: str
    code: str | None = None
    is_active: bool
    created_at: datetime
    updated_at: datetime


class DepartmentListResponse(BaseModel):
    """List response of university departments."""

    items: list[DepartmentPublic]
    total: int
