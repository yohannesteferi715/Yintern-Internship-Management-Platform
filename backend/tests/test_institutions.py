"""Stage 04 tests for public institution registration, verification queue, warnings, and resubmission."""

from fastapi.testclient import TestClient

from app.models.user import User


def _login(client: TestClient, email: str, password: str) -> str:
    resp = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    return str(resp.json()["access_token"])


def _uni_payload(
    *,
    name: str = "Addis Technical University",
    reg_no: str = "UNI-2026-001",
    admin_email: str = "dean@addistech.edu",
    official_email: str = "office@addistech.edu",
) -> dict[str, object]:
    return {
        "name": name,
        "country": "Ethiopia",
        "city": "Addis Ababa",
        "official_email": official_email,
        "phone": "+251110000111",
        "website": "https://addistech.edu",
        "registration_no": reg_no,
        "description": "Engineering and applied sciences university.",
        "admin_full_name": "Dr. Selam Tadesse",
        "admin_position": "Dean of Internships",
        "admin_email": admin_email,
        "admin_password": "StrongPassword123!",
    }


def _org_payload(
    *,
    name: str = "Horizon Software Labs",
    reg_no: str = "BUS-99402",
    admin_email: str = "hr@horizonlabs.io",
) -> dict[str, object]:
    return {
        "name": name,
        "country": "Ethiopia",
        "city": "Addis Ababa",
        "official_email": "careers@horizonlabs.io",
        "phone": "+251110000222",
        "website": "https://horizonlabs.io",
        "registration_no": reg_no,
        "industry": "Software Engineering",
        "description": "Cloud & data systems internship partner.",
        "admin_full_name": "Dawit Bekele",
        "admin_position": "Engineering Director",
        "admin_email": admin_email,
        "admin_password": "StrongPassword123!",
    }


