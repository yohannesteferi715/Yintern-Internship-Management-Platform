"""Stage 04 tests for organization profile, mentor activation/reset/deactivation, and org isolation."""

from fastapi.testclient import TestClient

from app.models.user import User


def _login(client: TestClient, email: str, password: str) -> str:
    resp = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200
    return str(resp.json()["access_token"])


def _create_verified_organization(
    client: TestClient,
    sa_token: str,
    *,
    name: str,
    reg_no: str,
    admin_email: str,
) -> tuple[str, str]:
    reg = client.post(
        "/api/v1/institutions/organizations/register",
        json={
            "name": name,
            "country": "Ethiopia",
            "city": "Addis Ababa",
            "official_email": f"contact@{admin_email.split('@')[1]}",
            "phone": "+251112223344",
            "website": "https://org.example.com",
            "registration_no": reg_no,
            "industry": "Technology",
            "admin_full_name": "Org Admin",
            "admin_position": "HR Lead",
            "admin_email": admin_email,
            "admin_password": "OrgPassword123!",
        },
    )
    assert reg.status_code == 201
    org_id = str(reg.json()["organization"]["id"])
    approve = client.post(
        f"/api/v1/admin/institutions/ORGANIZATION/{org_id}/review",
        json={"decision": "APPROVE", "reason": "Verified company."},
        headers={"Authorization": f"Bearer {sa_token}"},
    )
    assert approve.status_code == 200
    token = _login(client, admin_email, "OrgPassword123!")
    return org_id, token


def test_mentor_creation_activation_reset_and_immediate_deactivation(
    client: TestClient,
    seeded_super_admin: User,
) -> None:
    """FR-ORG-02, FR-IAM-10/13/15: Org admin creates mentor -> activates -> reset -> deactivate kills live session."""
    sa_token = _login(client, seeded_super_admin.email, "SuperSecretPassword123!")
    org_id, org_token = _create_verified_organization(
        client,
        sa_token,
        name="Nexus Tech",
        reg_no="ORG-NEXUS-1",
        admin_email="admin@nexus.com",
    )

    created = client.post(
        "/api/v1/organization/mentors",
        json={
            "email": "mentor@nexus.com",
            "full_name": "Hana Girma",
            "job_title": "Senior Backend Engineer",
            "phone": "+251911000111",
        },
        headers={"Authorization": f"Bearer {org_token}"},
    )
    assert created.status_code == 201, created.text
    mentor_id = created.json()["mentor"]["id"]
    first_code = created.json()["activation_code"]
    assert created.json()["mentor"]["user_status"] == "PENDING_ACTIVATION"
    assert created.json()["mentor"]["organization_id"] == org_id

    # Regenerate activation code invalidates first_code (FR-IAM-10)
    regen = client.post(
        f"/api/v1/organization/mentors/{mentor_id}/regenerate-activation-code",
        headers={"Authorization": f"Bearer {org_token}"},
    )
    assert regen.status_code == 200
    second_code = regen.json()["code"]
    assert second_code != first_code

    old_act = client.post(
        "/api/v1/auth/activate",
        json={"email": "mentor@nexus.com", "code": first_code, "new_password": "MentorPass123!"},
    )
    assert old_act.status_code == 400

    # Activate with new code
    act = client.post(
        "/api/v1/auth/activate",
        json={"email": "mentor@nexus.com", "code": second_code, "new_password": "MentorPass123!"},
    )
    assert act.status_code == 200
    assert act.json()["status"] == "ACTIVE"

    # Mentor logs in and views own profile (SRS Section 9)
    mentor_token = _login(client, "mentor@nexus.com", "MentorPass123!")
    me = client.get("/api/v1/organization/mentors/me", headers={"Authorization": f"Bearer {mentor_token}"})
    assert me.status_code == 200
    assert me.json()["full_name"] == "Hana Girma"

    # Mentor cannot manage org mentors
    mentor_list_attempt = client.get(
        "/api/v1/organization/mentors",
        headers={"Authorization": f"Bearer {mentor_token}"},
    )
    assert mentor_list_attempt.status_code == 403

    # Org admin issues reset code -> mentor resets password -> old token revoked -> login with new password
    reset_issue = client.post(
        f"/api/v1/organization/mentors/{mentor_id}/issue-reset-code",
        headers={"Authorization": f"Bearer {org_token}"},
    )
    assert reset_issue.status_code == 200
    reset_code = reset_issue.json()["code"]

    reset_res = client.post(
        "/api/v1/auth/reset-password",
        json={"email": "mentor@nexus.com", "code": reset_code, "new_password": "NewMentorPass123!"},
    )
    assert reset_res.status_code == 200

    stale_me = client.get(
        "/api/v1/organization/mentors/me",
        headers={"Authorization": f"Bearer {mentor_token}"},
    )
    assert stale_me.status_code == 401

    mentor_token_2 = _login(client, "mentor@nexus.com", "NewMentorPass123!")
    assert (
        client.get(
            "/api/v1/organization/mentors/me",
            headers={"Authorization": f"Bearer {mentor_token_2}"},
        ).status_code
        == 200
    )

    # Org admin deactivates mentor -> existing session is immediately refused (FR-IAM-15)
    deact = client.post(
        f"/api/v1/organization/mentors/{mentor_id}/deactivate",
        json={"reason": "Left team."},
        headers={"Authorization": f"Bearer {org_token}"},
    )
    assert deact.status_code == 200
    assert deact.json()["user_status"] == "DEACTIVATED"

    revoked_me = client.get(
        "/api/v1/organization/mentors/me",
        headers={"Authorization": f"Bearer {mentor_token_2}"},
    )
    assert revoked_me.status_code == 403
    assert revoked_me.json()["error"]["code"] == "ACCOUNT_INACTIVE"

    # Reactivate restores ACTIVE status
    react = client.post(
        f"/api/v1/organization/mentors/{mentor_id}/reactivate",
        json={"reason": "Rejoined program."},
        headers={"Authorization": f"Bearer {org_token}"},
    )
    assert react.status_code == 200
    assert react.json()["user_status"] == "ACTIVE"


