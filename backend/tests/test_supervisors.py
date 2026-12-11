"""Stage 05 tests for university supervisor registry, CSV/Excel exports, and deactivation link closure."""

import csv
import io

from fastapi.testclient import TestClient
from openpyxl import load_workbook

from app.models.user import User


def _login(client: TestClient, email: str, password: str) -> str:
    resp = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    return str(resp.json()["access_token"])


def _setup_verified_university_with_depts(
    client: TestClient,
    sa_token: str,
    *,
    name: str = "Addis Institute of Technology",
    reg_no: str = "UNI-STAGE05-1",
    admin_email: str = "uniadmin@ait.edu",
) -> tuple[str, str, str, str]:
    reg = client.post(
        "/api/v1/institutions/universities/register",
        json={
            "name": name,
            "country": "Ethiopia",
            "city": "Addis Ababa",
            "official_email": f"info@{admin_email.split('@')[1]}",
            "phone": "+251110009988",
            "website": "https://ait.example.edu",
            "registration_no": reg_no,
            "admin_full_name": "Uni Admin",
            "admin_position": "Registrar",
            "admin_email": admin_email,
            "admin_password": "UniPassword123!",
        },
    )
    assert reg.status_code == 201, reg.text
    uni_id = str(reg.json()["university"]["id"])
    approve = client.post(
        f"/api/v1/admin/institutions/UNIVERSITY/{uni_id}/review",
        json={"decision": "APPROVE", "reason": "Verified"},
        headers={"Authorization": f"Bearer {sa_token}"},
    )
    assert approve.status_code == 200
    uni_token = _login(client, admin_email, "UniPassword123!")
    d1 = client.post(
        "/api/v1/university/departments",
        json={"name": "Computer Science", "code": "CS"},
        headers={"Authorization": f"Bearer {uni_token}"},
    )
    d2 = client.post(
        "/api/v1/university/departments",
        json={"name": "Mechanical Engineering", "code": "ME"},
        headers={"Authorization": f"Bearer {uni_token}"},
    )
    assert d1.status_code == 201 and d2.status_code == 201
    return uni_id, uni_token, str(d1.json()["id"]), str(d2.json()["id"])


def test_ac04_supervisor_registration_and_csv_excel_export(
    client: TestClient,
    seeded_super_admin: User,
) -> None:
    """AC-04 & FR-UNI-03..05: Register supervisors cleanly -> export filtered CSV & Excel."""
    sa_token = _login(client, seeded_super_admin.email, "SuperSecretPassword123!")
    _, uni_token, cs_id, me_id = _setup_verified_university_with_depts(client, sa_token)

    s1 = client.post(
        "/api/v1/university/supervisors",
        json={
            "supervisor_code": "SUP-CS-01",
            "full_name": "Dr. Mekdes Alemu",
            "department_id": cs_id,
            "email": "mekdes@ait.edu",
            "phone": "+251911223301",
        },
        headers={"Authorization": f"Bearer {uni_token}"},
    )
    assert s1.status_code == 201, s1.text
    assert s1.json()["supervisor"]["user_status"] == "PENDING_ACTIVATION"

    s2 = client.post(
        "/api/v1/university/supervisors",
        json={
            "supervisor_code": "SUP-ME-01",
            "full_name": "Prof. Girma Tessema",
            "department_id": me_id,
            "email": "girma@ait.edu",
        },
        headers={"Authorization": f"Bearer {uni_token}"},
    )
    assert s2.status_code == 201

    # Duplicate supervisor_code within university blocked (FR-UNI-04)
    dup_code = client.post(
        "/api/v1/university/supervisors",
        json={
            "supervisor_code": "sup-cs-01",
            "full_name": "Another Person",
            "department_id": cs_id,
            "email": "other@ait.edu",
        },
        headers={"Authorization": f"Bearer {uni_token}"},
    )
    assert dup_code.status_code == 409
    assert dup_code.json()["error"]["code"] == "SUPERVISOR_CODE_EXISTS"

    # CSV export all supervisors (FR-UNI-05, AC-04)
    csv_all = client.get(
        "/api/v1/university/supervisors/export?format=csv",
        headers={"Authorization": f"Bearer {uni_token}"},
    )
    assert csv_all.status_code == 200
    assert "text/csv" in csv_all.headers["content-type"]
    rows = list(csv.reader(io.StringIO(csv_all.text)))
    assert rows[0][:4] == ["Supervisor ID", "Full Name", "Department", "E-mail"]
    assert len(rows) == 3

    # Excel export filtered by Computer Science department (FR-UNI-05)
    xlsx_cs = client.get(
        f"/api/v1/university/supervisors/export?format=xlsx&department_id={cs_id}",
        headers={"Authorization": f"Bearer {uni_token}"},
    )
    assert xlsx_cs.status_code == 200
    assert "spreadsheetml" in xlsx_cs.headers["content-type"]
    wb = load_workbook(io.BytesIO(xlsx_cs.content))
    ws = wb["Supervisors"]
    values = [[cell.value for cell in row] for row in ws.iter_rows()]
    assert len(values) == 2
    assert values[1][:4] == ["SUP-CS-01", "Dr. Mekdes Alemu", "Computer Science", "mekdes@ait.edu"]


