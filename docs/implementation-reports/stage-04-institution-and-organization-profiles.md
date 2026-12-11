# Stage 04 Implementation Report — Institution and Organization Profiles (V0)

## 1. Implementation Overview

- **Stage Number & Subsystem Name**: Stage 04 — Institution and Organization Profiles
- **Implementation Objectives**:
  - Deliver public self-registration endpoints and UI (`/register`) for Universities and Host Organizations (`PENDING_VERIFICATION`) creating their first active administrator account with a self-chosen password (`FR-INS-01..04`, `FR-IAM-11`).
  - Deliver Super Admin institution verification queue (`GET /api/v1/admin/institutions`) with duplicate official-name and registration-number warnings (`FR-INS-09`), approval/rejection decisions with mandatory rejection reason and stored reviewer metadata (`FR-INS-05`, `FR-INS-10`), and Super Admin-only authorization (`OI-02`).
  - Enforce operational verification gates (`require_verified_university`, `require_verified_organization`) while allowing unverified administrators to sign in, inspect status/review notes, update details, and resubmit after rejection (`FR-INS-06`, `FR-INS-07`, `AC-01`–`AC-03`).
  - Deliver university profile management and non-destructive Department CRUD/deactivation (`FR-UNI-01`, `FR-UNI-02`), plus organization profile management and Workplace Mentor account creation, activation/reset codes, and deactivation/reactivation (`FR-ORG-01`, `FR-ORG-02`, `FR-IAM-10/13/15`).
- **Scope of Work**: Strictly **V0 ONLY** (`SRS v1.2` `v0` requirements). `FR-INS-11` (in-app verification notification) waits cleanly for Stage 12 (`notifications` table & post-commit event dispatcher); Stage 05 delivers supervisors/exports and student enrollment; `v1` audit logs/email delivery and `v2` file/logo uploads remain excluded.
- **Requirements Addressed**:
  - Functional: `FR-IAM-11`, `FR-IAM-12`, `FR-IAM-13`, `FR-IAM-15`, `FR-INS-01`–`FR-INS-10` (`FR-INS-11` hook documented for Stage 12), `FR-UNI-01`, `FR-UNI-02`, `FR-ORG-01`, `FR-ORG-02`.
  - Business Rules & Open Issues: `BR-02`, `BR-13`, `OI-01`, `OI-02`.
  - Acceptance Criteria: `AC-01`, `AC-02`, `AC-03`.

---

## 2. Completed Work