def test_cross_organization_isolation_and_global_duplicate_email(
    client: TestClient,
    seeded_super_admin: User,
) -> None:
    """FR-ORG-01 & FR-IAM-12: Org Admin cannot edit/reset/deactivate another org's mentor."""
    sa_token = _login(client, seeded_super_admin.email, "SuperSecretPassword123!")
    _, org_a_token = _create_verified_organization(
        client,
        sa_token,
        name="Org Alpha",
        reg_no="ORG-A",
        admin_email="admin@org-a.com",
    )
    _, org_b_token = _create_verified_organization(
        client,
        sa_token,
        name="Org Beta",
        reg_no="ORG-B",
        admin_email="admin@org-b.com",
    )

    created = client.post(
        "/api/v1/organization/mentors",
        json={"email": "shared.person@example.com", "full_name": "Shared Person"},
        headers={"Authorization": f"Bearer {org_a_token}"},
    )
    assert created.status_code == 201
    mentor_a_id = created.json()["mentor"]["id"]

    # Global email uniqueness blocks reusing same email even across different organizations (FR-IAM-12)
    dup_across_orgs = client.post(
        "/api/v1/organization/mentors",
        json={"email": "SHARED.PERSON@example.com", "full_name": "Duplicate"},
        headers={"Authorization": f"Bearer {org_b_token}"},
    )
    assert dup_across_orgs.status_code == 409

    # Cross-org mentor mutations rejected with 403
    assert (
        client.patch(
            f"/api/v1/organization/mentors/{mentor_a_id}",
            json={"full_name": "Tampered"},
            headers={"Authorization": f"Bearer {org_b_token}"},
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/api/v1/organization/mentors/{mentor_a_id}/deactivate",
            json={"reason": "Unauthorized attempt"},
            headers={"Authorization": f"Bearer {org_b_token}"},
        ).status_code
        == 403
    )
    assert (
        client.get(
            "/api/v1/organization/mentors",
            headers={"Authorization": f"Bearer {org_b_token}"},
        ).json()["total"]
        == 0
    )
