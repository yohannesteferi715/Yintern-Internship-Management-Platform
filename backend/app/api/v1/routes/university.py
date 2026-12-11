"""University portal endpoints for own profile, resubmission, and departments (FR-UNI-01..02, FR-INS-06/07)."""

import uuid

from fastapi import APIRouter, Depends, File, Query, Response, UploadFile, status
from sqlalchemy.orm import Session

from app.auth.dependencies import require_roles, require_verified_university
from app.core.config import Settings, get_settings
from app.db.session import get_db
from app.models.enums import CodePurpose, UserRole, UserStatus
from app.models.university import University
from app.models.user import User
from app.schemas.admin import CodeIssueResponse
from app.schemas.enrollment import (
    BulkStudentUploadResponse,
    EnrolledStudentCreateRequest,
    EnrolledStudentCreateResponse,
    EnrolledStudentListResponse,
    EnrolledStudentPublic,
    EnrolledStudentUpdateRequest,
    MemberStatusChangeRequest,
    SupervisorCreateRequest,
    SupervisorCreateResponse,
    SupervisorExportFormat,
    SupervisorListResponse,
    SupervisorPublic,
    SupervisorStatusResponse,
    SupervisorUpdateRequest,
)
from app.schemas.institutions import UniversityPublic
from app.schemas.university import (
    DepartmentCreateRequest,
    DepartmentListResponse,
    DepartmentPublic,
    DepartmentUpdateRequest,
    UniversityProfileUpdateRequest,
)
from app.services.student_service import StudentService
from app.services.supervisor_service import SupervisorService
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


