"""Public self-registration endpoints for Universities and Organizations (FR-INS-01..04, FR-IAM-11)."""

from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.rate_limit import extract_client_ip
from app.db.session import get_db
from app.schemas.auth import UserPublic
from app.schemas.institutions import (
    OrganizationPublic,
    OrganizationRegistrationRequest,
    OrganizationRegistrationResponse,
    UniversityPublic,
    UniversityRegistrationRequest,
    UniversityRegistrationResponse,
)
from app.services.institution_service import InstitutionService

router = APIRouter(prefix="/institutions", tags=["institutions"])


@router.post(
    "/universities/register",
    response_model=UniversityRegistrationResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Publicly register a University and its first administrator (FR-INS-02)",
)
def register_university(
    payload: UniversityRegistrationRequest,
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> UniversityRegistrationResponse:
    """Create a PENDING_VERIFICATION University and active UNIVERSITY_ADMIN user."""
    university, admin_user = InstitutionService(db=db, settings=settings).register_university(
        payload=payload,
        client_ip=extract_client_ip(request),
    )
    return UniversityRegistrationResponse(
        university=UniversityPublic.model_validate(university),
        admin_user=UserPublic.model_validate(admin_user),
    )


@router.post(
    "/organizations/register",
    response_model=OrganizationRegistrationResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Publicly register an Organization and its first administrator (FR-INS-03)",
)
def register_organization(
    payload: OrganizationRegistrationRequest,
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> OrganizationRegistrationResponse:
    """Create a PENDING_VERIFICATION Organization and active ORGANIZATION_ADMIN user."""
    organization, admin_user = InstitutionService(db=db, settings=settings).register_organization(
        payload=payload,
        client_ip=extract_client_ip(request),
    )
    return OrganizationRegistrationResponse(
        organization=OrganizationPublic.model_validate(organization),
        admin_user=UserPublic.model_validate(admin_user),
    )
