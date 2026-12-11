"""Pydantic schemas for Super Admin administrator account management (FR-ADM-02..06)."""

from datetime import datetime
from enum import StrEnum
from typing import Literal
import uuid

from pydantic import BaseModel, EmailStr, Field, field_validator

from app.models.enums import CodePurpose, UserRole, UserStatus
from app.schemas.auth import UserPublic


class AdminCreateRequest(BaseModel):
    """Payload for Super Admin registering a new administrator account (FR-ADM-02)."""

    email: EmailStr
    full_name: str = Field(min_length=2, max_length=255)
    role: Literal[UserRole.PLATFORM_ADMIN, UserRole.SUPER_ADMIN] = UserRole.PLATFORM_ADMIN

    @field_validator("full_name")
    @classmethod
    def strip_full_name(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Full name must contain at least 2 characters.")
        return cleaned


class AdminCreateResponse(BaseModel):
    """Created administrator plus the one-time activation code (FR-IAM-10)."""

    user: UserPublic
    activation_code: str
    expires_at: datetime


class CodeIssueResponse(BaseModel):
    """One-time activation or reset code returned once to the issuing administrator."""

    user_id: uuid.UUID
    purpose: CodePurpose
    code: str
    expires_at: datetime


class AdminStatusAction(StrEnum):
    """Lifecycle actions available to Super Admin for administrator accounts (FR-ADM-03)."""

    SUSPEND = "SUSPEND"
    DEACTIVATE = "DEACTIVATE"
    REACTIVATE = "REACTIVATE"


class AdminStatusUpdateRequest(BaseModel):
    """Status transition request with mandatory reason (FR-ADM-06)."""

    action: AdminStatusAction
    reason: str = Field(min_length=3, max_length=500)

    @field_validator("reason")
    @classmethod
    def strip_reason(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 3:
            raise ValueError("A reason of at least 3 characters is required.")
        return cleaned


class AdminListResponse(BaseModel):
    """Paginated list of administrator accounts."""

    items: list[UserPublic]
    total: int
    page: int
    page_size: int


class AdminOverviewResponse(BaseModel):
    """Read-only overview response for Super Admin / Platform Admin portal (OI-02)."""

    message: str
    caller_role: UserRole
    can_manage_administrators: bool
    note: str
