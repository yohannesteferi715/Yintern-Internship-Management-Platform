"""Shared service for issuing and verifying one-time HMAC activation and reset codes."""

from datetime import datetime, timedelta, timezone
import uuid

from sqlalchemy.orm import Session
from starlette import status

from app.core.config import Settings
from app.core.exceptions import AppError
from app.core.security import compute_code_hmac, generate_activation_code, verify_code_hmac
from app.models.activation_code import ActivationCode
from app.models.enums import CodePurpose, UserStatus
from app.models.user import User
from app.repositories.activation_code_repository import ActivationCodeRepository

GENERIC_CODE_ERROR = "Invalid email or code, or the code has expired or been locked."


class ActivationCodeService:
    """Manages issuance, invalidation, verification, and lockout of activation/reset codes."""

    def __init__(self, db: Session, settings: Settings) -> None:
        self.db = db
        self.settings = settings
        self.code_repo = ActivationCodeRepository(db)

    def issue_code(
        self,
        actor_id: uuid.UUID | None,
        target_user: User,
        purpose: CodePurpose,
    ) -> tuple[str, datetime]:
        """Invalidate any prior open codes for the user and issue a fresh XXXX-XXXX code."""
        now = datetime.now(timezone.utc)
        self.code_repo.invalidate_open_codes_for_user(target_user.id, now)

        raw_code = generate_activation_code()
        expires_at = now + timedelta(days=self.settings.activation_code_ttl_days)
        code_hmac = compute_code_hmac(
            user_id=target_user.id,
            purpose=purpose,
            raw_code=raw_code,
            secret=self.settings.activation_code_hmac_secret,
        )

        record = ActivationCode(
            user_id=target_user.id,
            purpose=purpose,
            code_hmac=code_hmac,
            expires_at=expires_at,
            created_by=actor_id,
        )
        self.code_repo.create(record)
        return raw_code, expires_at

    def consume_code(
        self,
        user: User | None,
        purpose: CodePurpose,
        raw_code: str,
        allowed_statuses: set[UserStatus],
    ) -> ActivationCode:
        """
        Validate and consume a one-time code.

        Always raises the exact same generic error on any failure (FR-IAM-08) and persists
        failed-attempt lockouts before raising (FR-IAM-09).
        """
        if user is None or user.status not in allowed_statuses:
            raise AppError(
                code="INVALID_ACTIVATION_CODE",
                message=GENERIC_CODE_ERROR,
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        code_record = self.code_repo.get_active_for_user(
            user_id=user.id,
            purpose=purpose,
            for_update=True,
        )
        now = datetime.now(timezone.utc)

        if (
            code_record is None
            or code_record.locked_at is not None
            or code_record.expires_at <= now
        ):
            raise AppError(
                code="INVALID_ACTIVATION_CODE",
                message=GENERIC_CODE_ERROR,
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        matches = verify_code_hmac(
            user_id=user.id,
            purpose=purpose,
            raw_code=raw_code,
            expected_hmac=code_record.code_hmac,
            secret=self.settings.activation_code_hmac_secret,
        )
        if not matches:
            code_record.failed_attempts += 1
            if code_record.failed_attempts >= self.settings.activation_code_max_attempts:
                code_record.locked_at = now
            self.db.commit()
            raise AppError(
                code="INVALID_ACTIVATION_CODE",
                message=GENERIC_CODE_ERROR,
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        code_record.used_at = now
        self.db.flush()
        return code_record
