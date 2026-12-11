"""FastAPI authentication and RBAC dependencies (FR-IAM-03, FR-IAM-04, FR-IAM-15)."""

from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime, timezone

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session
from starlette import status

from app.core.config import Settings, get_settings
from app.core.exceptions import AppError
from app.core.security import hash_session_token
from app.db.session import get_db
from app.models.enums import UserRole, UserStatus
from app.models.user import User
from app.models.user_session import UserSession
from app.repositories.session_repository import SessionRepository
from app.repositories.user_repository import UserRepository

_bearer_scheme = HTTPBearer(auto_error=False)


@dataclass(frozen=True)
class AuthenticatedPrincipal:
    """Resolved authenticated user and active session."""

    user: User
    session: UserSession


def get_current_principal(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> AuthenticatedPrincipal:
    """Authenticate Bearer session token and verify user account is ACTIVE (FR-IAM-15)."""
    if credentials is None or credentials.scheme.lower() != "bearer" or not credentials.credentials:
        raise AppError(
            code="UNAUTHENTICATED",
            message="Authentication credentials were not provided.",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )

    token_hash = hash_session_token(credentials.credentials, settings.session_token_hmac_secret)
    session_repo = SessionRepository(db)
    session_record = session_repo.get_by_token_hash(token_hash)
    if session_record is None:
        raise AppError(
            code="INVALID_SESSION",
            message="Session is invalid or has expired.",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )

    user = UserRepository(db).get_by_id(session_record.user_id)
    if user is None:
        raise AppError(
            code="INVALID_SESSION",
            message="Session is invalid or has expired.",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )

    # Reject deactivated or suspended accounts immediately, even with an existing token (FR-IAM-15, AC-17)
    if user.status != UserStatus.ACTIVE:
        raise AppError(
            code="ACCOUNT_INACTIVE",
            message="Account is not active.",
            status_code=status.HTTP_403_FORBIDDEN,
        )

    now = datetime.now(timezone.utc)
    if session_record.revoked_at is not None or session_record.expires_at <= now:
        raise AppError(
            code="SESSION_EXPIRED",
            message="Session is invalid or has expired.",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )

    return AuthenticatedPrincipal(user=user, session=session_record)


def get_current_user(
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
) -> User:
    """Return the authenticated active User."""
    return principal.user


def require_roles(*allowed_roles: UserRole) -> Callable[[User], User]:
    """Build a dependency enforcing backend RBAC role membership (FR-IAM-03, FR-IAM-04)."""
    allowed = frozenset(allowed_roles)

    def _dependency(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in allowed:
            raise AppError(
                code="FORBIDDEN",
                message="You do not have permission to perform this action.",
                status_code=status.HTTP_403_FORBIDDEN,
            )
        return current_user

    return _dependency
