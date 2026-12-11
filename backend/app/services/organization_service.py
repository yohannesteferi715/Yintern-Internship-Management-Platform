"""Organization administration and workplace mentor service (FR-ORG-01, FR-ORG-02, FR-IAM-13/15)."""

from datetime import datetime, timezone
import logging
import uuid

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from starlette import status

from app.auth.policies import require_same_tenant
from app.core.config import Settings
from app.core.exceptions import AppError
from app.models.enums import CodePurpose, UserRole, UserStatus
from app.models.organization import Organization
from app.models.organization_mentor import OrganizationMentor
from app.models.user import User
from app.repositories.mentor_repository import MentorRepository
from app.repositories.session_repository import SessionRepository
from app.repositories.user_repository import UserRepository, normalize_email
from app.schemas.organization import (
    MentorCreateRequest,
    MentorPublic,
    MentorUpdateRequest,
    OrganizationProfileUpdateRequest,
)
from app.services.activation_code_service import ActivationCodeService
from app.services.institution_service import InstitutionService

logger = logging.getLogger(__name__)


def _to_mentor_public(mentor: OrganizationMentor, user: User) -> MentorPublic:
    return MentorPublic(
        id=mentor.id,
        user_id=mentor.user_id,
        organization_id=mentor.organization_id,
        full_name=mentor.full_name,
        email=user.email,
        job_title=mentor.job_title,
        phone=mentor.phone,
        user_status=user.status,
        status_reason=user.status_reason,
        last_login_at=user.last_login_at,
        created_at=mentor.created_at,
        updated_at=mentor.updated_at,
    )


