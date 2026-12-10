"""Foundation API, error envelope, OpenAPI, and health endpoint tests."""

from fastapi.testclient import TestClient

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