# =========================================================
# University Supervisors & Directory Export (FR-UNI-03..05, FR-UNI-11)
# =========================================================
@router.get(
    "/supervisors/me",
    response_model=SupervisorPublic,
    summary="View own university supervisor profile (Supervisor role)",
)
def get_own_supervisor_profile(
    current_user: User = Depends(require_roles(UserRole.UNIVERSITY_SUPERVISOR)),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> SupervisorPublic:
    """Return authenticated university supervisor's own profile (SRS Section 9)."""
    return SupervisorService(db=db, settings=settings).get_own_supervisor_profile(current_user)


@router.get(
    "/supervisors/export",
    summary="Export registered university supervisors to CSV or Excel (verified university only, FR-UNI-05)",
)
def export_supervisors(
    export_format: SupervisorExportFormat = Query(default=SupervisorExportFormat.CSV, alias="format"),
    department_id: uuid.UUID | None = Query(default=None),
    ctx: tuple[User, University] = Depends(require_verified_university),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> Response:
    """Export registered supervisors with ID, name, department, and email in CSV or Excel (.xlsx)."""
    current_user, university = ctx
    content, media_type, content_disposition = SupervisorService(
        db=db,
        settings=settings,
    ).export_supervisors(
        actor=current_user,
        university=university,
        export_format=export_format,
        department_id=department_id,
    )
    return Response(
        content=content,
        media_type=media_type,
        headers={"Content-Disposition": content_disposition},
    )


@router.get(
    "/supervisors",
    response_model=SupervisorListResponse,
    summary="List registered supervisors belonging to own university",
)
def list_supervisors(
    department_id: uuid.UUID | None = Query(default=None),
    status_filter: UserStatus | None = Query(default=None, alias="status"),
    search: str | None = Query(default=None, max_length=120),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(require_roles(UserRole.UNIVERSITY_ADMIN)),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> SupervisorListResponse:
    """List university supervisors strictly scoped to caller's university."""
    uni = UniversityService(db=db, settings=settings).get_own_university(current_user)
    items, total = SupervisorService(db=db, settings=settings).list_supervisors(
        university_id=uni.id,
        department_id=department_id,
        status_filter=status_filter,
        search=search,
        page=page,
        page_size=page_size,
    )
    return SupervisorListResponse(items=items, total=total, page=page, page_size=page_size)


@router.post(
    "/supervisors",
    response_model=SupervisorCreateResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register a university supervisor with activation code (verified university only, FR-UNI-03)",
)
def create_supervisor(
    payload: SupervisorCreateRequest,
    ctx: tuple[User, University] = Depends(require_verified_university),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> SupervisorCreateResponse:
    """Create a PENDING_ACTIVATION supervisor and return one-time activation code."""
    current_user, university = ctx
    sup, raw_code, expires_at = SupervisorService(db=db, settings=settings).create_supervisor(
        actor=current_user,
        university=university,
        payload=payload,
    )
    return SupervisorCreateResponse(
        supervisor=sup,
        activation_code=raw_code,
        expires_at=expires_at,
    )


@router.patch(
    "/supervisors/{supervisor_id}",
    response_model=SupervisorPublic,
    summary="Update a university supervisor record (verified university only)",
)
def update_supervisor(
    supervisor_id: uuid.UUID,
    payload: SupervisorUpdateRequest,
    ctx: tuple[User, University] = Depends(require_verified_university),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> SupervisorPublic:
    """Edit supervisor details within own verified university."""
    current_user, university = ctx
    return SupervisorService(db=db, settings=settings).update_supervisor(
        actor=current_user,
        university=university,
        supervisor_id=supervisor_id,
        payload=payload,
    )


@router.post(
    "/supervisors/{supervisor_id}/regenerate-activation-code",
    response_model=CodeIssueResponse,
    summary="Regenerate activation code for an unactivated supervisor",
)
def regenerate_supervisor_activation_code(
    supervisor_id: uuid.UUID,
    ctx: tuple[User, University] = Depends(require_verified_university),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> CodeIssueResponse:
    """Issue a fresh activation code for a PENDING_ACTIVATION supervisor."""
    current_user, university = ctx
    user_id, raw_code, expires_at = SupervisorService(
        db=db,
        settings=settings,
    ).regenerate_activation_code(
        actor=current_user,
        university=university,
        supervisor_id=supervisor_id,
    )
    return CodeIssueResponse(
        user_id=user_id,
        purpose=CodePurpose.ACTIVATION,
        code=raw_code,
        expires_at=expires_at,
    )


@router.post(
    "/supervisors/{supervisor_id}/issue-reset-code",
    response_model=CodeIssueResponse,
    summary="Issue password reset code for an active supervisor (FR-IAM-13)",
)
def issue_supervisor_reset_code(
    supervisor_id: uuid.UUID,
    ctx: tuple[User, University] = Depends(require_verified_university),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> CodeIssueResponse:
    """Issue a one-time reset code for an ACTIVE supervisor."""
    current_user, university = ctx
    user_id, raw_code, expires_at = SupervisorService(
        db=db,
        settings=settings,
    ).issue_reset_code(
        actor=current_user,
        university=university,
        supervisor_id=supervisor_id,
    )
    return CodeIssueResponse(
        user_id=user_id,
        purpose=CodePurpose.RESET,
        code=raw_code,
        expires_at=expires_at,
    )


@router.post(
    "/supervisors/{supervisor_id}/deactivate",
    response_model=SupervisorStatusResponse,
    summary="Deactivate a supervisor, revoke live sessions, and close linked students (FR-UNI-11)",
)
def deactivate_supervisor(
    supervisor_id: uuid.UUID,
    payload: MemberStatusChangeRequest,
    ctx: tuple[User, University] = Depends(require_verified_university),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> SupervisorStatusResponse:
    """Deactivate supervisor and end any open student links cleanly."""
    current_user, university = ctx
    sup, closed_count = SupervisorService(db=db, settings=settings).change_supervisor_status(
        actor=current_user,
        university=university,
        supervisor_id=supervisor_id,
        deactivate=True,
        reason=payload.reason,
    )
    return SupervisorStatusResponse(supervisor=sup, closed_link_count=closed_count)


@router.post(
    "/supervisors/{supervisor_id}/reactivate",
    response_model=SupervisorStatusResponse,
    summary="Reactivate a deactivated supervisor account",
)
def reactivate_supervisor(
    supervisor_id: uuid.UUID,
    payload: MemberStatusChangeRequest,
    ctx: tuple[User, University] = Depends(require_verified_university),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> SupervisorStatusResponse:
    """Restore a deactivated supervisor account."""
    current_user, university = ctx
    sup, closed_count = SupervisorService(db=db, settings=settings).change_supervisor_status(
        actor=current_user,
        university=university,
        supervisor_id=supervisor_id,
        deactivate=False,
        reason=payload.reason,
    )
    return SupervisorStatusResponse(supervisor=sup, closed_link_count=closed_count)


# =========================================================
# Eligible Student Enrollment (FR-UNI-07..10, FR-UNI-13)
# =========================================================
@router.get(
    "/students",
    response_model=EnrolledStudentListResponse,
    summary="List eligible students enrolled under own university",
)
def list_enrolled_students(
    department_id: uuid.UUID | None = Query(default=None),
    batch: str | None = Query(default=None, max_length=64),
    status_filter: UserStatus | None = Query(default=None, alias="status"),
    search: str | None = Query(default=None, max_length=120),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(require_roles(UserRole.UNIVERSITY_ADMIN)),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> EnrolledStudentListResponse:
    """List students belonging strictly to caller's university."""
    uni = UniversityService(db=db, settings=settings).get_own_university(current_user)
    items, total = StudentService(db=db, settings=settings).list_enrolled_students(
        university_id=uni.id,
        department_id=department_id,
        batch=batch,
        status_filter=status_filter,
        search=search,
        page=page,
        page_size=page_size,
    )
    return EnrolledStudentListResponse(items=items, total=total, page=page, page_size=page_size)


@router.post(
    "/students",
    response_model=EnrolledStudentCreateResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register an eligible student for internships (verified university only, FR-UNI-07..10)",
)
def register_enrolled_student(
    payload: EnrolledStudentCreateRequest,
    ctx: tuple[User, University] = Depends(require_verified_university),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> EnrolledStudentCreateResponse:
    """Create PENDING_ACTIVATION student account and return one-time activation code."""
    current_user, university = ctx
    student, raw_code, expires_at = StudentService(
        db=db,
        settings=settings,
    ).register_enrolled_student(
        actor=current_user,
        university=university,
        payload=payload,
    )
    return EnrolledStudentCreateResponse(
        student=student,
        activation_code=raw_code,
        expires_at=expires_at,
    )


@router.get(
    "/students/bulk-template",
    summary="Download sample CSV or Excel template for bulk student enrollment (verified university only)",
)
def download_bulk_student_template(
    export_format: SupervisorExportFormat = Query(default=SupervisorExportFormat.CSV, alias="format"),
    ctx: tuple[User, University] = Depends(require_verified_university),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> Response:
    """Return a formatted CSV or Excel template with own active department sample."""
    _, university = ctx
    content, media_type, content_disposition = StudentService(
        db=db,
        settings=settings,
    ).build_bulk_student_template(university=university, export_format=export_format)
    return Response(
        content=content,
        media_type=media_type,
        headers={"Content-Disposition": content_disposition},
    )


@router.post(
    "/students/bulk",
    response_model=BulkStudentUploadResponse,
    status_code=status.HTTP_200_OK,
    summary="Bulk register eligible students from CSV or Excel with row-by-row validation (FR-UNI-14)",
)
async def bulk_register_enrolled_students(
    file: UploadFile = File(...),
    ctx: tuple[User, University] = Depends(require_verified_university),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> BulkStudentUploadResponse:
    """Validate CSV or Excel student records and enroll valid rows with activation codes."""
    current_user, university = ctx
    content = await file.read(5 * 1024 * 1024 + 1)
    return StudentService(db=db, settings=settings).bulk_register_enrolled_students(
        actor=current_user,
        university=university,
        filename=file.filename or "students.csv",
        content=content,
    )


@router.patch(
    "/students/{student_id}",
    response_model=EnrolledStudentPublic,
    summary="Update an enrolled student record (verified university only)",
)
def update_enrolled_student(
    student_id: uuid.UUID,
    payload: EnrolledStudentUpdateRequest,
    ctx: tuple[User, University] = Depends(require_verified_university),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> EnrolledStudentPublic:
    """Edit student details scoped strictly to own verified university."""
    current_user, university = ctx
    return StudentService(db=db, settings=settings).update_enrolled_student(
        actor=current_user,
        university=university,
        student_id=student_id,
        payload=payload,
    )


@router.post(
    "/students/{student_id}/regenerate-activation-code",
    response_model=CodeIssueResponse,
    summary="Regenerate activation code for an unactivated student (FR-IAM-10)",
)
def regenerate_student_activation_code(
    student_id: uuid.UUID,
    ctx: tuple[User, University] = Depends(require_verified_university),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> CodeIssueResponse:
    """Issue fresh activation code for a PENDING_ACTIVATION student."""
    current_user, university = ctx
    user_id, raw_code, expires_at = StudentService(
        db=db,
        settings=settings,
    ).regenerate_student_activation_code(
        actor=current_user,
        university=university,
        student_id=student_id,
    )
    return CodeIssueResponse(
        user_id=user_id,
        purpose=CodePurpose.ACTIVATION,
        code=raw_code,
        expires_at=expires_at,
    )


@router.post(
    "/students/{student_id}/issue-reset-code",
    response_model=CodeIssueResponse,
    summary="Issue password reset code for an active student (FR-IAM-13)",
)
def issue_student_reset_code(
    student_id: uuid.UUID,
    ctx: tuple[User, University] = Depends(require_verified_university),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> CodeIssueResponse:
    """Issue a one-time reset code for an ACTIVE student."""
    current_user, university = ctx
    user_id, raw_code, expires_at = StudentService(
        db=db,
        settings=settings,
    ).issue_student_reset_code(
        actor=current_user,
        university=university,
        student_id=student_id,
    )
    return CodeIssueResponse(
        user_id=user_id,
        purpose=CodePurpose.RESET,
        code=raw_code,
        expires_at=expires_at,
    )


@router.post(
    "/students/{student_id}/deactivate",
    response_model=EnrolledStudentPublic,
    summary="Deactivate a student account without hard deletion and revoke live sessions",
)
def deactivate_enrolled_student(
    student_id: uuid.UUID,
    payload: MemberStatusChangeRequest,
    ctx: tuple[User, University] = Depends(require_verified_university),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> EnrolledStudentPublic:
    """Non-destructively deactivate an enrolled student account."""
    current_user, university = ctx
    return StudentService(db=db, settings=settings).change_student_status(
        actor=current_user,
        university=university,
        student_id=student_id,
        deactivate=True,
        reason=payload.reason,
    )


@router.post(
    "/students/{student_id}/reactivate",
    response_model=EnrolledStudentPublic,
    summary="Reactivate a deactivated student account",
)
def reactivate_enrolled_student(
    student_id: uuid.UUID,
    payload: MemberStatusChangeRequest,
    ctx: tuple[User, University] = Depends(require_verified_university),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> EnrolledStudentPublic:
    """Restore a deactivated student account."""
    current_user, university = ctx
    return StudentService(db=db, settings=settings).change_student_status(
        actor=current_user,
        university=university,
        student_id=student_id,
        deactivate=False,
        reason=payload.reason,
    )
