"""Authentication, activation, and password reset endpoints."""

from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.orm import Session

from app.auth.dependencies import AuthenticatedPrincipal, get_current_principal, get_current_user
from app.core.config import Settings, get_settings
from app.core.rate_limit import extract_client_ip
from app.db.session import get_db
from app.models.enums import UserRole
from app.models.user import User
from app.schemas.auth import (
    ActivateAccountRequest,
    LoginRequest,
    LoginResponse,
    MessageResponse,
    ResetPasswordWithCodeRequest,
    UserPublic,
)
from app.services.auth_service import (
    ADMIN_PORTAL_ROLES,
    MEMBER_PORTAL_ROLES,
    AuthService,
)

router = APIRouter(prefix="/auth", tags=["auth"])


def _perform_login(
    payload: LoginRequest,
    request: Request,
    db: Session,
    settings: Settings,
    *,
    allowed_roles: set[UserRole] | None = None,
    wrong_portal_code: str = "WRONG_LOGIN_PORTAL",
    wrong_portal_message: str = "Please sign in using the appropriate portal.",
) -> LoginResponse:
    token, expires_at, user = AuthService(db=db, settings=settings).login(
        email=str(payload.email),
        password=payload.password,
        client_ip=extract_client_ip(request),
        user_agent=request.headers.get("User-Agent"),
        allowed_roles=allowed_roles,
        wrong_portal_code=wrong_portal_code,
        wrong_portal_message=wrong_portal_message,
    )
    return LoginResponse(
        access_token=token,
        expires_at=expires_at,
        user=UserPublic.model_validate(user),
    )


@router.post(
    "/login",
    response_model=LoginResponse,
    summary="Authenticate user with email and password",
)
def login(
    payload: LoginRequest,
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> LoginResponse:
    """Authenticate user credentials and return a revocable bearer session token."""
    return _perform_login(payload, request, db, settings)


@router.post(
    "/member/login",
    response_model=LoginResponse,
    summary="Authenticate non-admin portal members (students, university, and organization staff)",
)
def member_login(
    payload: LoginRequest,
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> LoginResponse:
    """Sign in via the public member portal, directing administrators to their dedicated login."""
    return _perform_login(
        payload,
        request,
        db,
        settings,
        allowed_roles=MEMBER_PORTAL_ROLES,
        wrong_portal_code="USE_ADMIN_LOGIN",
        wrong_portal_message="Administrator accounts must sign in using the dedicated administrator login URL.",
    )


@router.post(
    "/admin/login",
    response_model=LoginResponse,
    summary="Authenticate platform administrators via the separate admin login endpoint",
)
def admin_login(
    payload: LoginRequest,
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> LoginResponse:
    """Sign in strictly as SUPER_ADMIN or PLATFORM_ADMIN for the separate Admin Portal."""
    return _perform_login(
        payload,
        request,
        db,
        settings,
        allowed_roles=ADMIN_PORTAL_ROLES,
        wrong_portal_code="ADMIN_LOGIN_ONLY",
        wrong_portal_message="This sign-in page is reserved for platform administrators.",
    )


@router.post(
    "/logout",
    response_model=MessageResponse,
    summary="Revoke current session",
)
def logout(
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> MessageResponse:
    """Invalidate the caller's active session immediately."""
    AuthService(db=db, settings=settings).logout(principal.session)
    return MessageResponse(message="Logged out successfully.")


@router.get(
    "/me",
    response_model=UserPublic,
    summary="Get authenticated caller profile",
)
def get_me(current_user: User = Depends(get_current_user)) -> UserPublic:
    """Return the authenticated active user's profile and role."""
    return UserPublic.model_validate(current_user)


@router.post(
    "/activate",
    response_model=UserPublic,
    status_code=status.HTTP_200_OK,
    summary="Activate a PENDING_ACTIVATION account with a one-time code",
)
def activate_account(
    payload: ActivateAccountRequest,
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> UserPublic:
    """Activate an admin-registered account using email, code, and self-chosen password."""
    user = AuthService(db=db, settings=settings).activate_account(
        email=str(payload.email),
        code=payload.code,
        new_password=payload.new_password,
        client_ip=extract_client_ip(request),
    )
    return UserPublic.model_validate(user)


@router.post(
    "/reset-password",
    response_model=MessageResponse,
    status_code=status.HTTP_200_OK,
    summary="Reset password with an admin-issued reset code",
)
def reset_password_with_code(
    payload: ResetPasswordWithCodeRequest,
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> MessageResponse:
    """Force a new password using an admin-issued RESET code and revoke existing sessions."""
    AuthService(db=db, settings=settings).reset_password_with_code(
        email=str(payload.email),
        code=payload.code,
        new_password=payload.new_password,
        client_ip=extract_client_ip(request),
    )
    return MessageResponse(message="Password has been updated. Please sign in with your new password.")
