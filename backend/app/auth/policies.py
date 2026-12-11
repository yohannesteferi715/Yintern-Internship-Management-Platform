"""Deny-by-default ownership and relationship policy helpers (Architecture Diagram 12)."""

import uuid
from starlette import status

from app.core.exceptions import AppError
from app.models.enums import UserRole
from app.models.user import User


def require_owner_or_super_admin(current_user: User, owner_user_id: uuid.UUID) -> None:
    """Ensure the caller owns the resource or holds SUPER_ADMIN authority."""
    if current_user.role == UserRole.SUPER_ADMIN:
        return
    if current_user.id != owner_user_id:
        raise AppError(
            code="FORBIDDEN",
            message="You do not have permission to access this resource.",
            status_code=status.HTTP_403_FORBIDDEN,
        )


def require_same_tenant(
    current_user: User,
    expected_tenant_id: uuid.UUID | None,
    actual_tenant_id: uuid.UUID | None,
) -> None:
    """Ensure caller belongs to the target university/organization scope unless SUPER_ADMIN."""
    if current_user.role == UserRole.SUPER_ADMIN:
        return
    if expected_tenant_id is None or actual_tenant_id is None or expected_tenant_id != actual_tenant_id:
        raise AppError(
            code="FORBIDDEN",
            message="You do not have permission to access records outside your institution.",
            status_code=status.HTTP_403_FORBIDDEN,
        )
