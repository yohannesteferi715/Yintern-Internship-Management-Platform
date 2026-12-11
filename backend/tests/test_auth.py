"""Integration & security tests for authentication, activation, reset codes, and rate limits."""

from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.models.activation_code import ActivationCode
from app.models.enums import CodePurpose, UserStatus
from app.models.user import User
from app.services.activation_code_service import GENERIC_CODE_ERROR


def _login_headers(client: TestClient, email: str, password: str) -> dict[str, str]:
    resp = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_activation_lifecycle_and_single_use_enforcement(
    client: TestClient,
    seeded_super_admin: User,
    db_session: Session,
) -> None:
    """AC-06: Admin-registered account activates once with code and cannot reuse the code."""
    admin_headers = _login_headers(client, seeded_super_admin.email, "SuperSecretPassword123!")
    create_resp = client.post(
        "/api/v1/admin/users",
        headers=admin_headers,
        json={"email": "New.Admin@Example.com", "full_name": "Platform Reviewer"},
    )
    assert create_resp.status_code == 201
    created = create_resp.json()
    assert created["user"]["status"] == "PENDING_ACTIVATION"
    assert created["user"]["email"] == "new.admin@example.com"
    code = created["activation_code"]

    # Code stored only as HMAC, never plaintext (NFR-SEC-03)
    code_row = db_session.execute(
        select(ActivationCode).where(ActivationCode.user_id == created["user"]["id"])
    ).scalar_one()
    assert code_row.code_hmac != code
    assert code.replace("-", "") not in code_row.code_hmac

    # Activate account (FR-IAM-08)
    act_resp = client.post(
        "/api/v1/auth/activate",
        json={
            "email": "new.admin@example.com",
            "code": code.lower().replace("-", " "),
            "new_password": "ActivatedPass123!",
        },
    )
    assert act_resp.status_code == 200
    assert act_resp.json()["status"] == "ACTIVE"

    # Login now succeeds with self-chosen password (FR-IAM-01)
    login_resp = client.post(
        "/api/v1/auth/login",
        json={"email": "new.admin@example.com", "password": "ActivatedPass123!"},
    )
    assert login_resp.status_code == 200
    assert login_resp.json()["user"]["role"] == "PLATFORM_ADMIN"

    # Code cannot be reused (AC-06, FR-IAM-07)
    reuse_resp = client.post(
        "/api/v1/auth/activate",
        json={
            "email": "new.admin@example.com",
            "code": code,
            "new_password": "AnotherPassword123!",
        },
    )
    assert reuse_resp.status_code == 400
    assert reuse_resp.json()["error"]["message"] == GENERIC_CODE_ERROR


def test_activation_lockout_after_5_wrong_attempts_and_generic_errors(
    client: TestClient,
    seeded_super_admin: User,
) -> None:
    """AC-07, FR-IAM-08, FR-IAM-09, FR-IAM-10: 5 wrong attempts lock code; errors are generic."""
    admin_headers = _login_headers(client, seeded_super_admin.email, "SuperSecretPassword123!")
    create_resp = client.post(
        "/api/v1/admin/users",
        headers=admin_headers,
        json={"email": "locktest@example.com", "full_name": "Lock Test"},
    )
    assert create_resp.status_code == 201
    user_id = create_resp.json()["user"]["id"]
    real_code = create_resp.json()["activation_code"]

    # Unknown email returns the exact same generic error message (FR-IAM-08)
    unknown_resp = client.post(
        "/api/v1/auth/activate",
        json={"email": "nobody@example.com", "code": "2222-3333", "new_password": "ValidPassword1!"},
    )
    assert unknown_resp.status_code == 400
    assert unknown_resp.json()["error"]["message"] == GENERIC_CODE_ERROR

    # 5 wrong attempts lock the code (FR-IAM-09)
    for _ in range(5):
        bad_resp = client.post(
            "/api/v1/auth/activate",
            json={
                "email": "locktest@example.com",
                "code": "ZZZZ-ZZZZ",
                "new_password": "ValidPassword1!",
            },
        )
        assert bad_resp.status_code == 400
        assert bad_resp.json()["error"]["message"] == GENERIC_CODE_ERROR

    # Even the real code is now rejected because the code is locked
    locked_resp = client.post(
        "/api/v1/auth/activate",
        json={
            "email": "locktest@example.com",
            "code": real_code,
            "new_password": "ValidPassword1!",
        },
    )
    assert locked_resp.status_code == 400
    assert locked_resp.json()["error"]["message"] == GENERIC_CODE_ERROR

    # Regenerate issues a new code and invalidates the old one (FR-IAM-10)
    regen_resp = client.post(
        f"/api/v1/admin/users/{user_id}/regenerate-activation-code",
        headers=admin_headers,
    )
    assert regen_resp.status_code == 200
    new_code = regen_resp.json()["code"]
    assert new_code != real_code

    # Old code still fails; new code succeeds
    old_resp = client.post(
        "/api/v1/auth/activate",
        json={
            "email": "locktest@example.com",
            "code": real_code,
            "new_password": "ValidPassword1!",
        },
    )
    assert old_resp.status_code == 400
    ok_resp = client.post(
        "/api/v1/auth/activate",
        json={
            "email": "locktest@example.com",
            "code": new_code,
            "new_password": "ValidPassword1!",
        },
    )
    assert ok_resp.status_code == 200
    assert ok_resp.json()["status"] == "ACTIVE"


