"""Stage 05 tests for eligible student enrollment, bulk upload, self-service profile, and supervisor links."""

import io

from fastapi.testclient import TestClient
from openpyxl import Workbook

from app.models.user import User
from tests.test_supervisors import _login, _setup_verified_university_with_depts


def test_ac05_student_enrollment_uniqueness_and_cross_university_isolation(
    client: TestClient,
    seeded_super_admin: User,
) -> None:
    """FR-UNI-07..10, FR-UNI-13, AC-05: Unique student_code per uni, global duplicate email error."""
    sa_token = _login(client, seeded_super_admin.email, "SuperSecretPassword123!")
    _, uni_a_token, cs_a, _ = _setup_verified_university_with_depts(
        client,
        sa_token,
        name="Uni A",
        reg_no="UNI-S05-A",
        admin_email="admin@uni-a.edu",
    )
    _, uni_b_token, cs_b, _ = _setup_verified_university_with_depts(
        client,
        sa_token,
        name="Uni B",
        reg_no="UNI-S05-B",
        admin_email="admin@uni-b.edu",
    )

    s1 = client.post(
        "/api/v1/university/students",
        json={
            "student_code": "UGR/1001/15",
            "full_name": "Bethelhem Girma",
            "email": "bethel@uni-a.edu",
            "department_id": cs_a,
            "batch": "2026",
            "phone": "+251911778899",
        },
        headers={"Authorization": f"Bearer {uni_a_token}"},
    )
    assert s1.status_code == 201, s1.text
    stu_id = s1.json()["student"]["id"]

    # Duplicate student_code within same university rejected (FR-UNI-10)
    dup_code = client.post(
        "/api/v1/university/students",
        json={
            "student_code": "ugr/1001/15",
            "full_name": "Other Student",
            "email": "other@uni-a.edu",
            "department_id": cs_a,
            "batch": "2026",
        },
        headers={"Authorization": f"Bearer {uni_a_token}"},
    )
    assert dup_code.status_code == 409
    assert dup_code.json()["error"]["code"] == "STUDENT_CODE_EXISTS"

    # AC-05: Duplicate email across platform (even different university) rejected (FR-IAM-12)
    dup_email = client.post(
        "/api/v1/university/students",
        json={
            "student_code": "UGR/2001/15",
            "full_name": "Same Email Person",
            "email": "BETHEL@uni-a.edu",
            "department_id": cs_b,
            "batch": "2026",
        },
        headers={"Authorization": f"Bearer {uni_b_token}"},
    )
    assert dup_email.status_code == 409
    assert dup_email.json()["error"]["code"] == "EMAIL_ALREADY_EXISTS"
    # Verify no account created in Uni B
    assert (
        client.get(
            "/api/v1/university/students",
            headers={"Authorization": f"Bearer {uni_b_token}"},
        ).json()["total"]
        == 0
    )

    # Cross-university edit/deactivate blocked (FR-UNI-13)
    assert (
        client.patch(
            f"/api/v1/university/students/{stu_id}",
            json={"batch": "2027"},
            headers={"Authorization": f"Bearer {uni_b_token}"},
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/api/v1/university/students/{stu_id}/deactivate",
            json={"reason": "Unauthorized"},
            headers={"Authorization": f"Bearer {uni_b_token}"},
        ).status_code
        == 403
    )

    # Admin can deactivate and reactivate own student non-destructively (Conflict C7)
    deact = client.post(
        f"/api/v1/university/students/{stu_id}/deactivate",
        json={"reason": "Graduated early"},
        headers={"Authorization": f"Bearer {uni_a_token}"},
    )
    assert deact.status_code == 200
    assert deact.json()["user_status"] == "DEACTIVATED"

    react = client.post(
        f"/api/v1/university/students/{stu_id}/reactivate",
        json={"reason": "Re-enrolled for internship"},
        headers={"Authorization": f"Bearer {uni_a_token}"},
    )
    assert react.status_code == 200
    assert react.json()["user_status"] == "PENDING_ACTIVATION"


