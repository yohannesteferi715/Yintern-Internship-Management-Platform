# Stage 03 Implementation Report — Authentication, Accounts & Authorization (V0)

## 1. Implementation Overview

- **Stage Number & Subsystem Name**: Stage 03 — Authentication, Accounts and Authorization
- **Implementation Objectives**:
  - Implement V0 identity persistence (`users`, `activation_codes`, `user_sessions`), Argon2id password hashing, and keyed HMAC-SHA256 one-time `XXXX-XXXX` activation/reset codes.
  - Deliver email/password authentication, account activation, admin-issued password reset codes, rate limiting/lockout, and immediate session revocation on deactivation or suspension.
  - Establish backend-enforced RBAC and record-ownership/tenant policy boundaries.
  - Deliver the seeded Super Admin CLI procedure and Super Admin administrator lifecycle endpoints (`PENDING_ACTIVATION`, `ACTIVE`, `DEACTIVATED`, `SUSPENDED`) while protecting the last active Super Admin.
  - Deliver the React + TypeScript authentication UI, session/route manager, role-based portal routing, and Super Admin administrator management screen.
- **Scope of Work**: Strictly **V0 ONLY** (`SRS v1.2` Sections `4.1` and `4.3` tagged `v0`). Non-V0 items mentioned in the Roadmap or Architecture (`v1` audit logs, `v1` `account_status_history` table, `v1` email delivery / email password reset, `v1` platform settings UI, `v3` activation links) were explicitly excluded and documented below.
- **Requirements Addressed**:
  - Functional: `FR-IAM-01`–`FR-IAM-10`, `FR-IAM-12`–`FR-IAM-15`, `FR-ADM-01`–`FR-ADM-06` (`FR-IAM-11` institution self-registration is Stage 04).
  - Non-Functional & Business Rules: `NFR-SEC-01`, `NFR-SEC-03`, `NFR-REC-01`, `BR-03`, `BR-12`, `BR-13`.
  - Acceptance Criteria: `AC-06`, `AC-07`, `AC-16`, `AC-17`.

---

## 2. Completed Work

### 2.1 Backend Implementation (`backend/`)
- **Dependencies & Config**:
  - Added `argon2-cffi>=23.1.0,<26.0.0` (Argon2id per `FR-IAM-02`) and `email-validator>=2.2.0,<3.0.0` to `backend/requirements.txt`.
  - Extended `app/core/config.py` (`Settings`) with `session_token_hmac_secret`, `activation_code_ttl_days` (`7`), `activation_code_max_attempts` (`5`), IP rate-limit windows (`activation_ip_rate_limit_*`, `login_ip_rate_limit_*`), `login_max_failed_attempts` (`5`), `login_lockout_minutes` (`15`), `session_ttl_hours` (`24`), and `seed_super_admin_*` env settings. Added staging/production secret validation for `session_token_hmac_secret`.
- **Crypto & Rate Limiting (`app/core/`)**:
  - `security.py`: Argon2id hashing/verification (`hash_password`, `verify_password`), CSPRNG 8-char `XXXX-XXXX` generator excluding `0/O/1/I/L` (`CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"`), input normalization, constant-time keyed HMAC-SHA256 bound to `(user_id, purpose, normalized_code)`, and opaque session token generator/HMAC hasher.
  - `rate_limit.py`: Thread-safe `SlidingWindowRateLimiter` keyed by endpoint scope and client IP (`X-Forwarded-For` / socket peer).
- **Models & Migration (`app/models/`, `alembic/versions/`)**:
  - `enums.py`: `UserRole` (7 roles), `UserStatus` (`PENDING_ACTIVATION`, `ACTIVE`, `DEACTIVATED`, `SUSPENDED`), `CodePurpose` (`ACTIVATION`, `RESET`).
  - `user.py`, `activation_code.py`, `user_session.py`, and Alembic revision `124ec663a091_add_iam_users_activation_codes_sessions.py`.
- **Repositories (`app/repositories/`)**:
  - `user_repository.py`: Case-insensitive email lookup/normalization, row locking (`for_update`), paginated administrator listing, and row-locked `count_active_super_admins`.
  - `activation_code_repository.py`: Active code lookup (`used_at IS NULL AND invalidated_at IS NULL`) and `invalidate_open_codes_for_user`.
  - `session_repository.py`: Session creation, lookup by token HMAC, single revocation, and bulk revocation (`revoke_all_for_user`).