def test_expired_activation_code_returns_generic_error(
    client: TestClient,
    seeded_super_admin: User,
    db_session: Session,
) -> None:
    """AC-07, FR-IAM-07: Expired codes are refused with the same generic error."""
    admin_headers = _login_headers(client, seeded_super_admin.email, "SuperSecretPassword123!")
    create_resp = client.post(
        "/api/v1/admin/users",
        headers=admin_headers,
        json={"email": "expired@example.com", "full_name": "Expired User"},
    )
    code = create_resp.json()["activation_code"]
    user_id = create_resp.json()["user"]["id"]

    code_row = db_session.execute(
        select(ActivationCode).where(
            ActivationCode.user_id == user_id,
            ActivationCode.purpose == CodePurpose.ACTIVATION,
        )
    ).scalar_one()
    code_row.expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
    db_session.commit()

    resp = client.post(
        "/api/v1/auth/activate",
        json={
            "email": "expired@example.com",
            "code": code,
            "new_password": "ValidPassword1!",
        },
    )
    assert resp.status_code == 400
    assert resp.json()["error"]["message"] == GENERIC_CODE_ERROR


def test_activation_endpoint_rate_limited_per_ip(
    client: TestClient,
    test_settings: Settings,
) -> None:
    """FR-IAM-09: Activation endpoint enforces per-IP rate limit."""
    test_settings.activation_ip_rate_limit_max = 3
    for _ in range(3):
        resp = client.post(
            "/api/v1/auth/activate",
            headers={"X-Forwarded-For": "203.0.113.10"},
            json={"email": "x@example.com", "code": "2222-3333", "new_password": "ValidPassword1!"},
        )
        assert resp.status_code == 400

    blocked = client.post(
        "/api/v1/auth/activate",
        headers={"X-Forwarded-For": "203.0.113.10"},
        json={"email": "x@example.com", "code": "2222-3333", "new_password": "ValidPassword1!"},
    )
    assert blocked.status_code == 429

    # Different IP is unaffected
    other_ip = client.post(
        "/api/v1/auth/activate",
        headers={"X-Forwarded-For": "203.0.113.11"},
        json={"email": "x@example.com", "code": "2222-3333", "new_password": "ValidPassword1!"},
    )
    assert other_ip.status_code == 400


def test_login_rate_limiting_and_temporary_lockout(
    client: TestClient,
    seeded_super_admin: User,
    test_settings: Settings,
) -> None:
    """FR-IAM-14: Repeated failed logins trigger temporary account lockout."""
    test_settings.login_max_failed_attempts = 3
    test_settings.login_ip_rate_limit_max = 50

    for _ in range(3):
        resp = client.post(
            "/api/v1/auth/login",
            json={"email": seeded_super_admin.email, "password": "WrongPassword!"},
        )
        assert resp.status_code == 401

    locked = client.post(
        "/api/v1/auth/login",
        json={"email": seeded_super_admin.email, "password": "SuperSecretPassword123!"},
    )
    assert locked.status_code == 429
    assert locked.json()["error"]["code"] == "LOGIN_TEMPORARILY_LOCKED"


