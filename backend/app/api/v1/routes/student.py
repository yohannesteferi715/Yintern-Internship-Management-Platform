"""Student portal self-service endpoints for profile and supervisor link management."""

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.auth.dependencies import require_roles
from app.core.config import Settings, get_settings
from app.db.session import get_db
from app.models.enums import UserRole
from app.models.user import User
from app.schemas.student import (
    EligibleSupervisorListResponse,
    StudentPortalProfile,
    StudentProfileUpdateRequest,
    SupervisorLinkCreateRequest,
)
from app.services.student_service import StudentService

router = APIRouter(prefix="/student", tags=["student"])


@router.get(
    "/me",
    response_model=StudentPortalProfile,
    summary="View own student profile, institutional enrollment, and supervisor links (FR-STU-01)",
)
def get_my_student_profile(
    current_user: User = Depends(require_roles(UserRole.STUDENT)),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> StudentPortalProfile:
    """Return the authenticated student's own profile and supervisor link history."""
    return StudentService(db=db, settings=settings).get_my_profile(current_user)


@router.patch(
    "/me",
    response_model=StudentPortalProfile,
    summary="Update own student profile (bio, skills, GitHub, LinkedIn, phone) (FR-STU-01)",
)
def update_my_student_profile(
    payload: StudentProfileUpdateRequest,
    current_user: User = Depends(require_roles(UserRole.STUDENT)),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> StudentPortalProfile:
    """Update editable fields on own student profile."""
    return StudentService(db=db, settings=settings).update_my_profile(current_user, payload)


@router.get(
    "/supervisors",
    response_model=EligibleSupervisorListResponse,
    summary="List active supervisors in student's own university (own department listed first, FR-SUP-02)",
)
def list_eligible_supervisors(
    search: str | None = Query(default=None, max_length=120),
    current_user: User = Depends(require_roles(UserRole.STUDENT)),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> EligibleSupervisorListResponse:
    """Return selectable active supervisors ordered with the student's department first."""
    items = StudentService(db=db, settings=settings).list_eligible_supervisors(
        actor=current_user,
        search=search,
    )
    return EligibleSupervisorListResponse(items=items, total=len(items))


@router.post(
    "/me/supervisor-link",
    response_model=StudentPortalProfile,
    summary="Record or switch student's university supervisor (FR-SUP-01, FR-SUP-03, FR-SUP-09)",
)
def record_supervisor_link(
    payload: SupervisorLinkCreateRequest,
    current_user: User = Depends(require_roles(UserRole.STUDENT)),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> StudentPortalProfile:
    """Close any previous open supervisor link and record a new link after privacy acknowledgement."""
    return StudentService(db=db, settings=settings).link_supervisor(current_user, payload)
