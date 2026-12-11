"""University portal endpoints for own profile, resubmission, and departments (FR-UNI-01..02, FR-INS-06/07)."""

import uuid

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.auth.dependencies import require_roles, require_verified_university
from app.core.config import Settings, get_settings
from app.db.session import get_db
from app.models.enums import UserRole
from app.models.university import University
from app.models.user import User
from app.schemas.institutions import UniversityPublic
from app.schemas.university import (
    DepartmentCreateRequest,
    DepartmentListResponse,
    DepartmentPublic,
    DepartmentUpdateRequest,
    UniversityProfileUpdateRequest,
)
from app.services.university_service import UniversityService

router = APIRouter(prefix="/university", tags=["university"])


@router.get(
    "/me",
    response_model=UniversityPublic,
    summary="View own university profile and verification status",
)
def get_own_university(
    current_user: User = Depends(require_roles(UserRole.UNIVERSITY_ADMIN)),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> UniversityPublic:
    """Return own university record including verification status and review notes."""
    uni = UniversityService(db=db, settings=settings).get_own_university(current_user)
    return UniversityPublic.model_validate(uni)


@router.patch(
    "/me",
    response_model=UniversityPublic,
    summary="Update own university profile details",
)
def update_own_university(
    payload: UniversityProfileUpdateRequest,
    current_user: User = Depends(require_roles(UserRole.UNIVERSITY_ADMIN)),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> UniversityPublic:
    """Update own university profile fields (allowed before and after verification)."""
    uni = UniversityService(db=db, settings=settings).update_own_university(current_user, payload)
    return UniversityPublic.model_validate(uni)


@router.post(
    "/me/resubmit",
    response_model=UniversityPublic,
    summary="Correct and resubmit a rejected university registration (FR-INS-06)",
)
def resubmit_own_university(
    payload: UniversityProfileUpdateRequest | None = None,
    current_user: User = Depends(require_roles(UserRole.UNIVERSITY_ADMIN)),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> UniversityPublic:
    """Resubmit a REJECTED university into PENDING_VERIFICATION."""
    uni = UniversityService(db=db, settings=settings).resubmit_own_university(current_user, payload)
    return UniversityPublic.model_validate(uni)


@router.get(
    "/departments",
    response_model=DepartmentListResponse,
    summary="List departments belonging to own university (FR-UNI-02)",
)
def list_departments(
    include_inactive: bool = Query(default=False),
    search: str | None = Query(default=None, max_length=120),
    current_user: User = Depends(require_roles(UserRole.UNIVERSITY_ADMIN)),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> DepartmentListResponse:
    """Return departments within the authenticated admin's university."""
    items = UniversityService(db=db, settings=settings).list_departments(
        actor=current_user,
        include_inactive=include_inactive,
        search=search,
    )
    return DepartmentListResponse(
        items=[DepartmentPublic.model_validate(item) for item in items],
        total=len(items),
    )


@router.post(
    "/departments",
    response_model=DepartmentPublic,
    status_code=status.HTTP_201_CREATED,
    summary="Create a university department (verified university only)",
)
def create_department(
    payload: DepartmentCreateRequest,
    ctx: tuple[User, University] = Depends(require_verified_university),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> DepartmentPublic:
    """Create a department inside a VERIFIED university."""
    current_user, university = ctx
    dept = UniversityService(db=db, settings=settings).create_department(
        actor=current_user,
        university=university,
        payload=payload,
    )
    return DepartmentPublic.model_validate(dept)


@router.patch(
    "/departments/{department_id}",
    response_model=DepartmentPublic,
    summary="Update a university department (verified university only)",
)
def update_department(
    department_id: uuid.UUID,
    payload: DepartmentUpdateRequest,
    ctx: tuple[User, University] = Depends(require_verified_university),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> DepartmentPublic:
    """Update a department scoped strictly to own verified university."""
    current_user, university = ctx
    dept = UniversityService(db=db, settings=settings).update_department(
        actor=current_user,
        university=university,
        department_id=department_id,
        payload=payload,
    )
    return DepartmentPublic.model_validate(dept)


@router.post(
    "/departments/{department_id}/deactivate",
    response_model=DepartmentPublic,
    summary="Deactivate a department without deleting records (verified university only)",
)
def deactivate_department(
    department_id: uuid.UUID,
    ctx: tuple[User, University] = Depends(require_verified_university),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> DepartmentPublic:
    """Mark a department inactive without hard deletion."""
    current_user, university = ctx
    dept = UniversityService(db=db, settings=settings).set_department_active(
        actor=current_user,
        university=university,
        department_id=department_id,
        is_active=False,
    )
    return DepartmentPublic.model_validate(dept)


@router.post(
    "/departments/{department_id}/reactivate",
    response_model=DepartmentPublic,
    summary="Reactivate a previously deactivated department (verified university only)",
)
def reactivate_department(
    department_id: uuid.UUID,
    ctx: tuple[User, University] = Depends(require_verified_university),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> DepartmentPublic:
    """Restore an inactive department to active status."""
    current_user, university = ctx
    dept = UniversityService(db=db, settings=settings).set_department_active(
        actor=current_user,
        university=university,
        department_id=department_id,
        is_active=True,
    )
    return DepartmentPublic.model_validate(dept)