def test_ac08_ac09_ac10_student_profile_and_supervisor_link_switching(
    client: TestClient,
    seeded_super_admin: User,
) -> None:
    """AC-08, AC-09, AC-10 & FR-SUP-01..09: Department ordering, privacy notice, switching preserves history, blocks cross-uni & inactive."""
    sa_token = _login(client, seeded_super_admin.email, "SuperSecretPassword123!")
    _, uni_a_token, cs_a, me_a = _setup_verified_university_with_depts(
        client,
        sa_token,
        name="Uni Alpha",
        reg_no="UNI-S05-1",
        admin_email="admin@alpha.edu",
    )
    _, uni_b_token, cs_b, _ = _setup_verified_university_with_depts(
        client,
        sa_token,
        name="Uni Beta",
        reg_no="UNI-S05-2",
        admin_email="admin@beta.edu",
    )

    # Register 3 supervisors in Uni A (2 active: ME dept first alphabetically, CS dept is student's own; 1 inactive)
    sup_me_res = client.post(
        "/api/v1/university/supervisors",
        json={
            "supervisor_code": "SUP-ME-1",
            "full_name": "Aaron Mechanical",
            "department_id": me_a,
            "email": "aaron@alpha.edu",
        },
        headers={"Authorization": f"Bearer {uni_a_token}"},
    )
    sup_cs_res = client.post(
        "/api/v1/university/supervisors",
        json={
            "supervisor_code": "SUP-CS-1",
            "full_name": "Zewdu Computer",
            "department_id": cs_a,
            "email": "zewdu@alpha.edu",
        },
        headers={"Authorization": f"Bearer {uni_a_token}"},
    )
    sup_pend_res = client.post(
        "/api/v1/university/supervisors",
        json={
            "supervisor_code": "SUP-PEND-1",
            "full_name": "Unactivated Supervisor",
            "department_id": cs_a,
            "email": "pending@alpha.edu",
        },
        headers={"Authorization": f"Bearer {uni_a_token}"},
    )
    sup_b_res = client.post(
        "/api/v1/university/supervisors",
        json={
            "supervisor_code": "SUP-BETA-1",
            "full_name": "Other Uni Supervisor",
            "department_id": cs_b,
            "email": "sup@beta.edu",
        },
        headers={"Authorization": f"Bearer {uni_b_token}"},
    )

    # Activate ME, CS, and Beta supervisors (leave Pending unactivated)
    for res, email in [
        (sup_me_res, "aaron@alpha.edu"),
        (sup_cs_res, "zewdu@alpha.edu"),
        (sup_b_res, "sup@beta.edu"),
    ]:
        assert (
            client.post(
                "/api/v1/auth/activate",
                json={
                    "email": email,
                    "code": res.json()["activation_code"],
                    "new_password": "Password123!",
                },
            ).status_code
            == 200
        )

    sup_me_id = str(sup_me_res.json()["supervisor"]["id"])
    sup_cs_id = str(sup_cs_res.json()["supervisor"]["id"])
    sup_pend_id = str(sup_pend_res.json()["supervisor"]["id"])
    sup_b_id = str(sup_b_res.json()["supervisor"]["id"])

    # Register & activate CS student in Uni Alpha
    stu_res = client.post(
        "/api/v1/university/students",
        json={
            "student_code": "CS-2026-09",
            "full_name": "Yonas Kebede",
            "email": "yonas@alpha.edu",
            "department_id": cs_a,
            "batch": "2026",
        },
        headers={"Authorization": f"Bearer {uni_a_token}"},
    )
    assert (
        client.post(
            "/api/v1/auth/activate",
            json={
                "email": "yonas@alpha.edu",
                "code": stu_res.json()["activation_code"],
                "new_password": "StudentPassword123!",
            },
        ).status_code
        == 200
    )
    stu_token = _login(client, "yonas@alpha.edu", "StudentPassword123!")

    # Student updates self-service profile (FR-STU-01)
    prof = client.patch(
        "/api/v1/student/me",
        json={
            "bio": "Backend systems & cloud engineering intern.",
            "skills": "Python, FastAPI, PostgreSQL, React",
            "github_url": "https://github.com/yonas",
            "linkedin_url": "https://linkedin.com/in/yonas",
        },
        headers={"Authorization": f"Bearer {stu_token}"},
    )
    assert prof.status_code == 200
    assert prof.json()["github_url"] == "https://github.com/yonas"

    # FR-SUP-02: Student's own department supervisor ("Zewdu Computer") listed FIRST before "Aaron Mechanical"
    sup_options = client.get(
        "/api/v1/student/supervisors",
        headers={"Authorization": f"Bearer {stu_token}"},
    )
    assert sup_options.status_code == 200
    opts = sup_options.json()["items"]
    assert len(opts) == 2  # pending supervisor excluded
    assert opts[0]["id"] == sup_cs_id
    assert opts[0]["is_own_department"] is True
    assert opts[1]["id"] == sup_me_id
    assert opts[1]["is_own_department"] is False

    # FR-SUP-09: Link blocked without privacy acknowledgement
    no_ack = client.post(
        "/api/v1/student/me/supervisor-link",
        json={"supervisor_id": sup_cs_id, "acknowledge_privacy_notice": False},
        headers={"Authorization": f"Bearer {stu_token}"},
    )
    assert no_ack.status_code == 422

    # AC-10: Refuses supervisor from another university & refuses unactivated supervisor
    cross_uni = client.post(
        "/api/v1/student/me/supervisor-link",
        json={"supervisor_id": sup_b_id, "acknowledge_privacy_notice": True},
        headers={"Authorization": f"Bearer {stu_token}"},
    )
    assert cross_uni.status_code == 403

    inactive_sup = client.post(
        "/api/v1/student/me/supervisor-link",
        json={"supervisor_id": sup_pend_id, "acknowledge_privacy_notice": True},
        headers={"Authorization": f"Bearer {stu_token}"},
    )
    assert inactive_sup.status_code == 400
    assert inactive_sup.json()["error"]["code"] == "SUPERVISOR_NOT_ACTIVE"

    # AC-08: Link to CS supervisor
    link1 = client.post(
        "/api/v1/student/me/supervisor-link",
        json={"supervisor_id": sup_cs_id, "acknowledge_privacy_notice": True},
        headers={"Authorization": f"Bearer {stu_token}"},
    )
    assert link1.status_code == 200
    assert link1.json()["current_supervisor_link"]["supervisor_code"] == "SUP-CS-1"

    # AC-09 & FR-SUP-03: Switch supervisor via supervisor_code -> closes old link with ended_at & opens new one
    link2 = client.post(
        "/api/v1/student/me/supervisor-link",
        json={"supervisor_code": "SUP-ME-1", "acknowledge_privacy_notice": True},
        headers={"Authorization": f"Bearer {stu_token}"},
    )
    assert link2.status_code == 200
    body = link2.json()
    assert body["current_supervisor_link"]["supervisor_id"] == sup_me_id
    history = body["supervisor_link_history"]
    assert len(history) == 2
    open_links = [item for item in history if item["ended_at"] is None]
    closed_links = [item for item in history if item["ended_at"] is not None]
    assert len(open_links) == 1
    assert open_links[0]["supervisor_id"] == sup_me_id
    assert len(closed_links) == 1
    assert closed_links[0]["supervisor_id"] == sup_cs_id
    assert closed_links[0]["end_reason"] == "Changed by student"