def test_supervisor_activation_deactivation_closes_student_links_and_blocks_cross_tenant(
    client: TestClient,
    seeded_super_admin: User,
) -> None:
    """FR-UNI-11, FR-UNI-13, FR-IAM-15: Deactivating supervisor ends active student links and sessions."""
    sa_token = _login(client, seeded_super_admin.email, "SuperSecretPassword123!")
    _, uni_a_token, cs_a, _ = _setup_verified_university_with_depts(
        client,
        sa_token,
        name="Uni A",
        reg_no="REG-A",
        admin_email="admin@a.edu",
    )
    _, uni_b_token, cs_b, _ = _setup_verified_university_with_depts(
        client,
        sa_token,
        name="Uni B",
        reg_no="REG-B",
        admin_email="admin@b.edu",
    )

    sup_res = client.post(
        "/api/v1/university/supervisors",
        json={
            "supervisor_code": "SUP-A1",
            "full_name": "Supervisor One",
            "department_id": cs_a,
            "email": "sup1@a.edu",
        },
        headers={"Authorization": f"Bearer {uni_a_token}"},
    )
    sup_id = str(sup_res.json()["supervisor"]["id"])
    sup_code = sup_res.json()["activation_code"]

    # Cross-university department & cross-university supervisor mutations blocked (FR-UNI-13)
    assert (
        client.post(
            "/api/v1/university/supervisors",
            json={
                "supervisor_code": "SUP-X",
                "full_name": "Bad Dept",
                "department_id": cs_a,
                "email": "bad@b.edu",
            },
            headers={"Authorization": f"Bearer {uni_b_token}"},
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/api/v1/university/supervisors/{sup_id}/deactivate",
            json={"reason": "Cross university tamper"},
            headers={"Authorization": f"Bearer {uni_b_token}"},
        ).status_code
        == 403
    )

    # Activate supervisor & log in
    assert (
        client.post(
            "/api/v1/auth/activate",
            json={"email": "sup1@a.edu", "code": sup_code, "new_password": "SupPassword123!"},
        ).status_code
        == 200
    )
    sup_token = _login(client, "sup1@a.edu", "SupPassword123!")
    assert (
        client.get(
            "/api/v1/university/supervisors/me",
            headers={"Authorization": f"Bearer {sup_token}"},
        ).status_code
        == 200
    )

    # Enroll & activate student in Uni A, then link to Supervisor One
    stu_res = client.post(
        "/api/v1/university/students",
        json={
            "student_code": "STU-001",
            "full_name": "Abel Tesfaye",
            "email": "abel@a.edu",
            "department_id": cs_a,
            "batch": "2026",
        },
        headers={"Authorization": f"Bearer {uni_a_token}"},
    )
    assert stu_res.status_code == 201
    assert (
        client.post(
            "/api/v1/auth/activate",
            json={
                "email": "abel@a.edu",
                "code": stu_res.json()["activation_code"],
                "new_password": "StuPassword123!",
            },
        ).status_code
        == 200
    )
    stu_token = _login(client, "abel@a.edu", "StuPassword123!")
    link_res = client.post(
        "/api/v1/student/me/supervisor-link",
        json={"supervisor_id": sup_id, "acknowledge_privacy_notice": True},
        headers={"Authorization": f"Bearer {stu_token}"},
    )
    assert link_res.status_code == 200
    assert link_res.json()["current_supervisor_link"]["supervisor_id"] == sup_id

    # Deactivate supervisor -> kills live supervisor session AND closes student's active link (FR-UNI-11)
    deact = client.post(
        f"/api/v1/university/supervisors/{sup_id}/deactivate",
        json={"reason": "On sabbatical"},
        headers={"Authorization": f"Bearer {uni_a_token}"},
    )
    assert deact.status_code == 200
    assert deact.json()["closed_link_count"] == 1
    assert deact.json()["supervisor"]["user_status"] == "DEACTIVATED"

    # Supervisor session rejected immediately (FR-IAM-15)
    assert (
        client.get(
            "/api/v1/university/supervisors/me",
            headers={"Authorization": f"Bearer {sup_token}"},
        ).status_code
        == 403
    )

    # Student now has NO current supervisor, while closed link history row remains (FR-UNI-11)
    stu_me = client.get("/api/v1/student/me", headers={"Authorization": f"Bearer {stu_token}"})
    assert stu_me.status_code == 200
    assert stu_me.json()["current_supervisor_link"] is None
    assert len(stu_me.json()["supervisor_link_history"]) == 1
    assert stu_me.json()["supervisor_link_history"][0]["ended_at"] is not None

    # Inactive department rejected for Uni B supervisor creation too
    client.post(
        f"/api/v1/university/departments/{cs_b}/deactivate",
        headers={"Authorization": f"Bearer {uni_b_token}"},
    )
    assert (
        client.post(
            "/api/v1/university/supervisors",
            json={
                "supervisor_code": "SUP-B-INACT",
                "full_name": "Inactive Dept Sup",
                "department_id": cs_b,
                "email": "supb@b.edu",
            },
            headers={"Authorization": f"Bearer {uni_b_token}"},
        ).status_code
        == 400
    )
