"""Activation and password-reset code data access repository."""

from datetime import datetime
import uuid

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.models.activation_code import ActivationCode
from app.models.enums import CodePurpose
from app.repositories.base import BaseRepository


class ActivationCodeRepository(BaseRepository):
    """Persistence operations for ActivationCode records."""

    def get_active_for_user(
        self,
        user_id: uuid.UUID,
        purpose: CodePurpose,
        for_update: bool = False,
    ) -> ActivationCode | None:
        """Fetch the currently unconsumed, un-invalidated code for a user and purpose."""
        stmt = select(ActivationCode).where(
            ActivationCode.user_id == user_id,
            ActivationCode.purpose == purpose,
            ActivationCode.used_at.is_(None),
            ActivationCode.invalidated_at.is_(None),
        )
        if for_update:
            stmt = stmt.with_for_update()
        return self.db.execute(stmt).scalar_one_or_none()

    def invalidate_open_codes_for_user(self, user_id: uuid.UUID, now: datetime) -> None:
        """Invalidate all open activation or reset codes for the given user (FR-IAM-07)."""
        stmt = (
            update(ActivationCode)
            .where(
                ActivationCode.user_id == user_id,
                ActivationCode.used_at.is_(None),
                ActivationCode.invalidated_at.is_(None),
            )
            .values(invalidated_at=now)
        )
        self.db.execute(stmt)

    def create(self, code_record: ActivationCode) -> ActivationCode:
        """Persist a new ActivationCode row."""
        self.db.add(code_record)
        self.db.flush()
        return code_record