- **Authentication & RBAC Boundary (`app/auth/`)**:
  - `dependencies.py`: `get_current_principal`, `get_current_user`, and `require_roles(*roles)` enforcing valid unexpired/unrevoked session + `UserStatus.ACTIVE` check on every protected request (`401`/`403`).
  - `policies.py`: `require_owner_or_super_admin` and `require_same_tenant` deny-by-default resource scope helpers ready for Stages 04–11.
- **Services & CLI (`app/services/`, `app/cli/`)**:
  - `activation_code_service.py`: One-time code issuance (invalidating earlier open codes), constant-time verification, 5-attempt lockout persisted via explicit DB commit before raising generic error (`GENERIC_CODE_ERROR`).
  - `auth_service.py`: Login (with timing equalizer on missing emails, IP rate limit, per-account temporary lockout), logout, account activation (`PENDING_ACTIVATION` -> `ACTIVE`), and password reset via code (`ACTIVE` -> new password + revokes all live sessions).
  - `admin_service.py`: Super Admin registration of administrators (`PLATFORM_ADMIN` / `SUPER_ADMIN`), activation code regeneration, reset code issuance, and status updates (`SUSPEND`, `DEACTIVATE`, `REACTIVATE`) with mandatory reason, last-Super-Admin lock protection, and immediate session revocation.
  - `cli/seed_super_admin.py`: Idempotent `python -m app.cli.seed_super_admin` (plus `--reset-password` operational recovery per `OI-16`).
- **Schemas & Routes (`app/schemas/`, `app/api/v1/routes/`)**:
  - `schemas/auth.py`, `schemas/admin.py`, `routes/auth.py`, `routes/admin_users.py`, mounted in `api/v1/router.py`.

### 2.2 Frontend Implementation (`frontend/`)
- **API & Auth State**:
  - `src/types/api.ts`: Strict TypeScript interfaces for user/auth/admin DTOs and `getPortalPathForRole(role)`.
  - `src/services/apiClient.ts`: Bearer token injection (`configureApiAuth`), JSON error parsing, automatic local session clearing on `401` / `ACCOUNT_INACTIVE`, and `post` helper.
  - `src/features/auth/api/authApi.ts` and `src/features/auth/context/AuthContext.tsx` (`sessionStorage` token, startup `/auth/me` hydration, `signIn`, `signOut`).
- **Authentication & Portal Views**:
  - Brand Assets (`src/assets/`): `Campus Collaboration at Golden Hour.png` (auth background) and `Yintren Graduation Mark.png` (logo across auth cards and portal header).
  - `src/features/auth/components/AuthGlassLayout.tsx` & `PasswordInput.tsx`: Glassmorphism auth stage modeled after the Figma reference (`backdrop-filter: blur`, translucent glass card, white rounded inputs, password show/hide toggle, deep-navy submit button).
  - `src/features/auth/pages/LoginPage.tsx`: Email/password login + automatic portal redirect + `"Forgot Password?"` mapped to V0 `/reset-password` and `"Activate your account"` mapped to `/activate`.
  - `src/features/auth/pages/ActivateAccountPage.tsx`: Unified activation (`/activate`) and code-based password reset (`/reset-password`) UI using the shared glassmorphism layout.
  - `src/features/admin/api/adminApi.ts` & `src/features/admin/pages/AdminPortalPage.tsx`: Super Admin administrator table (search/status filter), registration form, one-time Copy banner (`FR-IAM-10`), Regenerate Code, Issue Reset Code, Suspend/Deactivate/Reactivate with required reason prompt, plus read-only portal view for `PLATFORM_ADMIN` (`OI-02`).
  - `src/features/portals/pages/PortalShellPages.tsx`: Authenticated landing views for `/university`, `/organization`, and `/student` portals.
  - `src/components/layout/AppShell.tsx` (with Yintren logo badge), `src/routes/ProtectedRoute.tsx`, `src/routes/AppRouter.tsx` (full-bleed auth routes outside `AppShell`, authenticated/status routes inside `AppShell`).

---

## 3. Architecture

