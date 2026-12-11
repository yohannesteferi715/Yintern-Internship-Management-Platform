"""Super Admin institution verification queue and review endpoints (FR-INS-05..10, OI-02)."""

import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.auth.dependencies import require_roles
from app.core.config import Settings, get_settings
from app.db.session import get_db
from app.models.enums import InstitutionStatus, InstitutionType, UserRole
from app.models.user import User
from app.schemas.institutions import (
    InstitutionReviewRequest,
    InstitutionVerificationItem,
    InstitutionVerificationListResponse,
)
from app.services.institution_service import InstitutionService

router = APIRouter(prefix="/admin/institutions", tags=["admin-institutions"])


@router.get(
    "",
    response_model=InstitutionVerificationListResponse,
    summary="List universities and organizations for verification review (Super Admin only)",
)
def list_verification_queue(
    institution_type: InstitutionType | None = Query(default=None),
    status_filter: InstitutionStatus | None = Query(default=None, alias="status"),
    search: str | None = Query(default=None, max_length=120),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    _current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN)),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> InstitutionVerificationListResponse:
    """Return paginated institution verification queue with duplicate warnings (FR-INS-09)."""
    items, total = InstitutionService(db=db, settings=settings).list_verification_queue(
        institution_type=institution_type,
        status_filter=status_filter,
        search=search,
        page=page,
        page_size=page_size,
    )
    return InstitutionVerificationListResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
    )


@router.post(
    "/{institution_type}/{institution_id}/review",
    response_model=InstitutionVerificationItem,
    summary="Approve or reject a pending institution registration (Super Admin only)",
)
def review_institution(
    institution_type: InstitutionType,
    institution_id: uuid.UUID,
    payload: InstitutionReviewRequest,
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN)),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> InstitutionVerificationItem:
    """Transition PENDING_VERIFICATION institution to VERIFIED or REJECTED."""
    return InstitutionService(db=db, settings=settings).review_institution(
        actor=current_user,
        institution_type=institution_type,
        institution_id=institution_id,
        payload=payload,
    )
