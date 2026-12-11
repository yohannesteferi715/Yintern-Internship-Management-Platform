"""Integration & authorization tests for Super Admin and administrator lifecycle (FR-ADM-01..06)."""

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.cli.seed_super_admin import seed_super_admin
from app.core.config import Settings
from app.models.enums import UserRole
from app.models.user import User


def _login_headers(client: TestClient, email: str, password: str) -> dict[str, str]:
    resp = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


def test_seed_super_admin_is_idempotent_and_supports_recovery(
    db_session: Session,
    test_settings: Settings,
) -> None:
    """FR-ADM-01, OI-16: Seed creates once, repeats idempotently, and supports password recovery."""
    user1, created1 = seed_super_admin(db=db_session, settings=test_settings)
    assert created1 is True
    assert user1.role == UserRole.SUPER_ADMIN

    user2, created2 = seed_super_admin(db=db_session, settings=test_settings)
    assert created2 is False
    assert user2.id == user1.id

    test_settings.seed_super_admin_password = "RecoveredPassword999!"
    user3, created3 = seed_super_admin(
        db=db_session,
        settings=test_settings,
        reset_password_if_exists=True,
    )
    assert created3 is False
    assert user3.id == user1.id


def test_duplicate_email_rejected_case_insensitively(
    client: TestClient,
    seeded_super_admin: User,
) -> None:
    """FR-IAM-12, BR-13: Duplicate email across platform is always an error."""
    headers = _login_headers(client, seeded_super_admin.email, "SuperSecretPassword123!")

    first = client.post(
        "/api/v1/admin/users",
        headers=headers,
        json={"email": "duplicate@example.com", "full_name": "First Admin"},
    )
    assert first.status_code == 201

    second = client.post(
        "/api/v1/admin/users",
        headers=headers,
        json={"email": "DUPLICATE@Example.com", "full_name": "Second Admin"},
    )
    assert second.status_code == 409
    assert second.json()["error"]["code"] == "EMAIL_ALREADY_EXISTS"


def test_deactivated_admin_session_refused_immediately_and_reactivated(
    client: TestClient,
    seeded_super_admin: User,
) -> None:
    """AC-17, FR-IAM-15, FR-ADM-03, FR-ADM-04, FR-ADM-06: Immediate session revocation & non-deletion."""
    super_headers = _login_headers(client, seeded_super_admin.email, "SuperSecretPassword123!")
    created = client.post(
        "/api/v1/admin/users",
        headers=super_headers,
        json={"email": "ops.admin@example.com", "full_name": "Ops Admin"},
    ).json()
    target_id = created["user"]["id"]

    client.post(
        "/api/v1/auth/activate",
        json={
            "email": "ops.admin@example.com",
            "code": created["activation_code"],
            "new_password": "OpsPassword123!",
        },
    )

    ops_headers = _login_headers(client, "ops.admin@example.com", "OpsPassword123!")
    assert client.get("/api/v1/admin/overview", headers=ops_headers).status_code == 200

    # Deactivate while ops.admin holds a live session
    deact_resp = client.post(
        f"/api/v1/admin/users/{target_id}/status",
        headers=super_headers,
        json={"action": "DEACTIVATE", "reason": "Left administrative team"},
    )
    assert deact_resp.status_code == 200
    body = deact_resp.json()
    assert body["status"] == "DEACTIVATED"
    assert body["status_reason"] == "Left administrative team"
    assert body["status_changed_at"] is not None

    # Live session is immediately rejected (AC-17, FR-IAM-15)
    refused = client.get("/api/v1/admin/overview", headers=ops_headers)
    assert refused.status_code == 403
    assert refused.json()["error"]["code"] == "ACCOUNT_INACTIVE"

    # Login while deactivated is also refused
    login_refused = client.post(
        "/api/v1/auth/login",
        json={"email": "ops.admin@example.com", "password": "OpsPassword123!"},
    )
    assert login_refused.status_code == 403

    # Record still exists and can be reactivated (FR-ADM-03, FR-ADM-04)
    react_resp = client.post(
        f"/api/v1/admin/users/{target_id}/status",
        headers=super_headers,
        json={"action": "REACTIVATE", "reason": "Returned to role"},
    )
    assert react_resp.status_code == 200
    assert react_resp.json()["status"] == "ACTIVE"

    # Old revoked token remains rejected, new login works
    assert client.get("/api/v1/admin/overview", headers=ops_headers).status_code == 401
    new_ops_headers = _login_headers(client, "ops.admin@example.com", "OpsPassword123!")
    assert client.get("/api/v1/admin/overview", headers=new_ops_headers).status_code == 200