- **Components Created**: IAM domain layer (`app/auth`, `app/core/security`, `app/core/rate_limit`, `app/models/{user,activation_code,user_session,enums}`, `app/repositories/{user,activation_code,session}_repository`, `app/services/{auth,admin,activation_code}_service`, `app/api/v1/routes/{auth,admin_users}`), Super Admin seed CLI, and Frontend Auth/Admin modules.
- **Internal Module Communication**: Thin FastAPI routes invoke services within the modular monolith; services coordinate repositories inside single DB transactions.
- **External Subsystem Communication**: Frontend React SPA communicates over `/api/v1/auth/*` and `/api/v1/admin/*` REST JSON endpoints (`Bearer` token header). No SMTP/email provider in V0 (`FR-NOT-03`).
- **Architectural Decisions**:
  - **Opaque DB-Backed Sessions**: Chose high-entropy opaque bearer tokens stored as HMAC-SHA256 hashes in `user_sessions` and checked alongside `users.status == ACTIVE` on every protected request, guaranteeing instant session invalidation upon deactivation, suspension, logout, or password reset (`FR-IAM-15`, `AC-17`) and supporting Swagger UI (`/docs`) cleanly.
  - **Explicit Commit on Failed Verification**: Failed login and failed code attempts commit `failed_attempts`/`locked_at`/`login_locked_until` before raising HTTP `400`/`401` so request-scoped rollback handlers do not erase brute-force lockout counters.
  - **Non-V0 Exclusions Reported**:
    - `FR-AUD-01..04` (`audit_logs` table) and `FR-ADM-07` (`account_status_history` table) from SRS/Architecture Diagrams 3 & 9 are **`v1`** — intentionally **not** built in V0 (`FR-ADM-06` stores current status + `status_changed_by`, `status_changed_at`, `status_reason` directly on `users`).
    - `FR-IAM-16` & `FR-NOT-04` (email password reset & email adapter) are **`v1`** — intentionally **not** built in V0.
    - `FR-ADM-08` (platform settings UI) is **`v1`** — settings remain environment-driven in V0.
    - `FR-IAM-17` (long activation links) is **`v3`** — V0 uses `XXXX-XXXX` codes (`FR-IAM-06`).
  - **Figma Login Reference Discrepancies & Adaptations**:
    - **Removed OAuth / Social Login Buttons (Google, GitHub, Facebook) & `"or continue with"`**: Excluded because SRS Section 2.5 forbids external/paid auth services, `FR-IAM-01` specifies email/password only, and the backend exposes no OAuth endpoints.
    - **Adapted `"Forgot Password?"`**: Wired to `/reset-password` (V0 admin-issued reset code flow per `FR-IAM-13`) instead of self-service email reset (`FR-IAM-16`, `v1`).
    - **Adapted `"Don't have an account yet? Register for free"`**: Replaced with `"Registered by an administrator? Activate your account"` -> `/activate`, because student self-registration is `v2` (`FR-STU-08`) and public institution self-registration (`FR-INS-01`) belongs to Stage 04 (not yet implemented).

---

## 4. Database Changes

