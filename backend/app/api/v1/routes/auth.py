"""Authentication, activation, and password reset endpoints."""

from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.orm import Session

from app.auth.dependencies import AuthenticatedPrincipal, get_current_principal, get_current_user
from app.core.config import Settings, get_settings
from app.core.rate_limit import extract_client_ip
from app.db.session import get_db
from app.models.user import User
from app.schemas.auth import (
    ActivateAccountRequest,
    LoginRequest,
    LoginResponse,
    MessageResponse,
    ResetPasswordWithCodeRequest,
    UserPublic,
)
from app.services.auth_service import AuthService

router = APIRouter(prefix="/auth", tags=["auth"])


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
    service = AuthService(db=db, settings=settings)
    token, expires_at, user = service.login(
        email=str(payload.email),
        password=payload.password,
        client_ip=extract_client_ip(request),
        user_agent=request.headers.get("User-Agent"),
    )
    return LoginResponse(
        access_token=token,
        expires_at=expires_at,
        user=UserPublic.model_validate(user),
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
