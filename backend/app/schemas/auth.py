"""Pydantic schemas for authentication, account activation, and password reset."""

from datetime import datetime
from typing import Literal
import uuid

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.models.enums import UserRole, UserStatus


def _validate_password_strength(value: str) -> str:
    if len(value) < 8 or len(value) > 128 or not value.strip():
        raise ValueError("Password must be between 8 and 128 non-whitespace characters.")
    return value


class UserPublic(BaseModel):
    """Public/authenticated representation of a User without sensitive hashes."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    email: EmailStr
    full_name: str
    position: str | None = None
    role: UserRole
    status: UserStatus
    university_id: uuid.UUID | None = None
    organization_id: uuid.UUID | None = None
    status_changed_at: datetime | None = None
    status_reason: str | None = None
    last_login_at: datetime | None = None
    created_at: datetime


class LoginRequest(BaseModel):
    """Credentials payload for email/password login (FR-IAM-01)."""

    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class LoginResponse(BaseModel):
    """Successful login response with bearer session token and user profile."""

    access_token: str
    token_type: Literal["bearer"] = "bearer"
    expires_at: datetime
    user: UserPublic


class ActivateAccountRequest(BaseModel):
    """Payload to activate a PENDING_ACTIVATION account with a one-time code (FR-IAM-08)."""

    email: EmailStr
    code: str = Field(min_length=4, max_length=24)
    new_password: str = Field(min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def check_password(cls, value: str) -> str:
        return _validate_password_strength(value)


class ResetPasswordWithCodeRequest(BaseModel):
    """Payload to set a new password using an admin-issued reset code (FR-IAM-13)."""

    email: EmailStr
    code: str = Field(min_length=4, max_length=24)
    new_password: str = Field(min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def check_password(cls, value: str) -> str:
        return _validate_password_strength(value)


class MessageResponse(BaseModel):
    """Generic action confirmation response."""

    message: str