- **Migration**: `backend/alembic/versions/124ec663a091_add_iam_users_activation_codes_sessions.py` (revises `bcef02be83c8`).
- **Tables Created**:
  1. `users`:
     - `id` (`UUID` PK), `email` (`VARCHAR(320)` NOT NULL, UNIQUE `uq_users_email`), `full_name` (`VARCHAR(255)` NOT NULL), `password_hash` (`VARCHAR(512)` NULL), `role` (`VARCHAR(50)` NOT NULL), `status` (`VARCHAR(32)` NOT NULL), `status_changed_by` (`UUID` FK `users.id` ON DELETE SET NULL), `status_changed_at` (`TIMESTAMPTZ` NULL), `status_reason` (`TEXT` NULL), `created_by` (`UUID` FK `users.id` ON DELETE SET NULL), `failed_login_attempts` (`INTEGER` NOT NULL DEFAULT `0`), `login_locked_until` (`TIMESTAMPTZ` NULL), `last_login_at` (`TIMESTAMPTZ` NULL), `created_at` (`TIMESTAMPTZ`), `updated_at` (`TIMESTAMPTZ`).
     - Constraints & Indexes: `ck_users_email_lowercase` (`email = lower(email)`), `ck_users_failed_login_attempts_non_negative`, `ix_users_role_status (role, status)`.
  2. `activation_codes`:
     - `id` (`UUID` PK), `user_id` (`UUID` FK `users.id` ON DELETE RESTRICT NOT NULL, indexed), `purpose` (`VARCHAR(32)` NOT NULL), `code_hmac` (`VARCHAR(64)` NOT NULL), `expires_at` (`TIMESTAMPTZ` NOT NULL), `used_at` (`TIMESTAMPTZ` NULL), `invalidated_at` (`TIMESTAMPTZ` NULL), `locked_at` (`TIMESTAMPTZ` NULL), `failed_attempts` (`INTEGER` NOT NULL DEFAULT `0`), `created_by` (`UUID` FK `users.id` ON DELETE SET NULL), `created_at`, `updated_at`.
     - Constraints & Indexes: `ck_activation_codes_failed_attempts_non_negative`, partial unique index `uq_activation_codes_active_user_purpose` on `(user_id, purpose) WHERE used_at IS NULL AND invalidated_at IS NULL`.
  3. `user_sessions`:
     - `id` (`UUID` PK), `user_id` (`UUID` FK `users.id` ON DELETE RESTRICT NOT NULL, indexed), `token_hash` (`VARCHAR(64)` NOT NULL, UNIQUE `uq_user_sessions_token_hash`), `expires_at` (`TIMESTAMPTZ` NOT NULL), `revoked_at` (`TIMESTAMPTZ` NULL), `ip_address` (`VARCHAR(64)` NULL), `user_agent` (`VARCHAR(512)` NULL), `created_at`, `updated_at`.

---

## 5. API Documentation

| Method | Path | Auth & Role | Request | Success Response | Error Cases |
|---|---|---|---|---|---|
| `POST` | `/api/v1/auth/login` | Public (IP rate-limited) | `{email, password}` | `200` `{access_token, token_type, expires_at, user}` | `401` invalid credentials; `403` inactive account; `429` rate limit / lockout |
| `POST` | `/api/v1/auth/logout` | Active Bearer session | None | `200` `{message}` | `401` invalid/expired session; `403` inactive user |
| `GET` | `/api/v1/auth/me` | Active Bearer session | None | `200` `UserPublic` | `401` invalid/expired session; `403` inactive user |
| `POST` | `/api/v1/auth/activate` | Public (IP rate-limited) | `{email, code, new_password}` | `200` `UserPublic` (`ACTIVE`) | `400` generic message (`GENERIC_CODE_ERROR`); `422` schema; `429` IP rate limit |
| `POST` | `/api/v1/auth/reset-password` | Public (IP rate-limited) | `{email, code, new_password}` | `200` `{message}` | `400` generic message (`GENERIC_CODE_ERROR`); `422` schema; `429` IP rate limit |
| `GET` | `/api/v1/admin/overview` | `SUPER_ADMIN`, `PLATFORM_ADMIN` | None | `200` `{message, caller_role, can_manage_administrators, note}` | `401` unauth; `403` other roles / inactive |
| `GET` | `/api/v1/admin/users` | `SUPER_ADMIN` | Query `status`, `search`, `page`, `page_size` | `200` `{items, total, page, page_size}` | `401` unauth; `403` non-Super Admin |
| `POST` | `/api/v1/admin/users` | `SUPER_ADMIN` | `{email, full_name, role}` | `201` `{user, activation_code, expires_at}` | `401`, `403`, `409` duplicate email |
| `POST` | `/api/v1/admin/users/{user_id}/regenerate-activation-code` | `SUPER_ADMIN` | None | `200` `{user_id, purpose, code, expires_at}` | `400` already active; `404` missing; `401`/`403` |
| `POST` | `/api/v1/admin/users/{user_id}/issue-reset-code` | `SUPER_ADMIN` | None | `200` `{user_id, purpose, code, expires_at}` | `400` not active; `404` missing; `401`/`403` |
| `POST` | `/api/v1/admin/users/{user_id}/status` | `SUPER_ADMIN` | `{action: SUSPEND\|DEACTIVATE\|REACTIVATE, reason}` | `200` `UserPublic` | `400` invalid transition or last Super Admin; `404`; `401`/`403` |

---

## 6. Security

