"""Authentication, activation, password reset, and session service (FR-IAM-01..15)."""

from datetime import datetime, timedelta, timezone
import logging

from sqlalchemy.orm import Session
from starlette import status

from app.core.config import Settings
from app.core.exceptions import AppError
from app.core.rate_limit import rate_limiter
from app.core.security import (
    generate_session_token,
    hash_password,
    hash_session_token,
    verify_password,
)
from app.models.enums import CodePurpose, UserRole, UserStatus
from app.models.user import User
from app.models.user_session import UserSession
from app.repositories.session_repository import SessionRepository
from app.repositories.user_repository import UserRepository
from app.services.activation_code_service import ActivationCodeService

logger = logging.getLogger(__name__)

# Pre-computed Argon2id digest used to equalize timing when login email does not exist.
_DUMMY_PASSWORD_HASH = hash_password("timing-equalizer-placeholder-password")

ADMIN_PORTAL_ROLES: set[UserRole] = {UserRole.SUPER_ADMIN, UserRole.PLATFORM_ADMIN}
MEMBER_PORTAL_ROLES: set[UserRole] = {
    UserRole.UNIVERSITY_ADMIN,
    UserRole.UNIVERSITY_SUPERVISOR,
    UserRole.ORGANIZATION_ADMIN,
    UserRole.WORKPLACE_MENTOR,
    UserRole.STUDENT,
}


class AuthService:
    """Handles login, logout, account activation, and password reset with codes."""

    def __init__(self, db: Session, settings: Settings) -> None:
        self.db = db
        self.settings = settings
        self.user_repo = UserRepository(db)
        self.session_repo = SessionRepository(db)
        self.code_service = ActivationCodeService(db, settings)

    def login(
        self,
        email: str,
        password: str,
        client_ip: str,
        user_agent: str | None = None,
        *,
        allowed_roles: set[UserRole] | None = None,
        wrong_portal_code: str = "WRONG_LOGIN_PORTAL",
        wrong_portal_message: str = "Please sign in using the appropriate portal.",
    ) -> tuple[str, datetime, User]:
        """Authenticate credentials, enforce rate limiting/lockout/portal scope, and issue session."""
        rate_limiter.check_and_record(
            key=f"login:{client_ip}",
            max_attempts=self.settings.login_ip_rate_limit_max,
            window_seconds=self.settings.login_ip_rate_limit_window_seconds,
        )

        now = datetime.now(timezone.utc)
        user = self.user_repo.get_by_email(email, for_update=True)

        if user is not None and user.login_locked_until is not None and user.login_locked_until > now:
            raise AppError(
                code="LOGIN_TEMPORARILY_LOCKED",
                message="Too many failed login attempts. Please try again later.",
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            )

        if user is None or user.password_hash is None:
            verify_password(password, _DUMMY_PASSWORD_HASH)
            raise AppError(
                code="INVALID_CREDENTIALS",
                message="Invalid email or password.",
                status_code=status.HTTP_401_UNAUTHORIZED,
            )

        if not verify_password(password, user.password_hash):
            user.failed_login_attempts += 1
            if user.failed_login_attempts >= self.settings.login_max_failed_attempts:
                user.login_locked_until = now + timedelta(minutes=self.settings.login_lockout_minutes)
            self.db.commit()
            logger.warning("Failed login attempt for user_id=%s", user.id)
            raise AppError(
                code="INVALID_CREDENTIALS",
                message="Invalid email or password.",
                status_code=status.HTTP_401_UNAUTHORIZED,
            )

        if user.status != UserStatus.ACTIVE:
            raise AppError(
                code="ACCOUNT_INACTIVE",
                message="Your account is not active. Please contact an administrator.",
                status_code=status.HTTP_403_FORBIDDEN,
            )

        if allowed_roles is not None and user.role not in allowed_roles:
            raise AppError(
                code=wrong_portal_code,
                message=wrong_portal_message,
                status_code=status.HTTP_403_FORBIDDEN,
            )

        user.failed_login_attempts = 0
        user.login_locked_until = None
        user.last_login_at = now

        raw_token = generate_session_token()
        token_hash = hash_session_token(raw_token, self.settings.session_token_hmac_secret)
        expires_at = now + timedelta(hours=self.settings.session_ttl_hours)

        session_record = UserSession(
            user_id=user.id,
            token_hash=token_hash,
            expires_at=expires_at,
            ip_address=client_ip[:64] if client_ip else None,
            user_agent=user_agent[:512] if user_agent else None,
        )
        self.session_repo.create(session_record)
        self.db.commit()
        self.db.refresh(user)
        logger.info("User logged in user_id=%s role=%s", user.id, user.role)
        return raw_token, expires_at, user

    def logout(self, session_record: UserSession) -> None:
        """Revoke the caller's active session immediately."""
        self.session_repo.revoke_session(session_record, datetime.now(timezone.utc))
        self.db.commit()

    def activate_account(
        self,
        email: str,
        code: str,
        new_password: str,
        client_ip: str,
    ) -> User:
        """Activate a PENDING_ACTIVATION account with a single-use code (FR-IAM-08..09)."""
        rate_limiter.check_and_record(
            key=f"activate:{client_ip}",
            max_attempts=self.settings.activation_ip_rate_limit_max,
            window_seconds=self.settings.activation_ip_rate_limit_window_seconds,
        )

        user = self.user_repo.get_by_email(email, for_update=True)
        self.code_service.consume_code(
            user=user,
            purpose=CodePurpose.ACTIVATION,
            raw_code=code,
            allowed_statuses={UserStatus.PENDING_ACTIVATION},
        )
        assert user is not None

        now = datetime.now(timezone.utc)
        user.password_hash = hash_password(new_password)
        user.status = UserStatus.ACTIVE
        user.status_changed_by = user.id
        user.status_changed_at = now
        user.status_reason = "Activated with one-time activation code"
        user.failed_login_attempts = 0
        user.login_locked_until = None
        self.db.commit()
        self.db.refresh(user)
        logger.info("Account activated user_id=%s", user.id)
        return user

    def reset_password_with_code(
        self,
        email: str,
        code: str,
        new_password: str,
        client_ip: str,
    ) -> User:
        """Set a new password using an admin-issued RESET code and revoke existing sessions (FR-IAM-13)."""
        rate_limiter.check_and_record(
            key=f"reset:{client_ip}",
            max_attempts=self.settings.activation_ip_rate_limit_max,
            window_seconds=self.settings.activation_ip_rate_limit_window_seconds,
        )

        user = self.user_repo.get_by_email(email, for_update=True)
        self.code_service.consume_code(
            user=user,
            purpose=CodePurpose.RESET,
            raw_code=code,
            allowed_statuses={UserStatus.ACTIVE},
        )
        assert user is not None

        now = datetime.now(timezone.utc)
        user.password_hash = hash_password(new_password)
        user.failed_login_attempts = 0
        user.login_locked_until = None
        self.session_repo.revoke_all_for_user(user.id, now)
        self.db.commit()
        self.db.refresh(user)
        logger.info("Password reset completed via code user_id=%s", user.id)
        return user