### 2.1 Backend Implementation (`backend/`)
- **Config & Enums**:
  - Added `registration_ip_rate_limit_max` (`10`) and `registration_ip_rate_limit_window_seconds` (`900`) to [`Settings`](file:///home/yoni/yinternproject%20/backend/app/core/config.py#L10-L40) and documented them in [`.env.example`](file:///home/yoni/yinternproject%20/.env.example#L32-L33).
  - Added `InstitutionStatus` (`PENDING_VERIFICATION`, `VERIFIED`, `REJECTED`), `InstitutionType` (`UNIVERSITY`, `ORGANIZATION`), and `VerificationDecision` (`APPROVE`, `REJECT`) in [`enums.py`](file:///home/yoni/yinternproject%20/backend/app/models/enums.py#L34-L55).
  - Updated [`handle_validation_error`](file:///home/yoni/yinternproject%20/backend/app/core/exceptions.py#L60-L71) to serialize Pydantic v2 `ValueError` exceptions inside `exc.errors()` cleanly via `jsonable_encoder(..., custom_encoder={Exception: str})`.
- **Models & Migration (`app/models/`, `alembic/versions/`)**:
  - Created [`University`](file:///home/yoni/yinternproject%20/backend/app/models/university.py#L13-L52), [`Organization`](file:///home/yoni/yinternproject%20/backend/app/models/organization.py#L13-L53), [`Department`](file:///home/yoni/yinternproject%20/backend/app/models/department.py#L11-L40), and [`OrganizationMentor`](file:///home/yoni/yinternproject%20/backend/app/models/organization_mentor.py#L11-L39).
  - Extended [`User`](file:///home/yoni/yinternproject%20/backend/app/models/user.py#L13-L55) with `position`, `university_id`, `organization_id`, and `ck_users_single_institution_scope` check constraint.
  - Created and verified Alembic migration `3cb4fa94aad0_add_institutions_departments_and_mentors.py`.
- **Authorization & Tenant Guards (`app/auth/`)**:
  - Added [`require_verified_university`](file:///home/yoni/yinternproject%20/backend/app/auth/dependencies.py#L106-L129) and [`require_verified_organization`](file:///home/yoni/yinternproject%20/backend/app/auth/dependencies.py#L132-L155) enforcing `VERIFIED` institution status on operational endpoints (`403 INSTITUTION_NOT_VERIFIED`).
  - Reused [`require_same_tenant`](file:///home/yoni/yinternproject%20/backend/app/auth/policies.py#L23-L36) to block cross-university department edits and cross-organization mentor mutations (`403`).
- **Repositories, Services & Routes**:
  - Created [`InstitutionRepository`](file:///home/yoni/yinternproject%20/backend/app/repositories/institution_repository.py#L22-L108), [`DepartmentRepository`](file:///home/yoni/yinternproject%20/backend/app/repositories/department_repository.py#L11-L57), and [`MentorRepository`](file:///home/yoni/yinternproject%20/backend/app/repositories/mentor_repository.py#L13-L79).
  - Created [`InstitutionService`](file:///home/yoni/yinternproject%20/backend/app/services/institution_service.py#L36-L280), [`UniversityService`](file:///home/yoni/yinternproject%20/backend/app/services/university_service.py#L20-L162), and [`OrganizationService`](file:///home/yoni/yinternproject%20/backend/app/services/organization_service.py#L44-L246).
  - Created API routers [`institutions.py`](file:///home/yoni/yinternproject%20/backend/app/api/v1/routes/institutions.py), [`admin_institutions.py`](file:///home/yoni/yinternproject%20/backend/app/api/v1/routes/admin_institutions.py), [`university.py`](file:///home/yoni/yinternproject%20/backend/app/api/v1/routes/university.py), and [`organization.py`](file:///home/yoni/yinternproject%20/backend/app/api/v1/routes/organization.py), mounted in [`router.py`](file:///home/yoni/yinternproject%20/backend/app/api/v1/router.py).

### 2.2 Frontend Implementation (`frontend/`)
- **API & Types**:
  - Extended [`apiClient.ts`](file:///home/yoni/yinternproject%20/frontend/src/services/apiClient.ts#L49-L88) with `.patch(...)` and user-friendly Pydantic validation message extraction.
  - Added Stage 04 DTOs plus `formatRoleLabel` and `formatUserStatusLabel` in [`types/api.ts`](file:///home/yoni/yinternproject%20/frontend/src/types/api.ts).
  - Added [`institutionApi.ts`](file:///home/yoni/yinternproject%20/frontend/src/features/institutions/api/institutionApi.ts), [`universityApi.ts`](file:///home/yoni/yinternproject%20/frontend/src/features/university/api/universityApi.ts), and [`organizationApi.ts`](file:///home/yoni/yinternproject%20/frontend/src/features/organization/api/organizationApi.ts).
- **UI Views & Shared Components**:
  - Extracted reusable [`CodeCopyBanner`](file:///home/yoni/yinternproject%20/frontend/src/components/ui/CodeCopyBanner.tsx) and [`InstitutionProfileSection`](file:///home/yoni/yinternproject%20/frontend/src/features/institutions/components/InstitutionProfileSection.tsx) shared across institution portals.
  - Added public [`RegisterInstitutionPage`](file:///home/yoni/yinternproject%20/frontend/src/features/institutions/pages/RegisterInstitutionPage.tsx) at `/register` using the unified Deep Sapphire & Frosted Glass layout and `PublicNavbar` (linked from `/`, `/login`, `PublicNavbar`, and `AppShell`).
  - Added [`InstitutionVerificationQueue`](file:///home/yoni/yinternproject%20/frontend/src/features/admin/components/InstitutionVerificationQueue.tsx) inside [`AdminPortalPage`](file:///home/yoni/yinternproject%20/frontend/src/features/admin/pages/AdminPortalPage.tsx) (`Super Admin` only) showing verification filters, duplicate match warnings (`FR-INS-09`), and Approve/Reject-with-reason forms.
  - Delivered [`UniversityPortalPage`](file:///home/yoni/yinternproject%20/frontend/src/features/university/pages/UniversityPortalPage.tsx) (`/university`) for profile editing, resubmission, and verified Department CRUD/deactivation.
  - Delivered [`OrganizationPortalPage`](file:///home/yoni/yinternproject%20/frontend/src/features/organization/pages/OrganizationPortalPage.tsx) (`/organization`) for profile editing, resubmission, Workplace Mentor CRUD, one-time activation/reset code banners, and deactivation/reactivation, plus read-only self profile view for `WORKPLACE_MENTOR`.

---

## 3. Database Changes

- **Migration**: `backend/alembic/versions/3cb4fa94aad0_add_institutions_departments_and_mentors.py` (revises `124ec663a091`).
- **Tables & Constraints Added**:
  1. `universities`: `id`, `name`, `country`, `city`, `official_email` (`ck_universities_official_email_lowercase`), `phone`, `website`, `registration_no`, `description`, `status`, `submitted_at`, `reviewed_by` (FK `users.id` ON DELETE SET NULL), `reviewed_at`, `review_reason`, `created_at`, `updated_at`, plus indexes on `status`, `lower(name)`, and `lower(registration_no)`.
  2. `organizations`: matching columns and lowercase/search indexes plus optional `industry`.
  3. `departments`: `id`, `university_id` (FK `universities.id` ON DELETE RESTRICT), `name`, `code`, `is_active`, `created_by`, `updated_by`, `created_at`, `updated_at`, plus unique index `uq_departments_university_lower_name (university_id, lower(name))`.
  4. `organization_mentors`: `id`, `user_id` (UNIQUE FK `users.id` ON DELETE RESTRICT), `organization_id` (FK `organizations.id` ON DELETE RESTRICT), `full_name`, `job_title`, `phone`, `created_by`, `updated_by`, `created_at`, `updated_at`.
  5. `users` updates: added nullable `position`, `university_id` (FK `universities.id`), `organization_id` (FK `organizations.id`), indexes, and `ck_users_single_institution_scope`.

---

## 4. API Documentation

| Method | Path | Auth & Role | Success Response | Key Rules / Errors |
|---|---|---|---|---|
| `POST` | `/api/v1/institutions/universities/register` | Public (IP rate-limited) | `201` `{university, admin_user}` | `409 EMAIL_ALREADY_EXISTS`, `429 RATE_LIMIT_EXCEEDED` |
| `POST` | `/api/v1/institutions/organizations/register` | Public (IP rate-limited) | `201` `{organization, admin_user}` | `409 EMAIL_ALREADY_EXISTS`, `429 RATE_LIMIT_EXCEEDED` |
| `GET` | `/api/v1/admin/institutions` | `SUPER_ADMIN` | `200` `InstitutionVerificationListResponse` | `403` for `PLATFORM_ADMIN` & others; includes `duplicate_warnings` |
| `POST` | `/api/v1/admin/institutions/{institution_type}/{institution_id}/review` | `SUPER_ADMIN` | `200` `InstitutionVerificationItem` | `PENDING_VERIFICATION` only; reason required on `REJECT` |
| `GET` | `/api/v1/university/me` | `UNIVERSITY_ADMIN` | `200` `UniversityPublic` | Own university only |
| `PATCH` | `/api/v1/university/me` | `UNIVERSITY_ADMIN` | `200` `UniversityPublic` | Allowed in all verification states |
| `POST` | `/api/v1/university/me/resubmit` | `UNIVERSITY_ADMIN` | `200` `UniversityPublic` | Only `REJECTED` -> `PENDING_VERIFICATION` |
| `GET` | `/api/v1/university/departments` | `UNIVERSITY_ADMIN` | `200` `DepartmentListResponse` | Strictly own university |
| `POST` | `/api/v1/university/departments` | `UNIVERSITY_ADMIN` (`VERIFIED`) | `201` `DepartmentPublic` | `403 INSTITUTION_NOT_VERIFIED`, `409` dup name |
| `PATCH` | `/api/v1/university/departments/{department_id}` | `UNIVERSITY_ADMIN` (`VERIFIED`) | `200` `DepartmentPublic` | `403` cross-university |
| `POST` | `/api/v1/university/departments/{department_id}/deactivate` | `UNIVERSITY_ADMIN` (`VERIFIED`) | `200` `DepartmentPublic` | Non-destructive deactivate (`403` cross-university) |
| `POST` | `/api/v1/university/departments/{department_id}/reactivate` | `UNIVERSITY_ADMIN` (`VERIFIED`) | `200` `DepartmentPublic` | Restores `is_active = true` |
| `GET` | `/api/v1/organization/me` | `ORGANIZATION_ADMIN` | `200` `OrganizationPublic` | Own organization only |
| `PATCH` | `/api/v1/organization/me` | `ORGANIZATION_ADMIN` | `200` `OrganizationPublic` | Allowed in all verification states |
| `POST` | `/api/v1/organization/me/resubmit` | `ORGANIZATION_ADMIN` | `200` `OrganizationPublic` | Only `REJECTED` -> `PENDING_VERIFICATION` |
| `GET` | `/api/v1/organization/mentors/me` | `WORKPLACE_MENTOR` | `200` `MentorPublic` | Own profile read-only |
| `GET` | `/api/v1/organization/mentors` | `ORGANIZATION_ADMIN` | `200` `MentorListResponse` | Strictly own organization |
| `POST` | `/api/v1/organization/mentors` | `ORGANIZATION_ADMIN` (`VERIFIED`) | `201` `MentorCreateResponse` | `403` unverified, `409` global duplicate email |
| `PATCH` | `/api/v1/organization/mentors/{mentor_id}` | `ORGANIZATION_ADMIN` (`VERIFIED`) | `200` `MentorPublic` | `403` cross-organization |
| `POST` | `/api/v1/organization/mentors/{mentor_id}/regenerate-activation-code` | `ORGANIZATION_ADMIN` (`VERIFIED`) | `200` `CodeIssueResponse` | Only `PENDING_ACTIVATION` |
| `POST` | `/api/v1/organization/mentors/{mentor_id}/issue-reset-code` | `ORGANIZATION_ADMIN` (`VERIFIED`) | `200` `CodeIssueResponse` | Only `ACTIVE` mentors |
| `POST` | `/api/v1/organization/mentors/{mentor_id}/deactivate` | `ORGANIZATION_ADMIN` (`VERIFIED`) | `200` `MentorPublic` | Reason required; revokes live sessions |
| `POST` | `/api/v1/organization/mentors/{mentor_id}/reactivate` | `ORGANIZATION_ADMIN` (`VERIFIED`) | `200` `MentorPublic` | Restores status with reason |

---

## 5. Testing Results

All checks ran **after the final code edits**:

| Check | Scope / Environment | Result | Details |
|---|---|---|---|
| `alembic check` & `alembic current` | Host `.venv` (`5433`) & Docker `backend` | **Passed** | Head `3cb4fa94aad0`; `No new upgrade operations detected.` |
| `backend/.venv/bin/pytest` | 30 tests against `internship_platform_test` | **30 Passed, 0 Failed** | `24.39s`; includes `test_institutions.py`, `test_university.py`, `test_organization_mentors.py` (`AC-01`–`AC-03`, cross-tenant `403`, rate limit `429`). |
| `docker compose exec -T backend pytest` | 30 tests inside Docker `backend` | **30 Passed, 0 Failed** | `24.56s`. |
| `cd frontend && npm run typecheck && npm run build` | Node v20 strict `tsc` + Vite | **Passed** | `0` TS errors; `80 modules transformed` in `3.40s`. |
| Live Docker Compose & HTTP checks | `postgres`, `backend`, `frontend` (`healthy`) | **Passed** | `GET` `/`, `/login`, `/activate`, `/reset-password`, `/register`, `/status`, `/api/v1/health` all `200`. |
| Headless Chrome Responsive & E2E checks | Public matrix (`320`–`1440px` × 6 routes) + `/admin`, `/university`, `/organization` (`1440px`, `390px`) | **Passed** | `0px` horizontal overflow across all 36 public checks and 6 portal checks; E2E verified verification queue, duplicate warning, approval, department creation, and mentor creation; temporary E2E DB rows removed afterwards. |

---

## 6. Requirements Traceability

| Requirement | Status | Evidence |
|---|---|---|
| `FR-INS-01`–`FR-INS-04`, `FR-IAM-11` | **Implemented & tested** | `/institutions/*/register`, `RegisterInstitutionPage`, `test_ac01_ac02_university_registration_gate_and_super_admin_approval`. |
| `FR-INS-05`–`FR-INS-10`, `AC-01`–`AC-03`, `OI-02` | **Implemented & tested** | `admin_institutions.py`, `InstitutionVerificationQueue`, `test_ac03_rejection_reason_correction_and_resubmission`, `test_duplicate_institution_warnings_and_global_email_uniqueness`, `test_platform_admin_blocked_from_verification_and_public_registration_rate_limit`. |
| `FR-INS-11` | **Deferred cleanly to Stage 12** | Post-commit event hook comment placed in `InstitutionService.review_institution` until `notifications` table is added in Stage 12. |
| `FR-UNI-01`, `FR-UNI-02` | **Implemented & tested** | `university.py`, `UniversityPortalPage`, `test_department_crud_deactivation_and_duplicate_checks`, `test_cross_university_and_role_isolation_blocked`. |
| `FR-ORG-01`, `FR-ORG-02`, `FR-IAM-10/13/15` | **Implemented & tested** | `organization.py`, `OrganizationPortalPage`, `test_mentor_creation_activation_reset_and_immediate_deactivation`, `test_cross_organization_isolation_and_global_duplicate_email`. |

---

## 7. Git & Next Stage

- **Branch**: `feature/stage-04-institution-and-organization-profiles` (branched from `develop` after merging Stage 03 `807e883`).
- **Next Implementation Stage**: **Stage 05 — Student Records & Institution Enrollment** (`feature/stage-05-student-records-and-enrollment` after Stage 04 review and merge into `develop`): university supervisor registry & CSV/Excel export (`FR-UNI-03..05`), eligible student enrollment (`FR-UNI-07..10`), and student profile + append-only supervisor links (`FR-SUP-01..09`, `FR-STU-01/05`).