- **Password Storage**: Salted Argon2id via `argon2-cffi` (`$argon2id$`); plaintext passwords are never stored or logged (`FR-IAM-02`, `NFR-SEC-03`).
- **Activation / Reset Codes**: CSPRNG `XXXX-XXXX` without `0/O/1/I/L`; stored solely as keyed `HMAC-SHA256` bound to `(user_id, purpose)`; single-use, 7-day expiry, locked after 5 wrong attempts, IP rate-limited, uniform generic failure response (`FR-IAM-06`–`FR-IAM-10`).
- **Session & Status Enforcement**: Bearer token stored as keyed `HMAC-SHA256` in `user_sessions`; every protected route verifies user `status == ACTIVE` and unrevoked unexpired session, immediately refusing deactivated/suspended live sessions (`FR-IAM-15`, `AC-17`).
- **Role Isolation**: `require_roles` enforces backend RBAC (`401` unauthenticated, `403` unauthorized). `PLATFORM_ADMIN` is restricted to read-only overview in V0 (`OI-02`).
- **Remaining Risks / Considerations**:
  - In-process `SlidingWindowRateLimiter` protects single-worker deployments cleanly (`NFR-PRT-01` / free-tier single instance); multi-worker horizontal scaling in future production phases should back IP rate limiting in PostgreSQL or shared cache.
  - Token storage in browser `sessionStorage` aligns with SPA + Bearer Swagger auth; XSS prevention relies on React escaping and future Stage 14 CSP hardening.

---

## 7. Testing Results

All checks ran **after the final Stage 03 code edits**:

| Test / Check | Environment | Result | Details |
|---|---|---|---|
| Alembic migration roundtrip (`bcef02be83c8` <-> `124ec663a091`) | Host `.venv` -> Docker PG (`5433`) & inside Docker `backend` | **Passed** | Clean upgrade, downgrade, re-upgrade; head `124ec663a091`. |
| `seed_super_admin` CLI | Host `.venv` & inside Docker `backend` | **Passed** | Created `superadmin@example.com` (`f58cc3b7-e56a-4748-af34-895382f160f6`) and confirmed idempotent repeat run. |
| `backend/.venv/bin/pytest` (22 tests across `test_security.py`, `test_auth.py`, `test_admin_users.py`, `test_health.py`) | Host `.venv` -> `internship_platform_test` (`5433`) | **22 Passed, 0 Failed** | `8.92s`; covers Argon2id, code alphabet/HMAC, `AC-06`, `AC-07`, `AC-16`, `AC-17`, IP rate limits, login lockout, password reset session revocation, duplicate email, RBAC `401`/`403`. |
| `docker compose exec -T backend pytest` | Inside Docker `backend` container -> `postgres:5432/internship_platform_test` | **22 Passed, 0 Failed** | `8.77s`. |
| `cd frontend && npm run typecheck && npm run build` | Host Node v20 | **Passed** | `0` TS errors; `60 modules transformed` in `3.14s` (including bundled logo & background assets). |
| Live Docker Compose stack & HTTP proxy smoke test | `postgres`, `backend`, `frontend` (`healthy`) | **Passed** | `/login` (`200`), `/activate` (`200`), `/reset-password` (`200`), `/api/v1/health` via proxy (`200`), `POST /api/v1/auth/login` (`200`), `GET /auth/me` (`200`), `GET /admin/overview` (`200`), `GET /admin/users` (`200`), `POST /auth/logout` (`200`), post-logout `GET /auth/me` (`401`). |

- **Unexecuted Tests**: Browser-driven Playwright/DOM E2E tests (deferred to Stage 14 / interactive E2E regression; REST + Vite proxy integration and TypeScript compilation verified).
- **Known Bugs**: None observed.

---

## 8. Git Information

- **Branch Name**: `feature/stage-03-authentication-and-authorization` (created from `develop` merge `94b8391`).
- **Incremental Commits on Branch**:
  - `9f211ed` — `chore(iam): add argon2-cffi, email-validator, and Stage 03 IAM configuration`
  - `370901b` — `feat(db): add IAM ORM models and Alembic migration for users, activation codes, and sessions`
  - `98dd9ab` — `feat(iam): add crypto helpers, IP rate limiter, IAM repositories, and RBAC dependencies`
  - `98d8eea` — `feat(iam): add auth/admin schemas, services, Super Admin CLI seed, and API routes`
  - `376eade` — `test(iam): add Stage 03 unit, integration, RBAC, rate-limit, and acceptance tests`
  - `9d984b8` — `feat(frontend): add authentication UI, session/route manager, and Super Admin portal`
  - `34e070a` — `docs(stage-03): update README and add Stage 03 implementation report`
  - *(Plus commits adding brand assets, Figma glassmorphism auth styling, and this updated report.)*