class OrganizationService:
    """Scoped business logic for Organization Admin profiles and workplace mentors."""

    def __init__(self, db: Session, settings: Settings) -> None:
        self.db = db
        self.settings = settings
        self.mentor_repo = MentorRepository(db)
        self.user_repo = UserRepository(db)
        self.session_repo = SessionRepository(db)
        self.code_service = ActivationCodeService(db, settings)
        self.inst_service = InstitutionService(db, settings)

    def get_own_organization(self, actor: User, for_update: bool = False) -> Organization:
        """Load the organization belonging to the authenticated ORGANIZATION_ADMIN."""
        if actor.organization_id is None:
            raise AppError(
                code="FORBIDDEN",
                message="User is not linked to an organization account.",
                status_code=status.HTTP_403_FORBIDDEN,
            )
        org = self.db.get(Organization, actor.organization_id, with_for_update=for_update)
        if org is None:
            raise AppError(
                code="ORGANIZATION_NOT_FOUND",
                message="Associated organization record was not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        return org

    def update_own_organization(
        self,
        actor: User,
        payload: OrganizationProfileUpdateRequest,
    ) -> Organization:
        """Update own organization profile/registration details (allowed in all statuses)."""
        org = self.get_own_organization(actor, for_update=True)
        updated = self.inst_service.apply_profile_updates(org, payload)
        assert isinstance(updated, Organization)
        return updated

    def resubmit_own_organization(
        self,
        actor: User,
        payload: OrganizationProfileUpdateRequest | None = None,
    ) -> Organization:
        """Correct and resubmit a REJECTED organization for verification (FR-INS-06)."""
        org = self.get_own_organization(actor, for_update=True)
        updated = self.inst_service.resubmit_institution(org, payload)
        assert isinstance(updated, Organization)
        return updated

    def get_own_mentor_profile(self, actor: User) -> MentorPublic:
        """Return the authenticated WORKPLACE_MENTOR's own profile (SRS Section 9 R own)."""
        row = self.mentor_repo.get_by_user_id(actor.id)
        if row is None:
            raise AppError(
                code="MENTOR_NOT_FOUND",
                message="Workplace mentor profile was not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        return _to_mentor_public(row[0], row[1])

    def list_mentors(
        self,
        actor: User,
        status_filter: UserStatus | None = None,
        search: str | None = None,
        page: int = 1,
        page_size: int = 20,
    ) -> tuple[list[MentorPublic], int]:
        """List mentors strictly belonging to the caller's organization."""
        org = self.get_own_organization(actor)
        rows, total = self.mentor_repo.list_for_organization(
            organization_id=org.id,
            status_filter=status_filter,
            search=search,
            page=page,
            page_size=page_size,
        )
        return [_to_mentor_public(mentor, user) for mentor, user in rows], total

    def create_mentor(
        self,
        actor: User,
        organization: Organization,
        payload: MentorCreateRequest,
    ) -> tuple[MentorPublic, str, datetime]:
        """Create a workplace mentor user in PENDING_ACTIVATION with an activation code (FR-ORG-02)."""
        normalized_email = normalize_email(str(payload.email))
        if self.user_repo.get_by_email(normalized_email) is not None:
            raise AppError(
                code="EMAIL_ALREADY_EXISTS",
                message="An account with this email address already exists.",
                status_code=status.HTTP_409_CONFLICT,
            )

        now = datetime.now(timezone.utc)
        user = User(
            email=normalized_email,
            full_name=payload.full_name,
            position=payload.job_title,
            password_hash=None,
            role=UserRole.WORKPLACE_MENTOR,
            status=UserStatus.PENDING_ACTIVATION,
            organization_id=organization.id,
            created_by=actor.id,
            status_changed_by=actor.id,
            status_changed_at=now,
            status_reason="Registered by Organization Admin",
        )
        try:
            self.user_repo.create(user)
            mentor = OrganizationMentor(
                user_id=user.id,
                organization_id=organization.id,
                full_name=payload.full_name,
                job_title=payload.job_title,
                phone=payload.phone,
                created_by=actor.id,
                updated_by=actor.id,
            )
            self.mentor_repo.create(mentor)
            raw_code, expires_at = self.code_service.issue_code(
                actor_id=actor.id,
                target_user=user,
                purpose=CodePurpose.ACTIVATION,
            )
            self.db.commit()
        except IntegrityError as exc:
            self.db.rollback()
            raise AppError(
                code="EMAIL_ALREADY_EXISTS",
                message="An account with this email address already exists.",
                status_code=status.HTTP_409_CONFLICT,
            ) from exc

        self.db.refresh(user)
        self.db.refresh(mentor)
        logger.info("Workplace mentor created mentor_id=%s org_id=%s", mentor.id, organization.id)
        return _to_mentor_public(mentor, user), raw_code, expires_at

    def _get_scoped_mentor(
        self,
        actor: User,
        organization: Organization,
        mentor_id: uuid.UUID,
    ) -> tuple[OrganizationMentor, User]:
        mentor = self.mentor_repo.get_by_id(mentor_id, for_update=True)
        if mentor is None:
            raise AppError(
                code="MENTOR_NOT_FOUND",
                message="Workplace mentor record was not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        require_same_tenant(actor, organization.id, mentor.organization_id)
        user = self.user_repo.get_by_id(mentor.user_id, for_update=True)
        if user is None:
            raise AppError(
                code="USER_NOT_FOUND",
                message="Mentor account was not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        return mentor, user

    def update_mentor(
        self,
        actor: User,
        organization: Organization,
        mentor_id: uuid.UUID,
        payload: MentorUpdateRequest,
    ) -> MentorPublic:
        """Update mentor profile details within own organization."""
        mentor, user = self._get_scoped_mentor(actor, organization, mentor_id)
        if "full_name" in payload.model_fields_set and payload.full_name is not None:
            mentor.full_name = payload.full_name
            user.full_name = payload.full_name
        if "job_title" in payload.model_fields_set:
            mentor.job_title = payload.job_title
            user.position = payload.job_title
        if "phone" in payload.model_fields_set:
            mentor.phone = payload.phone
        mentor.updated_by = actor.id
        self.db.commit()
        self.db.refresh(mentor)
        self.db.refresh(user)
        return _to_mentor_public(mentor, user)

    def regenerate_mentor_activation_code(
        self,
        actor: User,
        organization: Organization,
        mentor_id: uuid.UUID,
    ) -> tuple[uuid.UUID, str, datetime]:
        """Issue a fresh activation code for an unactivated mentor (FR-IAM-10)."""
        _, user = self._get_scoped_mentor(actor, organization, mentor_id)
        if user.status != UserStatus.PENDING_ACTIVATION:
            raise AppError(
                code="ACCOUNT_ALREADY_ACTIVE",
                message="Activation codes can only be regenerated for accounts awaiting activation.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        raw_code, expires_at = self.code_service.issue_code(
            actor_id=actor.id,
            target_user=user,
            purpose=CodePurpose.ACTIVATION,
        )
        self.db.commit()
        return user.id, raw_code, expires_at

    def issue_mentor_reset_code(
        self,
        actor: User,
        organization: Organization,
        mentor_id: uuid.UUID,
    ) -> tuple[uuid.UUID, str, datetime]:
        """Issue a one-time password reset code for an active mentor (FR-IAM-13)."""
        _, user = self._get_scoped_mentor(actor, organization, mentor_id)
        if user.status != UserStatus.ACTIVE:
            raise AppError(
                code="ACCOUNT_NOT_ACTIVE",
                message="Reset codes can only be issued for active mentor accounts.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        raw_code, expires_at = self.code_service.issue_code(
            actor_id=actor.id,
            target_user=user,
            purpose=CodePurpose.RESET,
        )
        self.db.commit()
        return user.id, raw_code, expires_at

    def change_mentor_status(
        self,
        actor: User,
        organization: Organization,
        mentor_id: uuid.UUID,
        deactivate: bool,
        reason: str,
    ) -> MentorPublic:
        """Deactivate or reactivate a mentor account without deletion and revoke live sessions (FR-IAM-15)."""
        mentor, user = self._get_scoped_mentor(actor, organization, mentor_id)
        now = datetime.now(timezone.utc)
        if deactivate:
            if user.status == UserStatus.DEACTIVATED:
                raise AppError(
                    code="INVALID_STATUS_TRANSITION",
                    message="Mentor account is already deactivated.",
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
            user.status = UserStatus.DEACTIVATED
            self.session_repo.revoke_all_for_user(user.id, now)
        else:
            if user.status != UserStatus.DEACTIVATED:
                raise AppError(
                    code="INVALID_STATUS_TRANSITION",
                    message="Only deactivated mentor accounts can be reactivated.",
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
            user.status = UserStatus.ACTIVE if user.password_hash else UserStatus.PENDING_ACTIVATION

        user.status_changed_by = actor.id
        user.status_changed_at = now
        user.status_reason = reason
        mentor.updated_by = actor.id
        self.db.commit()
        self.db.refresh(mentor)
        self.db.refresh(user)
        return _to_mentor_public(mentor, user)
