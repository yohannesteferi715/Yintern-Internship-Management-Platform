"""Server-side user session data access repository."""

from datetime import datetime
import uuid

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.models.user_session import UserSession
from app.repositories.base import BaseRepository


class SessionRepository(BaseRepository):
    """Persistence operations for UserSession records."""

    def create(self, session_record: UserSession) -> UserSession:
        """Persist a new UserSession row."""
        self.db.add(session_record)
        self.db.flush()
        return session_record

    def get_by_token_hash(self, token_hash: str) -> UserSession | None:
        """Fetch a session record by its keyed HMAC token digest."""
        stmt = select(UserSession).where(UserSession.token_hash == token_hash)
        return self.db.execute(stmt).scalar_one_or_none()

    def revoke_session(self, session_record: UserSession, now: datetime) -> None:
        """Mark a single session as revoked."""
        if session_record.revoked_at is None:
            session_record.revoked_at = now
            self.db.flush()

    def revoke_all_for_user(self, user_id: uuid.UUID, now: datetime) -> None:
        """Immediately revoke every live session belonging to a user (FR-IAM-15)."""
        stmt = (
            update(UserSession)
            .where(
                UserSession.user_id == user_id,
                UserSession.revoked_at.is_(None),
            )
            .values(revoked_at=now)
        )
        self.db.execute(stmt)