def test_independent_student_registration_login_profile_and_guards(
    client: TestClient,
    seeded_super_admin: User,
) -> None:
    """FR-STU-08/05/01 & FR-IAM-12: Independent signup, immediate login, self profile, and supervisor block."""
    reg = client.post(
        "/api/v1/student/register",
        json={
            "full_name": "Dawit Bekele",
            "email": "DAWIT.BEKELE@example.org",
            "password": "StrongPassword123!",
            "phone": "+251911223344",
        },
    )
    assert reg.status_code == 201, reg.text
    reg_body = reg.json()
    assert reg_body["user"]["role"] == "STUDENT"
    assert reg_body["user"]["status"] == "ACTIVE"
    assert reg_body["user"]["university_id"] is None
    assert reg_body["profile"]["account_type"] == "INDEPENDENT"
    assert reg_body["profile"]["membership_id"] is None

    # Sign in via the exact same /auth/login endpoint
    ind_token = _login(client, "dawit.bekele@example.org", "StrongPassword123!")

    # View and update independent profile cleanly
    me = client.get(
        "/api/v1/student/me",
        headers={"Authorization": f"Bearer {ind_token}"},
    )
    assert me.status_code == 200
    assert me.json()["account_type"] == "INDEPENDENT"

    updated = client.patch(
        "/api/v1/student/me",
        json={
            "bio": "Self-taught full-stack developer applying directly to tech internships.",
            "skills": "Python, TypeScript, PostgreSQL",
            "github_url": "https://github.com/dawitb",
        },
        headers={"Authorization": f"Bearer {ind_token}"},
    )
    assert updated.status_code == 200, updated.text
    assert updated.json()["github_url"] == "https://github.com/dawitb"
    assert updated.json()["skills"] == "Python, TypeScript, PostgreSQL"

    # Independent applicants do not link a university supervisor
    sup_list = client.get(
        "/api/v1/student/supervisors",
        headers={"Authorization": f"Bearer {ind_token}"},
    )
    assert sup_list.status_code == 403
    assert sup_list.json()["error"]["code"] == "INDEPENDENT_ACCOUNT_NO_SUPERVISOR"

    link_attempt = client.post(
        "/api/v1/student/me/supervisor-link",
        json={"supervisor_code": "ANY-1", "acknowledge_privacy_notice": True},
        headers={"Authorization": f"Bearer {ind_token}"},
    )
    assert link_attempt.status_code == 403
    assert link_attempt.json()["error"]["code"] == "INDEPENDENT_ACCOUNT_NO_SUPERVISOR"

    # Duplicate email rejected cleanly across both independent signup & university student enrollment (FR-IAM-12)
    dup_ind = client.post(
        "/api/v1/student/register",
        json={
            "full_name": "Duplicate User",
            "email": "dawit.bekele@example.org",
            "password": "StrongPassword123!",
        },
    )
    assert dup_ind.status_code == 409
    assert dup_ind.json()["error"]["code"] == "EMAIL_ALREADY_EXISTS"

    sa_token = _login(client, seeded_super_admin.email, "SuperSecretPassword123!")
    _, uni_token, cs_id, _ = _setup_verified_university_with_depts(
        client,
        sa_token,
        name="Independent Conflict Uni",
        reg_no="UNI-IND-1",
        admin_email="admin@conflict-uni.edu",
    )
    dup_uni_stu = client.post(
        "/api/v1/university/students",
        json={
            "student_code": "UGR/9999/16",
            "full_name": "Dawit Bekele",
            "email": "dawit.bekele@example.org",
            "department_id": cs_id,
            "batch": "2026",
        },
        headers={"Authorization": f"Bearer {uni_token}"},
    )
    assert dup_uni_stu.status_code == 409
    assert dup_uni_stu.json()["error"]["code"] == "EMAIL_ALREADY_EXISTS"


