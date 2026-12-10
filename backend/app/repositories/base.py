"""Base repository helpers and foundation health query."""

from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session


class BaseRepository:
    """Shared base class for SQLAlchemy-backed repositories."""

    def __init__(self, db: Session) -> None:
        self.db = db


class HealthRepository(BaseRepository):
    """Low-level database connectivity checks."""

    def ping(self) -> bool:
        """Execute a lightweight query to verify PostgreSQL connectivity."""
        try:
            self.db.execute(text("SELECT 1"))
            return True
        except SQLAlchemyError:
            return False
