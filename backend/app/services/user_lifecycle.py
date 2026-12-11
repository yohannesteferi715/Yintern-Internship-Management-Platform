"""Shared lifecycle helpers for invited member accounts (Mentors, Supervisors, Students)."""

from datetime import datetime, timezone
import uuid

from sqlalchemy.orm import Session
from starlette import status

from app.core.config import Settings
from app.core.exceptions import AppError
from app.models.enums import CodePurpose, UserRole, UserStatus
from app.models.user import User
from app.repositories.session_repository import SessionRepository
from app.repositories.user_repository import UserRepository, normalize_email
from app.services.activation_code_service import ActivationCodeService


def create_pending_user(
    *,
    db: Session,
    settings: Settings,
    actor_id: uuid.UUID,
    email: str,
    full_name: str,
    role: UserRole,
    status_reason: str,
    university_id: uuid.UUID | None = None,
    organization_id: uuid.UUID | None = None,
    position: str | None = None,
) -> tuple[User, str, datetime]:
    """Create a PENDING_ACTIVATION user enforcing global email uniqueness plus one-time code."""
    user_repo = UserRepository(db)
    normalized_email = normalize_email(email)
    if user_repo.get_by_email(normalized_email) is not None:
        raise AppError(
            code="EMAIL_ALREADY_EXISTS",
            message="An account with this email address already exists.",
            status_code=status.HTTP_409_CONFLICT,
        )

    now = datetime.now(timezone.utc)
    user = User(
        email=normalized_email,
        full_name=full_name,
        position=position,
        password_hash=None,
        role=role,
        status=UserStatus.PENDING_ACTIVATION,
        university_id=university_id,
        organization_id=organization_id,
        created_by=actor_id,
        status_changed_by=actor_id,
        status_changed_at=now,
        status_reason=status_reason,
    )
    user_repo.create(user)
    raw_code, expires_at = ActivationCodeService(db, settings).issue_code(
        actor_id=actor_id,
        target_user=user,
        purpose=CodePurpose.ACTIVATION,
    )
    return user, raw_code, expires_at


def regenerate_pending_activation_code(
    *,
    db: Session,
    settings: Settings,
    actor_id: uuid.UUID,
    user: User,
) -> tuple[uuid.UUID, str, datetime]:
    """Issue a new activation code if and only if account is still PENDING_ACTIVATION."""
    if user.status != UserStatus.PENDING_ACTIVATION:
        raise AppError(
            code="ACCOUNT_ALREADY_ACTIVE",
            message="Activation codes can only be regenerated for accounts awaiting activation.",
            status_code=status.HTTP_400_BAD_REQUEST,
        )
    raw_code, expires_at = ActivationCodeService(db, settings).issue_code(
        actor_id=actor_id,
        target_user=user,
        purpose=CodePurpose.ACTIVATION,
    )
    return user.id, raw_code, expires_at


def issue_active_reset_code(
    *,
    db: Session,
    settings: Settings,
    actor_id: uuid.UUID,
    user: User,
) -> tuple[uuid.UUID, str, datetime]:
    """Issue a password reset code for an ACTIVE account (FR-IAM-13)."""
    if user.status != UserStatus.ACTIVE:
        raise AppError(
            code="ACCOUNT_NOT_ACTIVE",
            message="Reset codes can only be issued for active user accounts.",
            status_code=status.HTTP_400_BAD_REQUEST,
        )
    raw_code, expires_at = ActivationCodeService(db, settings).issue_code(
        actor_id=actor_id,
        target_user=user,
        purpose=CodePurpose.RESET,
    )
    return user.id, raw_code, expires_at


def set_invited_user_deactivated(
    *,
    db: Session,
    actor_id: uuid.UUID,
    user: User,
    deactivate: bool,
    reason: str,
    label: str,
) -> User:
    """Deactivate or reactivate a user without deleting records and revoke sessions on deactivate."""
    now = datetime.now(timezone.utc)
    if deactivate:
        if user.status == UserStatus.DEACTIVATED:
            raise AppError(
                code="INVALID_STATUS_TRANSITION",
                message=f"{label} account is already deactivated.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        user.status = UserStatus.DEACTIVATED
        SessionRepository(db).revoke_all_for_user(user.id, now)
    else:
        if user.status != UserStatus.DEACTIVATED:
            raise AppError(
                code="INVALID_STATUS_TRANSITION",
                message=f"Only deactivated {label.lower()} accounts can be reactivated.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        user.status = UserStatus.ACTIVE if user.password_hash else UserStatus.PENDING_ACTIVATION

    user.status_changed_by = actor_id
    user.status_changed_at = now
    user.status_reason = reason
    return user
