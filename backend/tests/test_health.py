"""Foundation API, error envelope, configuration security, and health endpoint tests."""

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.repositories.base import HealthRepository


def test_health_endpoint_ok(client: TestClient) -> None:
    """Verify GET /api/v1/health returns 200 and connected database status."""
    response = client.get("/api/v1/health")

    assert response.status_code == 200
    assert "X-Request-ID" in response.headers
    payload = response.json()
    assert payload["status"] == "ok"
    assert payload["database"] == "connected"


def test_health_endpoint_degraded_when_db_down(
    client: TestClient, monkeypatch
) -> None:
    """Verify GET /api/v1/health returns 503 degraded when DB ping fails."""
    monkeypatch.setattr(HealthRepository, "ping", lambda self: False)

    response = client.get("/api/v1/health")

    assert response.status_code == 503
    payload = response.json()
    assert payload["status"] == "degraded"
    assert payload["database"] == "disconnected"


def test_openapi_schema_available(client: TestClient) -> None:
    """Verify OpenAPI/Swagger schema exposes the v1 health endpoint."""
    response = client.get("/openapi.json")

    assert response.status_code == 200
    schema = response.json()
    assert "/api/v1/health" in schema["paths"]


def test_not_found_uses_standard_error_envelope(client: TestClient) -> None:
    """Verify unknown routes return the uniform error JSON structure."""
    response = client.get("/api/v1/nonexistent")

    assert response.status_code == 404
    body = response.json()
    assert "error" in body
    assert body["error"]["code"] == "HTTP_404"
    assert "request_id" in body["error"]


def test_client_uses_isolated_test_database(db_session: Session) -> None:
    """Verify tests run against the dedicated internship_platform_test database."""
    db_name = db_session.execute(text("SELECT current_database()")).scalar_one()
    assert db_name == "internship_platform_test"


def test_production_rejects_default_secrets() -> None:
    """Verify staging/production environments reject placeholder dev secrets (NFR-SEC-03)."""
    with pytest.raises(ValidationError):
        Settings(
            app_env="production",
            database_url="postgresql+psycopg://user:strongpass@db:5432/prod_db",
            activation_code_hmac_secret="dev-only-replace-with-secure-random-hmac-secret",
        )


def test_production_accepts_strong_secrets() -> None:
    """Verify staging/production environments accept valid non-default configuration."""
    cfg = Settings(
        app_env="production",
        database_url="postgresql+psycopg://user:strong_prod_pass_123@db:5432/prod_db",
        activation_code_hmac_secret="a" * 32,
        session_token_hmac_secret="b" * 32,
    )
    assert cfg.app_env == "production"
