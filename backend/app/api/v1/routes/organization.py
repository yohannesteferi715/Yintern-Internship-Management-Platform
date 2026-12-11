"""Organization portal endpoints for own profile, resubmission, and workplace mentors (FR-ORG-01..02)."""

import uuid

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.auth.dependencies import require_roles, require_verified_organization
from app.core.config import Settings, get_settings
from app.db.session import get_db
from app.models.enums import CodePurpose, UserRole, UserStatus
from app.models.organization import Organization
from app.models.user import User
from app.schemas.admin import CodeIssueResponse
from app.schemas.institutions import OrganizationPublic
from app.schemas.organization import (
    MentorCreateRequest,
    MentorCreateResponse,
    MentorListResponse,
    MentorPublic,
    MentorStatusChangeRequest,
    MentorUpdateRequest,
    OrganizationProfileUpdateRequest,
)
from app.services.organization_service import OrganizationService

router = APIRouter(prefix="/organization", tags=["organization"])


@router.get(
    "/me",
    response_model=OrganizationPublic,
    summary="View own organization profile and verification status",
)
def get_own_organization(
    current_user: User = Depends(require_roles(UserRole.ORGANIZATION_ADMIN)),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> OrganizationPublic:
    """Return own organization record including verification status and review notes."""
    org = OrganizationService(db=db, settings=settings).get_own_organization(current_user)
    return OrganizationPublic.model_validate(org)


@router.patch(
    "/me",
    response_model=OrganizationPublic,
    summary="Update own organization profile details",
)
def update_own_organization(
    payload: OrganizationProfileUpdateRequest,
    current_user: User = Depends(require_roles(UserRole.ORGANIZATION_ADMIN)),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> OrganizationPublic:
    """Update own organization profile details (allowed before and after verification)."""
    org = OrganizationService(db=db, settings=settings).update_own_organization(current_user, payload)
    return OrganizationPublic.model_validate(org)


@router.post(
    "/me/resubmit",
    response_model=OrganizationPublic,
    summary="Correct and resubmit a rejected organization registration (FR-INS-06)",
)
def resubmit_own_organization(
    payload: OrganizationProfileUpdateRequest | None = None,
    current_user: User = Depends(require_roles(UserRole.ORGANIZATION_ADMIN)),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> OrganizationPublic:
    """Resubmit a REJECTED organization into PENDING_VERIFICATION."""
    org = OrganizationService(db=db, settings=settings).resubmit_own_organization(current_user, payload)
    return OrganizationPublic.model_validate(org)


@router.get(
    "/mentors/me",
    response_model=MentorPublic,
    summary="View own workplace mentor profile (Mentor role)",
)
def get_own_mentor_profile(
    current_user: User = Depends(require_roles(UserRole.WORKPLACE_MENTOR)),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> MentorPublic:
    """Return authenticated workplace mentor's own profile (SRS Section 9)."""
    return OrganizationService(db=db, settings=settings).get_own_mentor_profile(current_user)


@router.get(
    "/mentors",
    response_model=MentorListResponse,
    summary="List workplace mentors belonging to own organization (FR-ORG-02)",
)
def list_mentors(
    status_filter: UserStatus | None = Query(default=None, alias="status"),
    search: str | None = Query(default=None, max_length=120),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(require_roles(UserRole.ORGANIZATION_ADMIN)),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> MentorListResponse:
    """Return paginated mentors scoped to the caller's organization."""
    items, total = OrganizationService(db=db, settings=settings).list_mentors(
        actor=current_user,
        status_filter=status_filter,
        search=search,
        page=page,
        page_size=page_size,
    )
    return MentorListResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
    )


@router.post(
    "/mentors",
    response_model=MentorCreateResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a workplace mentor account with activation code (verified organization only)",
)
def create_mentor(
    payload: MentorCreateRequest,
    ctx: tuple[User, Organization] = Depends(require_verified_organization),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> MentorCreateResponse:
    """Register a workplace mentor with one-time activation code (FR-ORG-02, FR-IAM-10)."""
    current_user, organization = ctx
    mentor, raw_code, expires_at = OrganizationService(db=db, settings=settings).create_mentor(
        actor=current_user,
        organization=organization,
        payload=payload,
    )
    return MentorCreateResponse(
        mentor=mentor,
        activation_code=raw_code,
        expires_at=expires_at,
    )


@router.patch(
    "/mentors/{mentor_id}",
    response_model=MentorPublic,
    summary="Update a workplace mentor profile (verified organization only)",
)
def update_mentor(
    mentor_id: uuid.UUID,
    payload: MentorUpdateRequest,
    ctx: tuple[User, Organization] = Depends(require_verified_organization),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> MentorPublic:
    """Update a mentor belonging to own verified organization."""
    current_user, organization = ctx
    return OrganizationService(db=db, settings=settings).update_mentor(
        actor=current_user,
        organization=organization,
        mentor_id=mentor_id,
        payload=payload,
    )


@router.post(
    "/mentors/{mentor_id}/regenerate-activation-code",
    response_model=CodeIssueResponse,
    summary="Regenerate activation code for an unactivated mentor (verified organization only)",
)
def regenerate_mentor_activation_code(
    mentor_id: uuid.UUID,
    ctx: tuple[User, Organization] = Depends(require_verified_organization),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> CodeIssueResponse:
    """Invalidate previous activation code and issue a new XXXX-XXXX code."""
    current_user, organization = ctx
    user_id, raw_code, expires_at = OrganizationService(
        db=db,
        settings=settings,
    ).regenerate_mentor_activation_code(
        actor=current_user,
        organization=organization,
        mentor_id=mentor_id,
    )
    return CodeIssueResponse(
        user_id=user_id,
        purpose=CodePurpose.ACTIVATION,
        code=raw_code,
        expires_at=expires_at,
    )


@router.post(
    "/mentors/{mentor_id}/issue-reset-code",
    response_model=CodeIssueResponse,
    summary="Issue password reset code for an active mentor (FR-IAM-13)",
)
def issue_mentor_reset_code(
    mentor_id: uuid.UUID,
    ctx: tuple[User, Organization] = Depends(require_verified_organization),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> CodeIssueResponse:
    """Issue a one-time RESET code for an ACTIVE mentor in own organization."""
    current_user, organization = ctx
    user_id, raw_code, expires_at = OrganizationService(
        db=db,
        settings=settings,
    ).issue_mentor_reset_code(
        actor=current_user,
        organization=organization,
        mentor_id=mentor_id,
    )
    return CodeIssueResponse(
        user_id=user_id,
        purpose=CodePurpose.RESET,
        code=raw_code,
        expires_at=expires_at,
    )


@router.post(
    "/mentors/{mentor_id}/deactivate",
    response_model=MentorPublic,
    summary="Deactivate a mentor account and revoke live sessions (verified organization only)",
)
def deactivate_mentor(
    mentor_id: uuid.UUID,
    payload: MentorStatusChangeRequest,
    ctx: tuple[User, Organization] = Depends(require_verified_organization),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> MentorPublic:
    """Deactivate a workplace mentor without deleting history (FR-IAM-15)."""
    current_user, organization = ctx
    return OrganizationService(db=db, settings=settings).change_mentor_status(
        actor=current_user,
        organization=organization,
        mentor_id=mentor_id,
        deactivate=True,
        reason=payload.reason,
    )


@router.post(
    "/mentors/{mentor_id}/reactivate",
    response_model=MentorPublic,
    summary="Reactivate a deactivated mentor account (verified organization only)",
)
def reactivate_mentor(
    mentor_id: uuid.UUID,
    payload: MentorStatusChangeRequest,
    ctx: tuple[User, Organization] = Depends(require_verified_organization),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> MentorPublic:
    """Restore a deactivated workplace mentor account."""
    current_user, organization = ctx
    return OrganizationService(db=db, settings=settings).change_mentor_status(
        actor=current_user,
        organization=organization,
        mentor_id=mentor_id,
        deactivate=False,
        reason=payload.reason,
    )