def test_fr_uni14_bulk_student_registration_csv_excel_and_row_errors(
    client: TestClient,
    seeded_super_admin: User,
) -> None:
    """FR-UNI-14: Bulk CSV & Excel upload validates duplicates, departments, missing fields row by row."""
    sa_token = _login(client, seeded_super_admin.email, "SuperSecretPassword123!")
    _, uni_token, cs_id, _ = _setup_verified_university_with_depts(
        client,
        sa_token,
        name="Bulk Tech Uni",
        reg_no="UNI-BULK-1",
        admin_email="admin@bulkuni.edu",
    )

    # Pre-seed an existing student so DB-level duplicate email and code checks also trigger
    pre_stu = client.post(
        "/api/v1/university/students",
        json={
            "student_code": "UGR/0001/18",
            "full_name": "Existing Student",
            "email": "existing@bulkuni.edu",
            "department_id": cs_id,
            "batch": "2026",
        },
        headers={"Authorization": f"Bearer {uni_token}"},
    )
    assert pre_stu.status_code == 201

    # Templates download cleanly
    tpl_csv = client.get(
        "/api/v1/university/students/bulk-template?format=csv",
        headers={"Authorization": f"Bearer {uni_token}"},
    )
    assert tpl_csv.status_code == 200
    assert "student_code,full_name,email,department,batch,phone" in tpl_csv.text

    tpl_xlsx = client.get(
        "/api/v1/university/students/bulk-template?format=xlsx",
        headers={"Authorization": f"Bearer {uni_token}"},
    )
    assert tpl_xlsx.status_code == 200

    # Mixed CSV: 2 valid rows (dept name + dept code) + 5 invalid rows
    csv_body = "\n".join(
        [
            "student_code,full_name,email,department,batch,phone",
            "UGR/1001/18,Hanna Tesfaye,hanna@bulkuni.edu,Computer Science,2026,+251911000010",
            "UGR/1002/18,Mikiyas Kebede,mikiyas@bulkuni.edu,ME,2027,",
            "UGR/1003/18,,missingname@bulkuni.edu,Computer Science,2026,",
            "UGR/1004/18,Unknown Dept User,unkdept@bulkuni.edu,Law,2026,",
            "UGR/1005/18,Infile Dup Email,HANNA@bulkuni.edu,Computer Science,2026,",
            "ugr/1001/18,Infile Dup Code,otheremail@bulkuni.edu,Computer Science,2026,",
            "UGR/0001/18,DB Dup Code,fresh@bulkuni.edu,Computer Science,2026,",
        ]
    )
    res_csv = client.post(
        "/api/v1/university/students/bulk",
        files={"file": ("cohort_2026.csv", csv_body.encode("utf-8"), "text/csv")},
        headers={"Authorization": f"Bearer {uni_token}"},
    )
    assert res_csv.status_code == 200, res_csv.text
    payload = res_csv.json()
    assert payload["total_rows"] == 7
    assert payload["created_count"] == 2
    assert payload["failed_count"] == 5

    # Verify first newly enrolled student can activate immediately and log in
    first_created = payload["created"][0]
    assert first_created["student"]["student_code"] == "UGR/1001/18"
    act = client.post(
        "/api/v1/auth/activate",
        json={
            "email": "hanna@bulkuni.edu",
            "code": first_created["activation_code"],
            "new_password": "StrongPassword123!",
        },
    )
    assert act.status_code == 200
    hanna_token = _login(client, "hanna@bulkuni.edu", "StrongPassword123!")
    assert (
        client.get(
            "/api/v1/student/me",
            headers={"Authorization": f"Bearer {hanna_token}"},
        ).json()["account_type"]
        == "INSTITUTIONAL"
    )

    err_by_row = {item["row_number"]: item for item in payload["errors"]}
    assert err_by_row[4]["field"] == "full_name"
    assert err_by_row[5]["field"] == "department"
    assert err_by_row[6]["field"] == "email"
    assert err_by_row[7]["field"] == "student_code"
    assert err_by_row[8]["field"] == "student_code"

    # Excel (.xlsx) upload works identically
    wb = Workbook()
    ws = wb.active
    ws.append(["student_code", "full_name", "email", "department", "batch", "phone"])
    ws.append(["UGR/2001/18", "Sara Solomon", "sara@bulkuni.edu", "CS", 2026, "+251922334455"])
    ws.append(["UGR/2002/18", "Existing Email", "existing@bulkuni.edu", "CS", 2026, ""])
    xlsx_buf = io.BytesIO()
    wb.save(xlsx_buf)
    wb.close()

    res_xlsx = client.post(
        "/api/v1/university/students/bulk",
        files={
            "file": (
                "cohort_2026.xlsx",
                xlsx_buf.getvalue(),
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
        },
        headers={"Authorization": f"Bearer {uni_token}"},
    )
    assert res_xlsx.status_code == 200, res_xlsx.text
    xlsx_body = res_xlsx.json()
    assert xlsx_body["total_rows"] == 2
    assert xlsx_body["created_count"] == 1
    assert xlsx_body["failed_count"] == 1
    assert xlsx_body["created"][0]["student"]["batch"] == "2026"
    assert xlsx_body["errors"][0]["field"] == "email"

    # Unsupported extension rejected cleanly
    bad_ext = client.post(
        "/api/v1/university/students/bulk",
        files={"file": ("students.txt", b"hello", "text/plain")},
        headers={"Authorization": f"Bearer {uni_token}"},
    )
    assert bad_ext.status_code == 400
    assert bad_ext.json()["error"]["code"] == "UNSUPPORTED_FILE_FORMAT"
