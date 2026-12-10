"""Shared response and error schemas."""

from typing import Literal
from pydantic import BaseModel


class HealthResponse(BaseModel):
    """Response payload for platform health checks."""

    status: Literal["ok", "degraded"]
    environment: str
    database: Literal["connected", "disconnected"]