def test_ac01_ac02_university_registration_gate_and_super_admin_approval(
    client: TestClient,
    seeded_super_admin: User,
) -> None:
    """AC-01 & AC-02: University registers PENDING_VERIFICATION -> blocks ops -> Super Admin approves -> operates."""
    reg = client.post("/api/v1/institutions/universities/register", json=_uni_payload())
    assert reg.status_code == 201, reg.text
    body = reg.json()
    uni_id = body["university"]["id"]
    assert body["university"]["status"] == "PENDING_VERIFICATION"
    assert body["admin_user"]["role"] == "UNIVERSITY_ADMIN"
    assert body["admin_user"]["status"] == "ACTIVE"
    assert body["admin_user"]["university_id"] == uni_id

    # First administrator logs in directly using self-chosen password (FR-IAM-11, FR-INS-07)
    uni_token = _login(client, "dean@addistech.edu", "StrongPassword123!")
    me_res = client.get("/api/v1/university/me", headers={"Authorization": f"Bearer {uni_token}"})
    assert me_res.status_code == 200
    assert me_res.json()["status"] == "PENDING_VERIFICATION"

    # May update profile info while pending (FR-INS-07)
    patch_res = client.patch(
        "/api/v1/university/me",
        json={"city": "Bahir Dar"},
        headers={"Authorization": f"Bearer {uni_token}"},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["city"] == "Bahir Dar"
    assert patch_res.json()["status"] == "PENDING_VERIFICATION"

    # Operational endpoints are blocked until verified (FR-INS-07, AC-01)
    blocked = client.post(
        "/api/v1/university/departments",
        json={"name": "Computer Science", "code": "CS"},
        headers={"Authorization": f"Bearer {uni_token}"},
    )
    assert blocked.status_code == 403
    assert blocked.json()["error"]["code"] == "INSTITUTION_NOT_VERIFIED"

    # Super Admin reviews queue and approves (FR-INS-05, FR-INS-10, AC-02)
    sa_token = _login(client, seeded_super_admin.email, "SuperSecretPassword123!")
    queue = client.get("/api/v1/admin/institutions", headers={"Authorization": f"Bearer {sa_token}"})
    assert queue.status_code == 200
    assert queue.json()["total"] == 1
    assert queue.json()["items"][0]["primary_admin"]["email"] == "dean@addistech.edu"

    approve = client.post(
        f"/api/v1/admin/institutions/UNIVERSITY/{uni_id}/review",
        json={"decision": "APPROVE", "reason": "Verified accreditation document."},
        headers={"Authorization": f"Bearer {sa_token}"},
    )
    assert approve.status_code == 200, approve.text
    assert approve.json()["status"] == "VERIFIED"
    assert approve.json()["reviewed_by"] == str(seeded_super_admin.id)
    assert approve.json()["reviewed_at"] is not None

    # Cannot review a verified institution a second time (SRS 7.2)
    repeat = client.post(
        f"/api/v1/admin/institutions/UNIVERSITY/{uni_id}/review",
        json={"decision": "REJECT", "reason": "Too late"},
        headers={"Authorization": f"Bearer {sa_token}"},
    )
    assert repeat.status_code == 400
    assert repeat.json()["error"]["code"] == "INVALID_STATUS_TRANSITION"

    # Now verified university can operate (AC-02)
    dept = client.post(
        "/api/v1/university/departments",
        json={"name": "Computer Science", "code": "CS"},
        headers={"Authorization": f"Bearer {uni_token}"},
    )
    assert dept.status_code == 201, dept.text
    assert dept.json()["name"] == "Computer Science"


def test_ac03_rejection_reason_correction_and_resubmission(
    client: TestClient,
    seeded_super_admin: User,
) -> None:
    """AC-03 & FR-INS-06: Rejection requires reason, exposes it to admin, and allows resubmit."""
    reg = client.post("/api/v1/institutions/organizations/register", json=_org_payload())
    assert reg.status_code == 201
    org_id = reg.json()["organization"]["id"]

    sa_token = _login(client, seeded_super_admin.email, "SuperSecretPassword123!")
    org_token = _login(client, "hr@horizonlabs.io", "StrongPassword123!")

    # Rejection without reason is rejected by schema validation (FR-INS-05)
    bad_reject = client.post(
        f"/api/v1/admin/institutions/ORGANIZATION/{org_id}/review",
        json={"decision": "REJECT", "reason": ""},
        headers={"Authorization": f"Bearer {sa_token}"},
    )
    assert bad_reject.status_code == 422

    # Valid rejection
    reject = client.post(
        f"/api/v1/admin/institutions/ORGANIZATION/{org_id}/review",
        json={"decision": "REJECT", "reason": "Business registration number appears incomplete."},
        headers={"Authorization": f"Bearer {sa_token}"},
    )
    assert reject.status_code == 200
    assert reject.json()["status"] == "REJECTED"

    # Org admin sees reason & cannot create mentors while rejected (FR-INS-07)
    org_me = client.get("/api/v1/organization/me", headers={"Authorization": f"Bearer {org_token}"})
    assert org_me.status_code == 200
    assert org_me.json()["status"] == "REJECTED"
    assert "incomplete" in org_me.json()["review_reason"]

    blocked_mentor = client.post(
        "/api/v1/organization/mentors",
        json={"email": "m1@horizonlabs.io", "full_name": "Mentor One"},
        headers={"Authorization": f"Bearer {org_token}"},
    )
    assert blocked_mentor.status_code == 403
    assert blocked_mentor.json()["error"]["code"] == "INSTITUTION_NOT_VERIFIED"

    # Org admin corrects info and resubmits -> transitions to PENDING_VERIFICATION (AC-03, SRS 7.2)
    resubmit = client.post(
        "/api/v1/organization/me/resubmit",
        json={"registration_no": "BUS-99402-VERIFIED"},
        headers={"Authorization": f"Bearer {org_token}"},
    )
    assert resubmit.status_code == 200
    assert resubmit.json()["status"] == "PENDING_VERIFICATION"
    assert resubmit.json()["registration_no"] == "BUS-99402-VERIFIED"
    assert resubmit.json()["review_reason"] is None

    # Cannot resubmit when already pending
    resubmit_again = client.post(
        "/api/v1/organization/me/resubmit",
        json={"name": "Horizon Software Labs"},
        headers={"Authorization": f"Bearer {org_token}"},
    )
    assert resubmit_again.status_code == 400


def test_duplicate_institution_warnings_and_global_email_uniqueness(
    client: TestClient,
    seeded_super_admin: User,
) -> None:
    """FR-INS-09 & FR-IAM-12: Verification queue flags matching name/reg_no; duplicate admin email fails cleanly."""
    r1 = client.post("/api/v1/institutions/universities/register", json=_uni_payload())
    assert r1.status_code == 201

    # Duplicate administrator email is globally rejected cleanly (FR-IAM-12)
    dup_email = client.post(
        "/api/v1/institutions/organizations/register",
        json=_org_payload(admin_email="DEAN@addistech.edu"),
    )
    assert dup_email.status_code == 409
    assert dup_email.json()["error"]["code"] == "EMAIL_ALREADY_EXISTS"

    # Duplicate university name or reg_no allowed into queue with explicit duplicate warning (FR-INS-09)
    r2 = client.post(
        "/api/v1/institutions/universities/register",
        json=_uni_payload(
            name="addis technical university",
            reg_no="UNI-2026-001",
            admin_email="otherdean@addistech.edu",
        ),
    )
    assert r2.status_code == 201
    second_id = r2.json()["university"]["id"]

    sa_token = _login(client, seeded_super_admin.email, "SuperSecretPassword123!")
    queue = client.get(
        "/api/v1/admin/institutions?institution_type=UNIVERSITY",
        headers={"Authorization": f"Bearer {sa_token}"},
    )
    assert queue.status_code == 200
    second_item = next(item for item in queue.json()["items"] if item["id"] == second_id)
    assert len(second_item["duplicate_warnings"]) == 1
    assert set(second_item["duplicate_warnings"][0]["matched_on"]) == {"name", "registration_no"}


def test_platform_admin_blocked_from_verification_and_public_registration_rate_limit(
    client: TestClient,
    seeded_super_admin: User,
) -> None:
    """OI-02 & security: Only SUPER_ADMIN verifies; public registration is IP rate limited."""
    sa_token = _login(client, seeded_super_admin.email, "SuperSecretPassword123!")
    created = client.post(
        "/api/v1/admin/users",
        json={
            "email": "platform@example.com",
            "full_name": "Platform Reviewer",
            "role": "PLATFORM_ADMIN",
        },
        headers={"Authorization": f"Bearer {sa_token}"},
    )
    assert created.status_code == 201
    act = client.post(
        "/api/v1/auth/activate",
        json={
            "email": "platform@example.com",
            "code": created.json()["activation_code"],
            "new_password": "PlatformPassword123!",
        },
    )
    assert act.status_code == 200
    p_token = _login(client, "platform@example.com", "PlatformPassword123!")

    # PLATFORM_ADMIN cannot list or review verification queue in V0 (OI-02)
    q = client.get("/api/v1/admin/institutions", headers={"Authorization": f"Bearer {p_token}"})
    assert q.status_code == 403

    # Register 10 institutions cleanly; 11th triggers 429 rate limit
    for idx in range(10):
        res = client.post(
            "/api/v1/institutions/organizations/register",
            json=_org_payload(
                name=f"Org {idx}",
                reg_no=f"REG-{idx}",
                admin_email=f"org{idx}@example.org",
            ),
        )
        assert res.status_code == 201, res.text

    blocked = client.post(
        "/api/v1/institutions/organizations/register",
        json=_org_payload(
            name="Org 10",
            reg_no="REG-10",
            admin_email="org10@example.org",
        ),
    )
    assert blocked.status_code == 429
    assert blocked.json()["error"]["code"] == "RATE_LIMIT_EXCEEDED"