- **Merge Status**: **Not merged** into `develop` or `main` (awaiting explicit approval).

---

## 9. Requirements Traceability

| Requirement | Status | Evidence |
|---|---|---|
| `FR-IAM-01` | **Implemented and tested** | `POST /auth/login`, `LoginPage`, `getPortalPathForRole`, `test_activation_lifecycle_and_single_use_enforcement`. |
| `FR-IAM-02` | **Implemented and tested** | Argon2id in `security.py`, `test_argon2id_password_hashing_and_verification`. |
| `FR-IAM-03` / `FR-IAM-04` | **Implemented and tested** | `require_roles`, `policies.py`, `test_rbac_blocks_non_super_admin_from_admin_management`. |
| `FR-IAM-05`–`FR-IAM-10` | **Implemented and tested** | `ActivationCode`, `security.py`, `ActivationCodeService`, `AdminPortalPage` Copy/Regenerate, `test_security.py`, `test_auth.py` (`AC-06`, `AC-07`). |
| `FR-IAM-11` | **Not applicable yet (Stage 04)** | Institution self-registration arrives in Stage 04. |
| `FR-IAM-12` / `BR-13` | **Implemented and tested** | Normalized lowercase email + unique constraint + `test_duplicate_email_rejected_case_insensitively`. |
| `FR-IAM-13` | **Implemented and tested** | `issue-reset-code`, `/auth/reset-password`, `ActivateAccountPage` reset mode, `test_password_reset_code_updates_password_and_revokes_sessions`. |
| `FR-IAM-14` | **Implemented and tested** | IP rate limit + `failed_login_attempts`/`login_locked_until`, `test_login_rate_limiting_and_temporary_lockout`. |
| `FR-IAM-15` / `AC-17` | **Implemented and tested** | `get_current_principal` status check + session revocation, `test_deactivated_admin_session_refused_immediately_and_reactivated`. |
| `FR-ADM-01`–`FR-ADM-06`, `AC-16` | **Implemented and tested** | `seed_super_admin.py`, `AdminService`, `test_admin_users.py`. |
| `FR-IAM-16`, `FR-ADM-07`, `FR-ADM-08`, `AC-19` | **Excluded (v1)** | Deferred per V0-only rule. |
| `FR-IAM-17` | **Excluded (v3)** | Deferred per V0-only rule. |

---

## 10. Outstanding Issues & Dependencies

- **Stage 04 Dependency**: Institution self-registration (`FR-INS-01..11`, `FR-IAM-11`) and scoped institution/organization admin activation/reset code issuance will build directly on `User`, `ActivationCodeService`, and `require_roles` delivered here.
- **Open Issue `OI-02`**: `PLATFORM_ADMIN` accounts currently see a read-only portal overview in V0; further duties remain deferred to `v1` unless explicitly specified before then.

---

## 11. Completion Assessment

**Stage 03 is complete and ready for project-owner review.**

Evidence:
- All Stage 03 V0 requirements implemented across backend, PostgreSQL schema/migration, Super Admin CLI, and frontend UI without adding `v1`/`v2`/`v3` scope.
- `22/22` pytest unit/integration/security tests pass both locally (`8.92s`) and inside Docker (`8.77s`), frontend strict `tsc` + `vite build` passes (`0` errors), and live Docker stack proxy auth flows verified end-to-end.

---

## 12. Next Implementation Stage

- **Stage 04 — Institution and Organization Profiles** (`feature/stage-04-institution-and-organization-profiles`): Public University & Organization self-registration (`FR-INS-01..04`, `FR-IAM-11`), Super Admin verification queue (`FR-INS-05..10`, `AC-01`–`AC-03`), unverified-institution guards, University Profile & Departments (`FR-UNI-01..02`), and Organization Profile & Workplace Mentor creation (`FR-ORG-01..02`).
- **Do not implement Stage 04** until Stage 03 is approved and merged into `develop`.
