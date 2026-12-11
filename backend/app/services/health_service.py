"""Application health verification service."""

import logging
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.repositories.base import HealthRepository
from app.schemas.common import HealthResponse

logger = logging.getLogger(__name__)


class HealthService:
    """Evaluates application and database readiness."""

    def __init__(self, db: Session, settings: Settings) -> None:
        self.repository = HealthRepository(db)
        self.settings = settings

    def check_health(self) -> HealthResponse:
        """Return overall service health including database connectivity."""
        db_ok = self.repository.ping()
        if not db_ok:
            logger.warning("Database connectivity check failed")
        return HealthResponse(
            status="ok" if db_ok else "degraded",
            environment=self.settings.app_env,
            database="connected" if db_ok else "disconnected",
        )
