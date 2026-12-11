"""Super Admin administrator lifecycle and code issuance service (FR-ADM-02..06, FR-IAM-10/13)."""

from datetime import datetime, timezone
import logging
import uuid

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from starlette import status

from app.core.config import Settings
from app.core.exceptions import AppError
from app.models.enums import CodePurpose, UserRole, UserStatus
from app.models.user import User
from app.repositories.session_repository import SessionRepository
from app.repositories.user_repository import UserRepository, normalize_email
from app.schemas.admin import AdminCreateRequest, AdminStatusAction
from app.services.activation_code_service import ActivationCodeService

logger = logging.getLogger(__name__)

# Roles whose account lifecycle is directly managed by the Super Admin (FR-ADM-02, FR-ADM-03).
ADMINISTRATOR_ROLES: tuple[UserRole, ...] = (
    UserRole.SUPER_ADMIN,
    UserRole.PLATFORM_ADMIN,
    UserRole.UNIVERSITY_ADMIN,
    UserRole.ORGANIZATION_ADMIN,
)


class AdminService:
    """Manages platform/institution administrator accounts under Super Admin authority."""

    def __init__(self, db: Session, settings: Settings) -> None:
        self.db = db
        self.settings = settings
        self.user_repo = UserRepository(db)
        self.session_repo = SessionRepository(db)
        self.code_service = ActivationCodeService(db, settings)

    def register_admin(
        self,
        actor: User,
        payload: AdminCreateRequest,
    ) -> tuple[User, str, datetime]:
        """Register a new administrator in PENDING_ACTIVATION with a one-time code."""
        normalized_email = normalize_email(str(payload.email))
        if self.user_repo.get_by_email(normalized_email) is not None:
            raise AppError(
                code="EMAIL_ALREADY_EXISTS",
                message="An account with this email address already exists.",
                status_code=status.HTTP_409_CONFLICT,
            )

        now = datetime.now(timezone.utc)
        new_user = User(
            email=normalized_email,
            full_name=payload.full_name,
            password_hash=None,
            role=payload.role,
            status=UserStatus.PENDING_ACTIVATION,
            created_by=actor.id,
            status_changed_by=actor.id,
            status_changed_at=now,
            status_reason="Registered by Super Admin",
        )
        try:
            self.user_repo.create(new_user)
            raw_code, expires_at = self.code_service.issue_code(
                actor_id=actor.id,
                target_user=new_user,
                purpose=CodePurpose.ACTIVATION,
            )
            self.db.commit()
        except IntegrityError as exc:
            self.db.rollback()
            raise AppError(
                code="EMAIL_ALREADY_EXISTS",
                message="An account with this email address already exists.",
                status_code=status.HTTP_409_CONFLICT,
            ) from exc

        self.db.refresh(new_user)
        logger.info("Administrator registered target_user_id=%s by actor_id=%s", new_user.id, actor.id)
        return new_user, raw_code, expires_at

    def list_administrators(
        self,
        status_filter: UserStatus | None = None,
        search: str | None = None,
        page: int = 1,
        page_size: int = 20,
    ) -> tuple[list[User], int]:
        """Return paginated list of administrator accounts."""
        return self.user_repo.list_users_by_roles(
            roles=ADMINISTRATOR_ROLES,
            status_filter=status_filter,
            search=search,
            page=page,
            page_size=page_size,
        )

    def _get_managed_admin_for_update(self, target_user_id: uuid.UUID) -> User:
        target = self.user_repo.get_by_id(target_user_id, for_update=True)
        if target is None:
            raise AppError(
                code="USER_NOT_FOUND",
                message="Administrator account was not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        if target.role not in ADMINISTRATOR_ROLES:
            raise AppError(
                code="INVALID_TARGET_ROLE",
                message="Target account is not an administrator account.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        return target

    def regenerate_activation_code(
        self,
        actor: User,
        target_user_id: uuid.UUID,
    ) -> tuple[str, datetime]:
        """Issue a new activation code for a PENDING_ACTIVATION administrator (FR-IAM-10)."""
        target = self._get_managed_admin_for_update(target_user_id)
        if target.status != UserStatus.PENDING_ACTIVATION:
            raise AppError(
                code="ACCOUNT_ALREADY_ACTIVATED",
                message="Activation codes can only be regenerated for accounts in PENDING_ACTIVATION.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        raw_code, expires_at = self.code_service.issue_code(
            actor_id=actor.id,
            target_user=target,
            purpose=CodePurpose.ACTIVATION,
        )
        self.db.commit()
        logger.info("Regenerated activation code for user_id=%s by actor_id=%s", target.id, actor.id)
        return raw_code, expires_at

    def issue_reset_code(
        self,
        actor: User,
        target_user_id: uuid.UUID,
    ) -> tuple[str, datetime]:
        """Issue a one-time password reset code for an ACTIVE administrator (FR-IAM-13)."""
        target = self._get_managed_admin_for_update(target_user_id)
        if target.status != UserStatus.ACTIVE:
            raise AppError(
                code="ACCOUNT_NOT_ACTIVE",
                message="Reset codes can only be issued for ACTIVE accounts.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        raw_code, expires_at = self.code_service.issue_code(
            actor_id=actor.id,
            target_user=target,
            purpose=CodePurpose.RESET,
        )
        self.db.commit()
        logger.info("Issued password reset code for user_id=%s by actor_id=%s", target.id, actor.id)
        return raw_code, expires_at

    def change_admin_status(
        self,
        actor: User,
        target_user_id: uuid.UUID,
        action: AdminStatusAction,
        reason: str,
    ) -> User:
        """Suspend, deactivate, or reactivate an administrator while protecting last Super Admin."""
        target = self._get_managed_admin_for_update(target_user_id)
        now = datetime.now(timezone.utc)

        if action in {AdminStatusAction.SUSPEND, AdminStatusAction.DEACTIVATE}:
            next_status = (
                UserStatus.SUSPENDED
                if action == AdminStatusAction.SUSPEND
                else UserStatus.DEACTIVATED
            )
            if target.status == next_status:
                raise AppError(
                    code="INVALID_STATUS_TRANSITION",
                    message=f"Account is already {next_status.value}.",
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
            if target.status == UserStatus.DEACTIVATED and next_status == UserStatus.SUSPENDED:
                raise AppError(
                    code="INVALID_STATUS_TRANSITION",
                    message="A deactivated account must be reactivated before being suspended.",
                    status_code=status.HTTP_400_BAD_REQUEST,
                )

            if target.role == UserRole.SUPER_ADMIN and target.status == UserStatus.ACTIVE:
                active_super_admins = self.user_repo.count_active_super_admins(for_update=True)
                if active_super_admins <= 1:
                    raise AppError(
                        code="LAST_SUPER_ADMIN_PROTECTED",
                        message="Cannot deactivate or suspend the last active Super Admin.",
                        status_code=status.HTTP_400_BAD_REQUEST,
                    )

            target.status = next_status
            target.status_changed_by = actor.id
            target.status_changed_at = now
            target.status_reason = reason
            self.session_repo.revoke_all_for_user(target.id, now)

        elif action == AdminStatusAction.REACTIVATE:
            if target.status not in {UserStatus.DEACTIVATED, UserStatus.SUSPENDED}:
                raise AppError(
                    code="INVALID_STATUS_TRANSITION",
                    message="Only SUSPENDED or DEACTIVATED accounts can be reactivated.",
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
            target.status = (
                UserStatus.PENDING_ACTIVATION
                if target.password_hash is None
                else UserStatus.ACTIVE
            )
            target.status_changed_by = actor.id
            target.status_changed_at = now
            target.status_reason = reason
            target.failed_login_attempts = 0
            target.login_locked_until = None

        self.db.commit()
        self.db.refresh(target)
        logger.info(
            "Updated administrator status target_user_id=%s to=%s by actor_id=%s",
            target.id,
            target.status,
            actor.id,
        )
        return target
