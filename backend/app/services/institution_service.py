"""Institution public registration and Super Admin verification service (FR-INS-01..10)."""

from datetime import datetime, timezone
import logging
import uuid

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from starlette import status

from app.core.config import Settings
from app.core.exceptions import AppError
from app.core.rate_limit import rate_limiter
from app.core.security import hash_password
from app.models.enums import (
    InstitutionStatus,
    InstitutionType,
    UserRole,
    UserStatus,
    VerificationDecision,
)
from app.models.organization import Organization
from app.models.university import University
from app.models.user import User
from app.repositories.institution_repository import InstitutionModel, InstitutionRepository
from app.repositories.user_repository import UserRepository, normalize_email
from app.schemas.institutions import (
    DuplicateInstitutionWarning,
    InstitutionReviewRequest,
    InstitutionVerificationItem,
    OrganizationRegistrationRequest,
    PrimaryAdminSummary,
    UniversityRegistrationRequest,
)
from app.schemas.university import UniversityProfileUpdateRequest

logger = logging.getLogger(__name__)


class InstitutionService:
    """Coordinates institution onboarding, updates, resubmission, and Super Admin verification."""

    def __init__(self, db: Session, settings: Settings) -> None:
        self.db = db
        self.settings = settings
        self.institution_repo = InstitutionRepository(db)
        self.user_repo = UserRepository(db)

    def _register_institution(
        self,
        institution_type: InstitutionType,
        payload: UniversityRegistrationRequest | OrganizationRegistrationRequest,
        client_ip: str,
    ) -> tuple[InstitutionModel, User]:
        rate_limiter.check_and_record(
            key=f"institution_register:{client_ip}",
            max_attempts=self.settings.registration_ip_rate_limit_max,
            window_seconds=self.settings.registration_ip_rate_limit_window_seconds,
        )

        admin_email = normalize_email(str(payload.admin_email))
        if self.user_repo.get_by_email(admin_email) is not None:
            raise AppError(
                code="EMAIL_ALREADY_EXISTS",
                message="An account with this administrator email address already exists.",
                status_code=status.HTTP_409_CONFLICT,
            )

        now = datetime.now(timezone.utc)
        common_kwargs = {
            "name": payload.name,
            "country": payload.country,
            "city": payload.city,
            "official_email": normalize_email(str(payload.official_email)),
            "phone": payload.phone,
            "website": payload.website,
            "registration_no": payload.registration_no,
            "description": payload.description,
            "status": InstitutionStatus.PENDING_VERIFICATION,
            "submitted_at": now,
        }

        if institution_type == InstitutionType.UNIVERSITY:
            institution: InstitutionModel = University(**common_kwargs)
            admin_role = UserRole.UNIVERSITY_ADMIN
        else:
            org_payload = payload  # type: ignore[assignment]
            institution = Organization(
                **common_kwargs,
                industry=getattr(org_payload, "industry", None),
            )
            admin_role = UserRole.ORGANIZATION_ADMIN

        try:
            self.institution_repo.create(institution)
            admin_user = User(
                email=admin_email,
                full_name=payload.admin_full_name,
                position=payload.admin_position,
                password_hash=hash_password(payload.admin_password),
                role=admin_role,
                status=UserStatus.ACTIVE,
                university_id=(
                    institution.id if institution_type == InstitutionType.UNIVERSITY else None
                ),
                organization_id=(
                    institution.id if institution_type == InstitutionType.ORGANIZATION else None
                ),
                status_changed_at=now,
                status_reason="Self-registered institution administrator (FR-IAM-11)",
            )
            self.user_repo.create(admin_user)
            self.db.commit()
        except IntegrityError as exc:
            self.db.rollback()
            raise AppError(
                code="EMAIL_ALREADY_EXISTS",
                message="An account with this administrator email address already exists.",
                status_code=status.HTTP_409_CONFLICT,
            ) from exc

        self.db.refresh(institution)
        self.db.refresh(admin_user)
        logger.info(
            "Public institution registered type=%s institution_id=%s admin_user_id=%s",
            institution_type.value,
            institution.id,
            admin_user.id,
        )
        return institution, admin_user

    def register_university(
        self,
        payload: UniversityRegistrationRequest,
        client_ip: str,
    ) -> tuple[University, User]:
        """Publicly register a University in PENDING_VERIFICATION and its active first admin."""
        inst, user = self._register_institution(InstitutionType.UNIVERSITY, payload, client_ip)
        assert isinstance(inst, University)
        return inst, user

    def register_organization(
        self,
        payload: OrganizationRegistrationRequest,
        client_ip: str,
    ) -> tuple[Organization, User]:
        """Publicly register an Organization in PENDING_VERIFICATION and its active first admin."""
        inst, user = self._register_institution(InstitutionType.ORGANIZATION, payload, client_ip)
        assert isinstance(inst, Organization)
        return inst, user

    def apply_profile_updates(
        self,
        institution: InstitutionModel,
        payload: UniversityProfileUpdateRequest,
    ) -> InstitutionModel:
        """Apply partial/full profile edits to a University or Organization."""
        for field_name in payload.model_fields_set:
            value = getattr(payload, field_name)
            if field_name == "official_email" and value is not None:
                value = normalize_email(str(value))
            if hasattr(institution, field_name):
                setattr(institution, field_name, value)
        self.db.commit()
        self.db.refresh(institution)
        return institution

    def resubmit_institution(
        self,
        institution: InstitutionModel,
        payload: UniversityProfileUpdateRequest | None = None,
    ) -> InstitutionModel:
        """Allow a REJECTED institution to edit and resubmit for Super Admin verification (FR-INS-06)."""
        if institution.status != InstitutionStatus.REJECTED:
            raise AppError(
                code="INVALID_STATUS_TRANSITION",
                message="Only rejected institutions can be resubmitted for verification.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        if payload is not None:
            for field_name in payload.model_fields_set:
                value = getattr(payload, field_name)
                if field_name == "official_email" and value is not None:
                    value = normalize_email(str(value))
                if hasattr(institution, field_name):
                    setattr(institution, field_name, value)

        institution.status = InstitutionStatus.PENDING_VERIFICATION
        institution.submitted_at = datetime.now(timezone.utc)
        institution.reviewed_by = None
        institution.reviewed_at = None
        institution.review_reason = None
        self.db.commit()
        self.db.refresh(institution)
        return institution

    def _build_duplicate_warnings(
        self,
        institution_type: InstitutionType,
        target: InstitutionModel,
    ) -> list[DuplicateInstitutionWarning]:
        matches = self.institution_repo.find_duplicates(
            institution_type=institution_type,
            exclude_id=target.id,
            name=target.name,
            registration_no=target.registration_no,
        )
        warnings: list[DuplicateInstitutionWarning] = []
        norm_name = target.name.strip().lower()
        norm_reg = target.registration_no.strip().lower()
        for other in matches:
            matched_on: list[str] = []
            if other.name.strip().lower() == norm_name:
                matched_on.append("name")
            if other.registration_no.strip().lower() == norm_reg:
                matched_on.append("registration_no")
            if matched_on:
                warnings.append(
                    DuplicateInstitutionWarning(
                        id=other.id,
                        name=other.name,
                        registration_no=other.registration_no,
                        status=other.status,
                        matched_on=matched_on,  # type: ignore[arg-type]
                    )
                )
        return warnings

    def _to_verification_item(
        self,
        institution_type: InstitutionType,
        inst: InstitutionModel,
        admin_map: dict[uuid.UUID, User],
    ) -> InstitutionVerificationItem:
        admin_user = admin_map.get(inst.id)
        primary_admin = (
            PrimaryAdminSummary(
                id=admin_user.id,
                full_name=admin_user.full_name,
                email=admin_user.email,
                position=admin_user.position,
                status=admin_user.status,
            )
            if admin_user is not None
            else None
        )
        return InstitutionVerificationItem(
            id=inst.id,
            institution_type=institution_type,
            name=inst.name,
            country=inst.country,
            city=inst.city,
            official_email=inst.official_email,
            phone=inst.phone,
            website=inst.website,
            registration_no=inst.registration_no,
            industry=getattr(inst, "industry", None),
            description=inst.description,
            status=inst.status,
            submitted_at=inst.submitted_at,
            reviewed_by=inst.reviewed_by,
            reviewed_at=inst.reviewed_at,
            review_reason=inst.review_reason,
            primary_admin=primary_admin,
            duplicate_warnings=self._build_duplicate_warnings(institution_type, inst),
        )

    def list_verification_queue(
        self,
        institution_type: InstitutionType | None = None,
        status_filter: InstitutionStatus | None = None,
        search: str | None = None,
        page: int = 1,
        page_size: int = 20,
    ) -> tuple[list[InstitutionVerificationItem], int]:
        """List universities and organizations with admin summary and duplicate warnings (FR-INS-05, FR-INS-09)."""
        pairs: list[tuple[InstitutionType, InstitutionModel]] = []
        types_to_query = (
            [institution_type]
            if institution_type is not None
            else [InstitutionType.UNIVERSITY, InstitutionType.ORGANIZATION]
        )
        for inst_type in types_to_query:
            rows = self.institution_repo.list_by_type(
                institution_type=inst_type,
                status_filter=status_filter,
                search=search,
            )
            pairs.extend((inst_type, row) for row in rows)

        pairs.sort(
            key=lambda item: (
                0 if item[1].status == InstitutionStatus.PENDING_VERIFICATION else 1,
                -item[1].submitted_at.timestamp(),
            )
        )
        total = len(pairs)
        start = (page - 1) * page_size
        sliced = pairs[start : start + page_size]

        uni_ids = [inst.id for t, inst in sliced if t == InstitutionType.UNIVERSITY]
        org_ids = [inst.id for t, inst in sliced if t == InstitutionType.ORGANIZATION]
        uni_admins = self.institution_repo.get_primary_admins_map(InstitutionType.UNIVERSITY, uni_ids)
        org_admins = self.institution_repo.get_primary_admins_map(InstitutionType.ORGANIZATION, org_ids)

        items: list[InstitutionVerificationItem] = []
        for t, inst in sliced:
            admin_map = uni_admins if t == InstitutionType.UNIVERSITY else org_admins
            items.append(self._to_verification_item(t, inst, admin_map))
        return items, total

    def review_institution(
        self,
        actor: User,
        institution_type: InstitutionType,
        institution_id: uuid.UUID,
        payload: InstitutionReviewRequest,
    ) -> InstitutionVerificationItem:
        """Approve or reject a PENDING_VERIFICATION institution (FR-INS-05, FR-INS-10, AC-02, AC-03)."""
        inst = self.institution_repo.get_by_id(
            institution_type=institution_type,
            institution_id=institution_id,
            for_update=True,
        )
        if inst is None:
            raise AppError(
                code="INSTITUTION_NOT_FOUND",
                message="Institution record was not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        if inst.status != InstitutionStatus.PENDING_VERIFICATION:
            raise AppError(
                code="INVALID_STATUS_TRANSITION",
                message="Only institutions awaiting verification can be approved or rejected.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        now = datetime.now(timezone.utc)
        inst.status = (
            InstitutionStatus.VERIFIED
            if payload.decision == VerificationDecision.APPROVE
            else InstitutionStatus.REJECTED
        )
        inst.reviewed_by = actor.id
        inst.reviewed_at = now
        inst.review_reason = payload.reason
        self.db.commit()
        self.db.refresh(inst)

        # Stage 12 hook: dispatch FR-INS-11 in-app verification notification after commit.
        logger.info(
            "Institution reviewed type=%s id=%s status=%s by actor_id=%s",
            institution_type.value,
            inst.id,
            inst.status.value,
            actor.id,
        )
        admin_map = self.institution_repo.get_primary_admins_map(institution_type, [inst.id])
        return self._to_verification_item(institution_type, inst, admin_map)
