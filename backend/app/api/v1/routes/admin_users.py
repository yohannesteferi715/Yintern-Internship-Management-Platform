"""Super Admin administrator lifecycle and platform overview endpoints."""

import uuid

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.auth.dependencies import require_roles
from app.core.config import Settings, get_settings
from app.db.session import get_db
from app.models.enums import CodePurpose, UserRole, UserStatus
from app.models.user import User
from app.schemas.admin import (
    AdminCreateRequest,
    AdminCreateResponse,
    AdminListResponse,
    AdminOverviewResponse,
    AdminStatusUpdateRequest,
    CodeIssueResponse,
)
from app.schemas.auth import UserPublic
from app.services.admin_service import AdminService

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get(
    "/overview",
    response_model=AdminOverviewResponse,
    summary="Platform administration portal overview",
)
def get_admin_overview(
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.PLATFORM_ADMIN)),
) -> AdminOverviewResponse:
    """Return read-only portal metadata for Super Admin and Platform Admin roles (OI-02)."""
    is_super = current_user.role == UserRole.SUPER_ADMIN
    return AdminOverviewResponse(
        message="Administration portal ready.",
        caller_role=current_user.role,
        can_manage_administrators=is_super,
        note=(
            "Super Admin authority active for administrator management and verification."
            if is_super
            else "Platform Administrator permissions are read-only in V0 pending v1 scope definition (OI-02)."
        ),
    )


@router.get(
    "/users",
    response_model=AdminListResponse,
    summary="List administrator accounts (Super Admin only)",
)
def list_administrators(
    status_filter: UserStatus | None = Query(default=None, alias="status"),
    search: str | None = Query(default=None, max_length=120),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    _current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN)),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> AdminListResponse:
    """Return paginated administrator accounts."""
    items, total = AdminService(db=db, settings=settings).list_administrators(
        status_filter=status_filter,
        search=search,
        page=page,
        page_size=page_size,
    )
    return AdminListResponse(
        items=[UserPublic.model_validate(item) for item in items],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.post(
    "/users",
    response_model=AdminCreateResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register an administrator account (Super Admin only)",
)
def register_administrator(
    payload: AdminCreateRequest,
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN)),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> AdminCreateResponse:
    """Create a PENDING_ACTIVATION administrator and return its one-time activation code."""
    user, raw_code, expires_at = AdminService(db=db, settings=settings).register_admin(
        actor=current_user,
        payload=payload,
    )
    return AdminCreateResponse(
        user=UserPublic.model_validate(user),
        activation_code=raw_code,
        expires_at=expires_at,
    )


@router.post(
    "/users/{user_id}/regenerate-activation-code",
    response_model=CodeIssueResponse,
    summary="Regenerate activation code for an unactivated administrator (Super Admin only)",
)
def regenerate_activation_code(
    user_id: uuid.UUID,
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN)),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> CodeIssueResponse:
    """Invalidate prior activation codes and issue a fresh XXXX-XXXX code."""
    raw_code, expires_at = AdminService(db=db, settings=settings).regenerate_activation_code(
        actor=current_user,
        target_user_id=user_id,
    )
    return CodeIssueResponse(
        user_id=user_id,
        purpose=CodePurpose.ACTIVATION,
        code=raw_code,
        expires_at=expires_at,
    )


@router.post(
    "/users/{user_id}/issue-reset-code",
    response_model=CodeIssueResponse,
    summary="Issue password reset code for an active administrator (Super Admin only)",
)
def issue_reset_code(
    user_id: uuid.UUID,
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN)),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> CodeIssueResponse:
    """Issue a one-time RESET code for an ACTIVE administrator account (FR-IAM-13)."""
    raw_code, expires_at = AdminService(db=db, settings=settings).issue_reset_code(
        actor=current_user,
        target_user_id=user_id,
    )
    return CodeIssueResponse(
        user_id=user_id,
        purpose=CodePurpose.RESET,
        code=raw_code,
        expires_at=expires_at,
    )


@router.post(
    "/users/{user_id}/status",
    response_model=UserPublic,
    summary="Suspend, deactivate, or reactivate an administrator (Super Admin only)",
)
def change_administrator_status(
    user_id: uuid.UUID,
    payload: AdminStatusUpdateRequest,
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN)),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> UserPublic:
    """Update administrator account status while blocking last active Super Admin lockout."""
    user = AdminService(db=db, settings=settings).change_admin_status(
        actor=current_user,
        target_user_id=user_id,
        action=payload.action,
        reason=payload.reason,
    )
    return UserPublic.model_validate(user)