def test_cannot_deactivate_or_suspend_last_active_super_admin(
    client: TestClient,
    seeded_super_admin: User,
) -> None:
    """AC-16, FR-ADM-05, BR-12: Protecting the last active Super Admin."""
    super_headers = _login_headers(client, seeded_super_admin.email, "SuperSecretPassword123!")

    # Cannot deactivate the only active Super Admin
    deact_resp = client.post(
        f"/api/v1/admin/users/{seeded_super_admin.id}/status",
        headers=super_headers,
        json={"action": "DEACTIVATE", "reason": "Attempt self lockout"},
    )
    assert deact_resp.status_code == 400
    assert deact_resp.json()["error"]["code"] == "LAST_SUPER_ADMIN_PROTECTED"

    # Cannot suspend the only active Super Admin
    susp_resp = client.post(
        f"/api/v1/admin/users/{seeded_super_admin.id}/status",
        headers=super_headers,
        json={"action": "SUSPEND", "reason": "Attempt suspend lockout"},
    )
    assert susp_resp.status_code == 400
    assert susp_resp.json()["error"]["code"] == "LAST_SUPER_ADMIN_PROTECTED"

    # Register & activate a second Super Admin -> now deactivating the first is allowed
    second = client.post(
        "/api/v1/admin/users",
        headers=super_headers,
        json={
            "email": "second.super@example.com",
            "full_name": "Second Super",
            "role": "SUPER_ADMIN",
        },
    ).json()
    client.post(
        "/api/v1/auth/activate",
        json={
            "email": "second.super@example.com",
            "code": second["activation_code"],
            "new_password": "SecondSuperPass123!",
        },
    )

    second_headers = _login_headers(client, "second.super@example.com", "SecondSuperPass123!")
    allowed_deact = client.post(
        f"/api/v1/admin/users/{seeded_super_admin.id}/status",
        headers=second_headers,
        json={"action": "DEACTIVATE", "reason": "Handover complete"},
    )
    assert allowed_deact.status_code == 200
    assert allowed_deact.json()["status"] == "DEACTIVATED"

    # Now second Super Admin is the last active Super Admin and cannot be deactivated
    blocked_second = client.post(
        f"/api/v1/admin/users/{second['user']['id']}/status",
        headers=second_headers,
        json={"action": "DEACTIVATE", "reason": "Should fail"},
    )
    assert blocked_second.status_code == 400
    assert blocked_second.json()["error"]["code"] == "LAST_SUPER_ADMIN_PROTECTED"


def test_rbac_blocks_non_super_admin_from_admin_management(
    client: TestClient,
    seeded_super_admin: User,
) -> None:
    """FR-IAM-03, FR-IAM-04, NFR-SEC-01: Unauthenticated gets 401; non-Super Admin gets 403."""
    # Unauthenticated -> 401
    assert client.get("/api/v1/admin/users").status_code == 401
    assert (
        client.post(
            "/api/v1/admin/users",
            json={"email": "x@example.com", "full_name": "X"},
        ).status_code
        == 401
    )

    # Create & activate PLATFORM_ADMIN (OI-02 read-only overview only in V0)
    super_headers = _login_headers(client, seeded_super_admin.email, "SuperSecretPassword123!")
    created = client.post(
        "/api/v1/admin/users",
        headers=super_headers,
        json={"email": "platform.admin@example.com", "full_name": "Platform Admin"},
    ).json()
    client.post(
        "/api/v1/auth/activate",
        json={
            "email": "platform.admin@example.com",
            "code": created["activation_code"],
            "new_password": "PlatformPass123!",
        },
    )

    platform_headers = _login_headers(client, "platform.admin@example.com", "PlatformPass123!")
    # Can view read-only overview
    overview = client.get("/api/v1/admin/overview", headers=platform_headers)
    assert overview.status_code == 200
    assert overview.json()["can_manage_administrators"] is False

    # Cannot list, create, regenerate, reset, or change status of admins -> 403
    assert client.get("/api/v1/admin/users", headers=platform_headers).status_code == 403
    assert (
        client.post(
            "/api/v1/admin/users",
            headers=platform_headers,
            json={"email": "sneaky@example.com", "full_name": "Sneaky"},
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/api/v1/admin/users/{seeded_super_admin.id}/status",
            headers=platform_headers,
            json={"action": "SUSPEND", "reason": "Privilege escalation attempt"},
        ).status_code
        == 403
    )