def test_password_reset_code_updates_password_and_revokes_sessions(
    client: TestClient,
    seeded_super_admin: User,
) -> None:
    """FR-IAM-13: Admin-issued reset code sets new password and invalidates old sessions."""
    super_headers = _login_headers(client, seeded_super_admin.email, "SuperSecretPassword123!")

    # Register & activate a platform admin
    created = client.post(
        "/api/v1/admin/users",
        headers=super_headers,
        json={"email": "resetuser@example.com", "full_name": "Reset User"},
    ).json()
    target_id = created["user"]["id"]
    client.post(
        "/api/v1/auth/activate",
        json={
            "email": "resetuser@example.com",
            "code": created["activation_code"],
            "new_password": "OldPassword123!",
        },
    )

    # User logs in before password reset
    old_session_headers = _login_headers(client, "resetuser@example.com", "OldPassword123!")
    assert client.get("/api/v1/auth/me", headers=old_session_headers).status_code == 200

    # Super Admin issues reset code
    reset_issue = client.post(
        f"/api/v1/admin/users/{target_id}/issue-reset-code",
        headers=super_headers,
    )
    assert reset_issue.status_code == 200
    reset_code = reset_issue.json()["code"]

    # User resets password with reset code
    reset_resp = client.post(
        "/api/v1/auth/reset-password",
        json={
            "email": "resetuser@example.com",
            "code": reset_code,
            "new_password": "NewPassword456!",
        },
    )
    assert reset_resp.status_code == 200

    # Existing session is immediately invalidated
    assert client.get("/api/v1/auth/me", headers=old_session_headers).status_code == 401
    # Old password fails; new password succeeds
    assert (
        client.post(
            "/api/v1/auth/login",
            json={"email": "resetuser@example.com", "password": "OldPassword123!"},
        ).status_code
        == 401
    )
    new_headers = _login_headers(client, "resetuser@example.com", "NewPassword456!")
    assert client.get("/api/v1/auth/me", headers=new_headers).status_code == 200


def test_logout_revokes_active_session(
    client: TestClient,
    seeded_super_admin: User,
) -> None:
    """Verify POST /api/v1/auth/logout immediately invalidates the bearer token."""
    headers = _login_headers(client, seeded_super_admin.email, "SuperSecretPassword123!")
    assert client.get("/api/v1/auth/me", headers=headers).status_code == 200

    logout_resp = client.post("/api/v1/auth/logout", headers=headers)
    assert logout_resp.status_code == 200

    assert client.get("/api/v1/auth/me", headers=headers).status_code == 401


def test_separate_admin_and_member_login_portals(
    client: TestClient,
    seeded_super_admin: User,
) -> None:
    """Admins authenticate only at /auth/admin/login; portal members use /auth/member/login."""
    # Register an independent student to act as a non-admin member
    reg = client.post(
        "/api/v1/student/register",
        json={
            "full_name": "Portal Boundary Student",
            "email": "member.only@example.com",
            "password": "StrongPassword123!",
        },
    )
    assert reg.status_code == 201

    # Super Admin fails on public member login & succeeds on admin login
    blocked_admin = client.post(
        "/api/v1/auth/member/login",
        json={"email": seeded_super_admin.email, "password": "SuperSecretPassword123!"},
    )
    assert blocked_admin.status_code == 403
    assert blocked_admin.json()["error"]["code"] == "USE_ADMIN_LOGIN"

    ok_admin = client.post(
        "/api/v1/auth/admin/login",
        json={"email": seeded_super_admin.email, "password": "SuperSecretPassword123!"},
    )
    assert ok_admin.status_code == 200
    assert ok_admin.json()["user"]["role"] == "SUPER_ADMIN"

    # Non-admin member fails on admin login & succeeds on member login
    blocked_member = client.post(
        "/api/v1/auth/admin/login",
        json={"email": "member.only@example.com", "password": "StrongPassword123!"},
    )
    assert blocked_member.status_code == 403
    assert blocked_member.json()["error"]["code"] == "ADMIN_LOGIN_ONLY"

    ok_member = client.post(
        "/api/v1/auth/member/login",
        json={"email": "member.only@example.com", "password": "StrongPassword123!"},
    )
    assert ok_member.status_code == 200
    assert ok_member.json()["user"]["role"] == "STUDENT"

    # Bad password still produces generic 401 without revealing role
    bad_pw = client.post(
        "/api/v1/auth/admin/login",
        json={"email": "member.only@example.com", "password": "WrongPassword!"},
    )
    assert bad_pw.status_code == 401
    assert bad_pw.json()["error"]["code"] == "INVALID_CREDENTIALS"
