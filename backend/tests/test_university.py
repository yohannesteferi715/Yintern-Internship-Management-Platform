"""Stage 04 tests for university profile updates, department lifecycle, and cross-university isolation."""

from fastapi.testclient import TestClient

from app.models.user import User


def _login(client: TestClient, email: str, password: str) -> str:
    resp = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200
    return str(resp.json()["access_token"])


def _create_verified_university(
    client: TestClient,
    sa_token: str,
    *,
    name: str,
    reg_no: str,
    admin_email: str,
) -> tuple[str, str]:
    reg = client.post(
        "/api/v1/institutions/universities/register",
        json={
            "name": name,
            "country": "Ethiopia",
            "city": "Addis Ababa",
            "official_email": f"info@{admin_email.split('@')[1]}",
            "phone": "+251111234567",
            "website": "https://uni.example.edu",
            "registration_no": reg_no,
            "admin_full_name": "Uni Admin",
            "admin_position": "Coordinator",
            "admin_email": admin_email,
            "admin_password": "UniPassword123!",
        },
    )
    assert reg.status_code == 201
    uni_id = str(reg.json()["university"]["id"])
    approve = client.post(
        f"/api/v1/admin/institutions/UNIVERSITY/{uni_id}/review",
        json={"decision": "APPROVE", "reason": "Approved"},
        headers={"Authorization": f"Bearer {sa_token}"},
    )
    assert approve.status_code == 200
    token = _login(client, admin_email, "UniPassword123!")
    return uni_id, token


def test_department_crud_deactivation_and_duplicate_checks(
    client: TestClient,
    seeded_super_admin: User,
) -> None:
    """FR-UNI-01 & FR-UNI-02: Verified university creates, edits, deactivates, reactivates departments."""
    sa_token = _login(client, seeded_super_admin.email, "SuperSecretPassword123!")
    _, uni_token = _create_verified_university(
        client,
        sa_token,
        name="Alpha University",
        reg_no="UNI-ALPHA-1",
        admin_email="admin@alpha.edu",
    )

    c1 = client.post(
        "/api/v1/university/departments",
        json={"name": "Software Engineering", "code": "SE"},
        headers={"Authorization": f"Bearer {uni_token}"},
    )
    assert c1.status_code == 201
    dept_id = c1.json()["id"]

    # Case-insensitive duplicate blocked
    dup = client.post(
        "/api/v1/university/departments",
        json={"name": "software engineering"},
        headers={"Authorization": f"Bearer {uni_token}"},
    )
    assert dup.status_code == 409

    # Edit department
    upd = client.patch(
        f"/api/v1/university/departments/{dept_id}",
        json={"name": "Software Systems Engineering", "code": "SSE"},
        headers={"Authorization": f"Bearer {uni_token}"},
    )
    assert upd.status_code == 200
    assert upd.json()["name"] == "Software Systems Engineering"
    assert upd.json()["code"] == "SSE"

    # Deactivate without deleting (FR-UNI-02)
    deact = client.post(
        f"/api/v1/university/departments/{dept_id}/deactivate",
        headers={"Authorization": f"Bearer {uni_token}"},
    )
    assert deact.status_code == 200
    assert deact.json()["is_active"] is False

    # Hidden by default, shown with include_inactive=true
    active_list = client.get(
        "/api/v1/university/departments",
        headers={"Authorization": f"Bearer {uni_token}"},
    )
    assert active_list.json()["total"] == 0

    all_list = client.get(
        "/api/v1/university/departments?include_inactive=true",
        headers={"Authorization": f"Bearer {uni_token}"},
    )
    assert all_list.json()["total"] == 1

    # Reactivate
    react = client.post(
        f"/api/v1/university/departments/{dept_id}/reactivate",
        headers={"Authorization": f"Bearer {uni_token}"},
    )
    assert react.status_code == 200
    assert react.json()["is_active"] is True


def test_cross_university_and_role_isolation_blocked(
    client: TestClient,
    seeded_super_admin: User,
) -> None:
    """FR-UNI-01 & NFR-SEC-01: University Admin cannot modify another university's departments."""
    sa_token = _login(client, seeded_super_admin.email, "SuperSecretPassword123!")
    _, uni_a_token = _create_verified_university(
        client,
        sa_token,
        name="Alpha University",
        reg_no="UNI-A",
        admin_email="admin@uni-a.edu",
    )
    _, uni_b_token = _create_verified_university(
        client,
        sa_token,
        name="Beta University",
        reg_no="UNI-B",
        admin_email="admin@uni-b.edu",
    )

    created = client.post(
        "/api/v1/university/departments",
        json={"name": "Information Systems", "code": "IS"},
        headers={"Authorization": f"Bearer {uni_a_token}"},
    )
    assert created.status_code == 201
    dept_a_id = created.json()["id"]

    # University B cannot patch or deactivate University A's department
    cross_patch = client.patch(
        f"/api/v1/university/departments/{dept_a_id}",
        json={"name": "Hijacked"},
        headers={"Authorization": f"Bearer {uni_b_token}"},
    )
    assert cross_patch.status_code == 403

    cross_deact = client.post(
        f"/api/v1/university/departments/{dept_a_id}/deactivate",
        headers={"Authorization": f"Bearer {uni_b_token}"},
    )
    assert cross_deact.status_code == 403

    # University B does not see University A's departments in list
    b_list = client.get(
        "/api/v1/university/departments?include_inactive=true",
        headers={"Authorization": f"Bearer {uni_b_token}"},
    )
    assert b_list.status_code == 200
    assert b_list.json()["total"] == 0

    # Super Admin cannot call University Admin endpoints
    sa_call = client.get("/api/v1/university/me", headers={"Authorization": f"Bearer {sa_token}"})
    assert sa_call.status_code == 403
