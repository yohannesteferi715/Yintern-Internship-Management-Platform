# Initial Project Analysis & V0 Implementation Roadmap — Internship Management Platform

**Analysis Date:** 2026-12-10 (Updated after Fixed Technology Stack & Environment Verification)  
**Target Product Release:** `v0` ONLY (Core Institutional Flow — confirmed by Project Owner)  
**Fixed Stack:** FastAPI + Pydantic + SQLAlchemy + Alembic | React + Strict TypeScript + Vite + React Router | PostgreSQL 16 | Docker & Docker Compose  
**Repository Workspace:** `/home/yoni/yinternproject ` (preserved as active workspace path)  
**Status:** Git + Docker + Stage 02 Foundation skeleton authorized by Project Owner; Domain/Feature implementation remains gated pending Stage 02 review & open V0 issue decisions.

---

## 1. Documentation Inventory

All files inside `docs/` were located and inspected in full:

| # | File | Format / Size | Document Metadata | Purpose & Authority |
|---|---|---|---|---|
| 1 | `docs/Internship_Platform_SRS.pdf` | PDF, 22 pages, 101,150 bytes | Title: *Software Requirements Specification — Internship Management Platform*; Version: `1.2 (Draft for review)`; Date: `09 Dec 2026`; Author: `Project team` (drafted with Claude); Standard: ISO/IEC/IEEE 29148:2018 | **Authoritative source** for functional requirements (`FR-*`), non-functional requirements (`NFR-*`), business rules (`BR-*`), state models, permission matrix, acceptance scenarios (`AC-*`), open issues (`OI-*`), and release tagging (`v0`–`v3`). |
| 2 | `docs/Internship_Platform_Detailed_Component_Architecture.pdf` | PDF, 14 pages (A4 landscape), 93,318 bytes | Title: *Detailed Software Architecture Diagrams*; 12 logical component diagrams + interpretation notes | **Authoritative source** for modular monolith boundaries, frontend portal shell, request pipeline, domain subcomponents, cross-module transaction boundaries, persistence groups, and role/resource authorization architecture. |
| 3 | `docs/Internship_Platform_Implementation_Roadmap (1).pdf` | PDF, 7 pages, 44,737 bytes | Title: *Implementation Roadmap*; 7 sections (14-step sequence, dependency map, MVP table, end-to-end workflows, cross-cutting concerns, 10-sprint plan, final recommendation) | **Authoritative source** for the dependency-first subsystem development sequence (Steps `01`–`14`) and workflow acceptance gates. |

No other documentation, source code, configuration, or schema files exist in the workspace.

---

## 2. Software Requirements Specification (SRS v1.2) Analysis

### 2.1 Requirement Counts by Release (`v0` vs. Future Releases)

Extracted directly from SRS v1.2 Sections 4, 5, 6, 10, 13, and 14:

| Category | `v0` | `v1` | `v2` | `v3` | Total |
|---|---|---|---|---|---|
| Functional Requirements (`FR-*`) | 93 | 8 | 6 | 4 | 111 |
| Non-Functional Requirements (`NFR-*`) | 10 | 1 | 1 | 0 | 12 |
| Acceptance Scenarios (`AC-*`) | 18 | 1 | 0 | 0 | 19 |
| **Total Tagged (`FR`/`NFR`/`AC`)** | **121** | **10** | **7** | **4** | **142** |
| Business Rules (`BR-01`–`BR-17`) | 17 (cross-release rules; `BR-11` applies when `v2` arrives; `BR-16` explicitly scopes `v0` vs `v1`) | — | — | — | 17 |
| Logical Data Entities (Section 6.1) | 16 | 2 | 1 | 0 | 19 |
| Open Issues (`OI-01`–`OI-16`) | — | — | — | — | 16 |

### 2.2 User Roles & Portal Families (SRS Sections 2.3, 8.1, 9, `OI-13`)

SRS specifies **7 user class entries** grouped into **4 portal families** (per `OI-13` proposed default and Architecture Diagram 2):

1. **Super Admin Portal**:
   - **Super Admin**: Seeded at first deployment (`FR-ADM-01`), platform-wide authority, verifies self-registered universities & organizations (`FR-INS-05`), creates/suspends/deactivates/reactivates administrator accounts (`FR-ADM-02..05`).
   - **Platform Administrator** (`Administrator (platform)`, `FR-ADM-02`, `OI-02`): Registered by Super Admin with activation code; exact `v0` permissions are open (`OI-02` default: only Super Admin verifies in `v0`).
2. **University Portal**:
   - **University Administrator** (`FR-UNI-01..13`): First admin self-registers with the university (`FR-INS-02`, `FR-IAM-11`). Once `VERIFIED`, manages university info, departments (`FR-UNI-02`), registers supervisors & exports supervisor list CSV/Excel (`FR-UNI-03..05`), registers eligible students (`FR-UNI-07..10`), and reads own university students' applications/placements/assessments (`FR-UNI-12`).
   - **University Supervisor** (`FR-SUP-04..06`, `FR-ASM-03..04`): Registered by university admin (`FR-UNI-03`). Read-only access to **currently linked** students' **institutional** applications, outcomes, organization details, duration, mentor info, and assessments. Never sees independent records (`FR-SUP-06`) or unlinked students (`FR-SUP-04`, `AC-15`).
3. **Organization Portal**:
   - **Organization Administrator** (`FR-ORG-01..07`, `FR-PLC-01..05`): First admin self-registers with the organization (`FR-INS-03`, `FR-IAM-11`). Once `VERIFIED`, manages organization profile, creates workplace mentors (`FR-ORG-02`), publishes/closes/archives opportunities (`FR-ORG-03..06`), reviews/shortlists/accepts/rejects applications (`FR-APP-02..08`), confirms acceptance & creates placements (`FR-PLC-01..03`), assigns/changes mentors (`FR-PLC-05`), and reads own org assessments (`FR-ASM-09`).
   - **Workplace Mentor** (`FR-ASM-01..08`): Created by org admin. Views only currently assigned placements (`FR-ASM-01`), authors `DRAFT` and `SUBMITTED` weekly/monthly periodic assessments (`FR-ASM-05..08`), and posts corrections creating immutable revision records (`FR-ASM-06`, `AC-13`).
4. **Student Portal** (`Student / Individual` family; `Individual` pathway is `v2`):
   - **Student** (`FR-STU-01..06`, `FR-SUP-01..10`): Registered by university admin (`FR-UNI-08`), activates via `XXXX-XXXX` code (`FR-IAM-05..09`), edits profile (`bio`, `skills`, `github_url`, `linkedin_url`), records/changes university supervisor link (`FR-SUP-01..03`, `FR-SUP-09`), discovers `PUBLISHED` opportunities (`FR-STU-02`), applies (`INSTITUTIONAL` in `v0`), tracks statuses & withdraws (`FR-STU-03`, `FR-APP-04`), views placement & submitted assessments read-only (`FR-STU-04`, `FR-ASM-04`).

### 2.3 Key Business Rules & Constraints Governing V0

- **Modular Monolith + Single Relational DB**: Single deployable backend + relational DB (PostgreSQL targeted), no microservices, no paid auth service, no outbound SMTP/email in `v0`, no persistent local disk storage (`SRS 2.4–2.5`, `NFR-PRT-01`).
- **Unique Global E-mail (`FR-IAM-12`, `BR-13`)**: E-mail is unique across ALL platform `Users`; duplicates always error (no claim-and-link).
- **Short One-Time Activation & Reset Codes (`FR-IAM-05..10`, `FR-IAM-13`)**:
  - 8-char code (`XXXX-XXXX`), CSPRNG from unambiguous alphabet (no `0/O`, `1/I/L`).
  - Stored only as keyed `HMAC-SHA256` hash (`secret` from env var, `NFR-SEC-03`).
  - Single-use, expires in 7 days (configurable), invalidates previous codes on regeneration, locks after 5 wrong attempts, IP rate-limited, generic error message on all activation failures (`FR-IAM-08`, `FR-IAM-09`).
  - Shown once with Copy & Regenerate controls (`FR-IAM-10`), handed over manually by admin in `v0` (`FR-NOT-03`).
- **Immediate Session Revocation (`FR-IAM-15`, `AC-17`)**: Deactivated or suspended accounts must be rejected immediately on every protected API endpoint, including existing live sessions/tokens.
- **No Last Super Admin Lockout (`FR-ADM-05`, `BR-12`, `AC-16`)**: System refuses deactivating or suspending the last active Super Admin.
- **Institution Verification Gate (`FR-INS-04..08`, `BR-02`)**: Both Universities and Organizations start in `PENDING_VERIFICATION`; until `VERIFIED`, first admin can log in/view status/edit details, but cannot register supervisors/students or publish opportunities. `REJECTED` institutions can edit and resubmit (`FR-INS-06`).
- **Offline Supervisor Assignment, Student-Recorded Link (`BR-04`, `FR-UNI-06`, `FR-SUP-01..10`)**: University registers supervisors first and exports list (`CSV`/`Excel`); department assigns outside platform; student records link in profile; changing link closes old row (`ended_at`) and opens new row; at most one open link per membership; supervisor of a placement is resolved dynamically from link history effective on placement dates (`FR-SUP-08`); student must have an active supervisor link before submitting an `INSTITUTIONAL` application (`FR-SUP-10`).
- **No First-Come-First-Served Selection (`FR-APP-02`, `BR-07`, `AC-11`)**: Shortlisting is not acceptance; org reviews and selects candidates deliberately; accepted count cannot exceed `positions` without explicit override (`FR-APP-07`).
- **No Hard Deletion of Historical Entities (`SRS 2.5`, `6.2`, `FR-ADM-04`)**: Accounts, supervisor links, placements, assessments, and assessment revisions are never hard-deleted.

### 2.4 State Machines (SRS Section 7)

1. **Institution Status**: `PENDING_VERIFICATION` -> `VERIFIED` | `REJECTED`; `REJECTED` -> `PENDING_VERIFICATION` (on edit & resubmit).
2. **Account Status**: `PENDING_ACTIVATION` -> `ACTIVE`; `ACTIVE` -> `DEACTIVATED` | `SUSPENDED`; `SUSPENDED` -> `ACTIVE` | `DEACTIVATED`; `DEACTIVATED` -> `ACTIVE` (reactivation).
3. **Opportunity Status**: `DRAFT` -> `PUBLISHED` -> `CLOSED` -> `ARCHIVED`.
4. **Application Status**:
   - `(submit)` -> `PENDING`
   - `PENDING` -> `UNDER_REVIEW` | `REJECTED` | `WITHDRAWN`
   - `UNDER_REVIEW` -> `SHORTLISTED` | `ACCEPTED` | `REJECTED` | `WITHDRAWN`
   - `SHORTLISTED` -> `ACCEPTED` | `REJECTED` | `WITHDRAWN`
   - `ACCEPTED` -> `WITHDRAWN` (cascades placement to `WITHDRAWN_BY_STUDENT`)
   - `REJECTED` -> final; `WITHDRAWN` -> final ("a new application is needed to reapply").
5. **Placement Status**: `PENDING_START` -> `ACTIVE` -> `COMPLETED`; `PENDING_START` | `ACTIVE` -> `CANCELLED_BY_ORGANIZATION` | `WITHDRAWN_BY_STUDENT` (reason required).
6. **Assessment Status**: `DRAFT` (mentor only) -> `SUBMITTED` (visible); correcting a `SUBMITTED` assessment appends an immutable row in `Assessment Revisions` (`version`, `content_snapshot`, `revised_by`, `revised_at`, `reason`) while updating current visible assessment (`FR-ASM-06`, `AC-13`).

---

## 3. Detailed Component Architecture Analysis

From `docs/Internship_Platform_Detailed_Component_Architecture.pdf` (Diagrams 1–12):

### 3.1 Architectural Style & Boundaries (Diagram 1)
- **Presentation Layer**: System Users -> Web Portals (4 portal families) -> Shared UI Components -> REST API Layer.
- **Backend — Modular Monolith**:
  - **Identity & Access** (Authentication, Roles, Permissions, Ownership checks)
  - **Institution Domains** (University, Departments, Student, Supervisor)
  - **Organization Domains** (Organization, Mentors, Verification, Profiles)
  - **Internship Workflow** (Opportunities, Applications, Placements, Assessments)
  - **Cross-cutting Services** (Internal Event Dispatcher, Notifications, Audit [v1], Reporting [v3])
  - **Data Access** (Repository Interfaces, ORM/SQL, Transaction Manager, Migrations)
- **Persistence & External Services**:
  - **PostgreSQL** (`v0`): Shared relational DB; domain ownership enforced in code + DB constraints.
  - **Object Storage** (`v2` per SRS): CVs, certificates, photos.
  - **Email Provider** (`v1` per SRS): Transactional email API.
- **Inter-module communication**: Backend modules call internal services directly (no HTTP between modules) and emit domain events **after database commit** (Diagrams 8 & 11).

### 3.2 Key Technical Patterns Prescribed
1. **Protected Request Pipeline (Diagrams 3 & 12)**:
   `HTTP Request -> API Middleware (CORS, Rate Limit, Request ID, Session/Token) -> Controllers (DTO/schema validation) -> IAM (authenticate -> check account status ACTIVE -> resolve role & permission -> check resource ownership/relationship scope) -> Domain Service -> Response Handler (JSON + normalized error mapping)`.
2. **Frontend Shell (Diagram 2)**:
   - Application Foundation: Authentication UI, Route & Session Manager, Portal Layouts (responsive `>= 360px` per `NFR-USA-01`, cold-start loading state).
   - 4 Role-Specific Portals (University portal separates Admin vs read-only Supervisor views; Organization portal separates Admin vs Mentor views).
   - Shared UI / Client Services: Reusable UI library, Client API services (HTTP client, DTO mapping, error & token/session handling), Client State & Feedback (query/cache state, validation, toast messages, notification inbox).
3. **Atomic Acceptance-to-Placement Transaction (Diagram 11)**:
   Accepting an application (`ApplicationService` / `ApplicationRepository` -> `status = ACCEPTED`, decision metadata) and creating the placement (`PlacementService` -> insert placement linked to accepted application) execute inside a **single database transaction**. `APPLICATION_ACCEPTED` and `PLACEMENT_CREATED` events dispatch **only after commit** (`NotificationService` creates in-app messages).
4. **Relational Integrity Constraints (Diagram 9)**:
   - Unique global email (`Users.email`),
   - University-scoped `student_code` and `supervisor_code`,
   - Partial unique index enforcing at most one open supervisor link per membership (`ended_at IS NULL`),
   - Unique placement per accepted application (`application_id` unique),
   - Unique assessment per `(placement_id, period_start, period_end)` / period,
   - `activation_codes` unique active row per `(user_id, purpose)` (creating a new code invalidates prior unused ones).
5. **Authorization Scope Enforcement (Diagram 12)**:
   - Deny-by-default on backend; explicit `401` (unauthenticated) vs `403` (unauthorized) responses; cross-university, cross-organization, unlinked-supervisor, and unassigned-mentor boundaries must be explicitly tested (`NFR-SEC-01`, `AC-14`, `AC-15`).

---

## 4. Strict V0 Scope Definition

### 4.1 Included in V0 (Strictly Authorized)
- **IAM (`FR-IAM-01..15`)**: E-mail/password login; Argon2id/bcrypt hashing; RBAC + resource ownership/relationship checks; `PENDING_ACTIVATION` accounts with `XXXX-XXXX` CSPRNG HMAC-SHA256 single-use 7-day activation codes (max 5 failed attempts, IP rate limit, generic error, Copy & Regenerate); self-chosen password for first institution admin; global unique e-mail check; admin-issued password reset codes; login rate limiting & temporary lockout; immediate blocking of `DEACTIVATED`/`SUSPENDED` live sessions.
- **Institution Registration & Verification (`FR-INS-01..11`)**: Public university & organization self-registration (`PENDING_VERIFICATION` + first admin); Super Admin verification queue (`VERIFIED` / `REJECTED` with reason); duplicate official name / registration number warning; edit & resubmit after rejection; unverified block on university registrations and org publishing; in-app verification notification.
- **Super Admin & Admin Accounts (`FR-ADM-01..06`)**: Seeded Super Admin from env vars; Super Admin creates platform/admin accounts with activation code; activate/deactivate/reactivate/suspend admins without deleting records; protect last active Super Admin; store current status + `changed_by`, `changed_at`, `reason`.
- **University Management, Supervisors & Students (`FR-UNI-01..13`)**: University profile CRUD (own univ); department CRUD & deactivation; register supervisors first (`supervisor_code` unique per univ, dept, activation code); export supervisors to CSV and Excel (optional dept filter); register eligible students (`student_code` unique per univ, dept, batch, activation code; no supervisor field at registration); deactivate supervisor -> close active links & notify linked students in-app; university admin read-only view of own students' applications/placements/assessments.
- **Student-Supervisor Link (`FR-SUP-01..10`)**: Student selects active supervisor from own university (own dept listed first); privacy notice before saving; at most one current link (closing previous sets `ended_at`); link history preserved; supervisor read-only access strictly to currently linked students' **institutional** applications, placements, org/mentor info, and assessments; placement supervisor resolved from link history; supervisor required before submitting `INSTITUTIONAL` application.
- **Student Portal (`FR-STU-01..06`)**: Profile management (`bio`, `skills`, `github_url`, `linkedin_url`, supervisor selector); opportunity browse/search/filter (`location`, `duration`, `remote`, `deadline`); submit/track/withdraw `INSTITUTIONAL` applications; read-only placement & periodic assessment views; no student progress report submission.
- **Organization & Opportunities (`FR-ORG-01..07`)**: Org profile management; create workplace mentor accounts (`FR-ORG-02`, activation code); create/edit/publish/close/archive opportunities (`title`, `description`, `requirements`, `positions`, `duration`, `location`/remote, `deadline`, `required_documents` text-only); editing published opportunity does not alter existing applications; view applicants per opportunity with profile & `participation_type`.
- **Applications (`FR-APP-01..08`)**: Unified `Applications` model (`participation_type = INSTITUTIONAL` only in `v0`); manual org review (`PENDING` -> `UNDER_REVIEW` -> `SHORTLISTED` -> `ACCEPTED` / `REJECTED`; `WITHDRAWN` by student); max 1 active application per user/opportunity; deadline/closed guard; capacity guard (`accepted <= positions` unless explicit admin override); decision metadata (`submitted_at`, `decided_at`, `decided_by`).
- **Placements (`FR-PLC-01..05`)**: Confirm accepted applicant and create placement (`application_id`, `mentor_id`, `start_date`, `end_date`, `assessment_frequency` `WEEKLY`/`MONTHLY`, `status`); statuses (`PENDING_START`, `ACTIVE`, `COMPLETED`, `CANCELLED_BY_ORGANIZATION`, `WITHDRAWN_BY_STUDENT` with reason); mentor reassignment preserving earlier assessment attribution.
- **Periodic Workplace Assessments (`FR-ASM-01..09`)**: Assigned-mentor-only authoring; weekly or monthly period uniqueness per placement; 7 criteria (`technical skills`, `communication`, `teamwork`, `problem solving`, `attendance`, `task completion`, `professional behavior`) scored `1–5` + comment + free-text feedback; `DRAFT` & `SUBMITTED` states; mentor corrections preserve immutable `Assessment Revisions` (`version`, `content_snapshot`, `revised_by`, `revised_at`, `reason`); read-only access for student, linked supervisor, org admin, and univ admin within scope.
- **In-App Notifications (`FR-NOT-01..03`)**: In-app inbox, unread count, mark-as-read; events (`FR-NOT-02`) behind a delivery abstraction interface (`v0` in-app implementation).
- **V0 Cross-Cutting NFRs (`NFR-PERF-01`, `NFR-SEC-01..03`, `NFR-PRV-01`, `NFR-REL-01`, `NFR-USA-01`, `NFR-MNT-01`, `NFR-PRT-01`, `NFR-REC-01`)**: Responsive UI (`>= 360px`), cold-start loading state, `created_at`/`updated_at`/actor tracking on records, automated permission/business tests, DB backup/export & restore test, Render/local portability.

### 4.2 Explicitly Excluded from V0 (Deferred to `v1` / `v2` / `v3` or Out-of-Scope)

> **Standing Project Scope Rule (Confirmed by Project Owner):**  
> Even if `Internship_Platform_Implementation_Roadmap (1).pdf` or `Internship_Platform_Detailed_Component_Architecture.pdf` mentions a feature or component, every item **must be cross-checked against `Internship_Platform_SRS.pdf` (v1.2)**. If a requirement is **not tagged `v0`** (i.e., tagged `v1`, `v2`, `v3`, or out-of-scope), **report it explicitly and leave it unimplemented**.

- **Deferred to `v1`**: Immutable Audit Log (`FR-AUD-01..04`, `Audit Logs` table), Administrator activity log & full `Account Status History` (`FR-ADM-07`, `AC-19`), Email delivery & email notifications (`FR-NOT-04`), Password reset by email (`FR-IAM-16`), Super Admin platform settings UI (`FR-ADM-08`), WCAG 2.1 AA formal compliance (`NFR-USA-02`).
- **Deferred to `v2`**: Independent individual self-registration & email verification (`FR-STU-08`), student choice of `INDEPENDENT` participation type (`FR-STU-09`, `FR-PLC-06`), file/CV/certificate/photo uploads & object storage (`FR-STU-07`, `NFR-FIL-01`, `Documents` table), bulk student/supervisor CSV/Excel registration (`FR-UNI-14`), read-event audit logging (`FR-AUD-05`).
- **Deferred to `v3`**: Operational reports & CSV report exports (`FR-RPT-01`, `FR-RPT-02`), internship end-date extensions (`FR-PLC-07`), link-based activation tokens (`FR-IAM-17`).
- **Permanently Out of Scope (`SRS 1.2`, `BR-10`, `BR-17`, `OI-05`)**: University academic grading/evaluation, in-platform department-to-supervisor assignment (`FR-UNI-06`), general school administration, payments, paid auth services, and student progress report submissions (`FR-STU-06`) / unclarified student self-reported results (`OI-05`).

---

## 5. Exact Implementation Sequence & Detailed V0 Implementation Roadmap

`docs/Internship_Platform_Implementation_Roadmap (1).pdf` Section 1 defines the exact **14-stage sequential build order**.  
Because the Roadmap predates SRS v1.2's release split (`v0`–`v3`) and omits certain SRS v1.2 specifics (e.g., `Departments`, `Supervisors`, `Supervisor Links`, `Mentors`), the roadmap below **preserves the exact 1–14 order**, maps every V0 requirement and Architecture component into its dependency-safe stage, and explicitly flags Stage 13 (`Reporting, analytics and exports`) as **V3-deferred in SRS v1.2** pending owner confirmation.

### Stage 01 — Requirements, Domain Model & Acceptance Criteria
- **Stage Number & Subsystem Name**: `Stage 01` — Requirements, Domain Model & Acceptance Criteria
- **Objectives**: Freeze the V0 domain glossary, physical relational schema (16 V0 entities + constraints/indexes), state transition tables, RBAC + ownership policy matrix, REST/JSON API contract conventions, and V0 acceptance test specification (`AC-01`–`AC-18`).
- **Functional Requirements Covered**: Foundation for all V0 requirements (`BR-01`–`BR-17`, `SRS 6–9`, `AC-01`–`AC-18`, `NFR-REC-01`, `NFR-SEC-01`).
- **Components Involved**: Architecture Diagrams 1, 9, 11, 12 (Logical/Physical ERD, API contract spec, IAM policy spec, Event taxonomy).
- **Dependencies**: Approval of Initial Project Analysis and resolution of V0 Open Issues (`Section 11`).
- **Expected Deliverables**: Approved V0 ERD & DDL specification, V0 REST API contract spec, RBAC & relationship authorization matrix, state-transition specification, V0 acceptance test matrix.
- **Testing Requirements**: Contract & specification completeness review; traceability verification against all 121 V0 SRS items.
- **Expected Report**: `docs/implementation-reports/stage-01-requirements-and-domain-model.md`
- *(Note: See Section 11 Question Q2 on whether to execute Stage 01 as its own branch or treat approved Initial Analysis + Stage 01 contracts as Step 1 of Stage 02.)*

### Stage 02 — Project Foundation & Engineering Setup
- **Stage Number & Subsystem Name**: `Stage 02` — Project Foundation & Engineering Setup
- **Objectives**: Establish the modular monolith backend skeleton, SPA frontend shell, PostgreSQL connection & migration baseline, structured logging, global error/DTO envelope, health check endpoint, environment configuration, and CI/automated test runner.
- **Functional Requirements Covered**: `NFR-MNT-01`, `NFR-PRT-01`, `NFR-REC-01` (base timestamp/actor mixins), `NFR-USA-01` (responsive shell & cold-start loading indicator), `FR-IAM-04` (API validation & error boundary).
- **Components Involved**:
  - Backend: API Middleware (`Request ID`, `CORS`, error handler), Response Handler, ORM/Query Layer, Migration baseline, Health Check (`Architecture Diagrams 1, 3, 9, 10`).
  - Frontend: Application Shell, Portal Layouts, Client API Service base, Toast/Error/Loading boundary (`Architecture Diagram 2`).
- **Dependencies**: Stage 01 contracts; Project Owner tech-stack approval (`Question Q3`).
- **Expected Deliverables**: Monolith backend & SPA frontend workspaces, `docker-compose` / local PostgreSQL config, migration framework baseline, `/health` endpoint, test harness, lint/typecheck/CI setup.
- **Testing Requirements**: Smoke tests for DB connectivity, migration up/down, health endpoint, error serialization, frontend build & shell rendering tests.
- **Expected Report**: `docs/implementation-reports/stage-02-project-foundation.md`

### Stage 03 — Authentication, Accounts & Authorization
- **Stage Number & Subsystem Name**: `Stage 03` — Authentication, Accounts & Authorization
- **Objectives**: Implement core identity, password hashing, `XXXX-XXXX` activation/reset code engine, login/logout/session management with instant revocation on deactivation/suspension, rate limiting, RBAC + ownership policy enforcement framework, seeded Super Admin, and Super Admin platform admin management.
- **Functional Requirements Covered**: `FR-IAM-01`–`FR-IAM-15`, `FR-ADM-01`–`FR-ADM-06`, `NFR-SEC-01`, `NFR-SEC-03`, `AC-06`, `AC-07`, `AC-16`, `AC-17`.
- **Components Involved**:
  - Backend IAM (`Diagram 3`): `Authentication Service`, `User & Account Service`, `Role & Permission Service`, `Policy / Relationship Checker`, `Activation & Password Service` (CSPRNG + HMAC-SHA256 + 5-attempt lockout), Super Admin seed script (`FR-ADM-01`).
  - Frontend (`Diagram 2`): `Authentication UI` (Login, Activate Account, Password Reset), `Route & Session Manager`, Super Admin administrator management screen.
  - Database (`Diagram 9`): `users`, `activation_codes`.
- **Dependencies**: Stage 02.
- **Expected Deliverables**: Auth/activation/reset/admin-lifecycle APIs, session/token invalidation guard, Super Admin seed command, Auth & Admin account UI pages.
- **Testing Requirements**: Unit tests (code alphabet, HMAC hashing, 5-attempt lock, expiry, Argon2id/bcrypt, last-Super-Admin guard); API/integration tests (login, activation reuse blocked, generic failure message, global duplicate email rejection, rate limiting, immediate `401`/`403` for deactivated/suspended live sessions); frontend auth routing tests.
- **Expected Report**: `docs/implementation-reports/stage-03-authentication-and-authorization.md`

### Stage 04 — Institution & Organization Profiles
- **Stage Number & Subsystem Name**: `Stage 04` — Institution & Organization Profiles
- **Objectives**: Deliver public self-registration for Universities and Organizations (`PENDING_VERIFICATION` + first admin), Super Admin verification queue (approve/reject with reason, duplicate warning, resubmission), unverified operation blocks, university/organization profile management, and foundational org/university sub-entities (Departments & Organization Mentors — see `Conflict C2` in Section 9).
- **Functional Requirements Covered**: `FR-INS-01`–`FR-INS-10` (notification trigger `FR-INS-11` hooked in Stage 12), `FR-UNI-01`, `FR-UNI-02`, `FR-ORG-01`, `FR-ORG-02`, `AC-01`–`AC-03`, `BR-02`.
- **Components Involved**:
  - Backend (`Diagrams 4 & 5`): `University Profile`, `Department Service`, `University Admin Service`, `Organization Registration`, `Verification Service`, `Organization Profile`, `Organization Admin Service`, `Mentor Registration`, `Mentor Profile Service`.
  - Frontend (`Diagram 2`): Public Institution Registration UI, Super Admin Verification Queue, University Profile & Departments UI, Organization Profile & Mentor Management UI.
  - Database (`Diagram 9`): `universities`, `organizations`, `departments`, `organization_mentors`.
- **Dependencies**: Stage 03 (`Users`, `Activation Codes`, RBAC/scope guards).
- **Expected Deliverables**: Institution registration/verification APIs & UIs, University profile + Department CRUD, Organization profile + Mentor CRUD with activation codes, cross-tenant scope guards.
- **Testing Requirements**: Verification state transitions (`PENDING_VERIFICATION` -> `REJECTED` -> resubmission -> `VERIFIED`); duplicate name/reg warning; unverified block enforcement; cross-university/cross-org `403` authorization tests; department & mentor activation tests.
- **Expected Report**: `docs/implementation-reports/stage-04-institution-and-organization-profiles.md`

### Stage 05 — Student Records & Institution Enrollment (Incl. Supervisors & Supervisor Links)
- **Stage Number & Subsystem Name**: `Stage 05` — Student Records & Institution Enrollment
- **Objectives**: Enable verified universities to register supervisors first (`FR-UNI-03..04`), export the supervisor list to CSV & Excel (`FR-UNI-05`), register eligible students (`FR-UNI-07..10`), manage supervisor deactivation (`FR-UNI-11`), and deliver the Student Portal profile and student-recorded Supervisor Link with append-only link history (`FR-SUP-01..09`, `FR-STU-01`, `FR-STU-05`). *(See `Conflict C2` on supervisor ordering.)*
- **Functional Requirements Covered**: `FR-UNI-03`–`FR-UNI-11`, `FR-UNI-13`, `FR-SUP-01`–`FR-SUP-04`, `FR-SUP-07`, `FR-SUP-09`, `FR-STU-01`, `FR-STU-05`, `AC-04`, `AC-05`, `AC-08`–`AC-10`, `BR-01`, `BR-04`, `BR-05`, `BR-13`.
- **Components Involved**:
  - Backend (`Diagram 4`): `Supervisor Registry`, `Institutional Export (CSV/Excel)`, `Institutional Membership`, `Student Profile Service`, `Student Access Service`, `Supervisor Selection Service`, `Supervisor Link History`.
  - Frontend (`Diagram 2`): University Supervisor Registry & Export UI, Student Registration UI (activation code Copy/Regenerate), Student Profile & Supervisor Selector UI (department-prioritized list + privacy disclosure).
  - Database (`Diagram 9`): `university_supervisors`, `students`, `institutional_memberships`, `supervisor_links` (partial unique open-link constraint).
- **Dependencies**: Stage 04 (`Verified University`, `Departments`, `IAM` activation codes).
- **Expected Deliverables**: Supervisor CRUD & CSV/XLSX export, Student + Institutional Membership registration, Student self-service profile & supervisor link endpoints/UI, supervisor deactivation link-closure logic.
- **Testing Requirements**: Unique `supervisor_code` & `student_code` per university; global email duplicate error (`AC-05`); CSV & XLSX export validation (`AC-04`); partial unique open supervisor link constraint; closing old link on change (`AC-09`); blocking inactive/cross-university supervisor link (`AC-10`); cross-university isolation (`FR-UNI-13`).
- **Expected Report**: `docs/implementation-reports/stage-05-student-records-and-enrollment.md`

### Stage 06 — Opportunity Management
- **Stage Number & Subsystem Name**: `Stage 06` — Opportunity Management
- **Objectives**: Allow verified organizations to author, publish, pause/close, and archive internship opportunities (`DRAFT`, `PUBLISHED`, `CLOSED`, `ARCHIVED`) with text-only `required_documents` (`v0`), and expose published, non-expired opportunities to discovery.
- **Functional Requirements Covered**: `FR-ORG-03`–`FR-ORG-06`, `FR-INS-07` (org verification check), `BR-07`.
- **Components Involved**:
  - Backend (`Diagram 6`): `Opportunity Authoring`, `Publication Lifecycle`, `Required Documents` (text metadata in `v0`).
  - Frontend (`Diagram 2`): Organization Opportunity Workspace (create, edit, publish, close, archive).
  - Database (`Diagram 9`): `internship_opportunities`.
- **Dependencies**: Stage 04 (`Verified Organization` + Org Admin scope).
- **Expected Deliverables**: Opportunity CRUD & lifecycle transition APIs/UI, deadline validation, verified-organization publication gate.
- **Testing Requirements**: Unverified organization publish blocked (`FR-INS-07`); status transitions (`DRAFT`->`PUBLISHED`->`CLOSED`->`ARCHIVED`); org isolation (`403` across orgs); deadline & position count (>0) validation.
- **Expected Report**: `docs/implementation-reports/stage-06-opportunity-management.md`

### Stage 07 — Student Discovery & Application
- **Stage Number & Subsystem Name**: `Stage 07` — Student Discovery & Application
- **Objectives**: Build student opportunity discovery (browse, keyword search, filter by location/duration/remote/deadline, pagination) and institutional application submission, status tracking, and withdrawal while preserving `participation_type = INSTITUTIONAL` (`FR-APP-01`) and ensuring edits to published opportunities do not alter submitted applications (`FR-ORG-06`).
- **Functional Requirements Covered**: `FR-STU-02`, `FR-STU-03`, `FR-STU-05`, `FR-STU-06`, `FR-SUP-10`, `FR-APP-01`, `FR-APP-05`, `FR-APP-06`, `FR-ORG-06`, `NFR-PERF-01` (indexed pagination/search).
- **Components Involved**:
  - Backend (`Diagram 6`): `Discovery & Search`, `Application Submission`, `Eligibility & Duplicate Check`, `Withdrawal Service`.
  - Frontend (`Diagram 2`): Student Opportunity Catalogue & Filters, Opportunity Detail & Apply modal/view, Student Applications list & Withdrawal flow.
  - Database (`Diagram 9`): `applications` (with `participation_type`, `membership_id`, `submitted_at`, snapshot or non-retroactive opportunity semantics).
- **Dependencies**: Stage 05 (`Student` + `Institutional Membership` + `Supervisor Link`), Stage 06 (`Published Opportunities`).
- **Expected Deliverables**: Opportunity search/filter APIs & UI, institutional application submission & withdrawal APIs/UI, active-supervisor prerequisite check (`FR-SUP-10`), duplicate-application and closed/expired-opportunity guards.
- **Testing Requirements**: Visibility only of `PUBLISHED` opportunities from `VERIFIED` organizations (`FR-INS-07`); block application without active supervisor (`FR-SUP-10`); block duplicate active application (`FR-APP-05`); block expired/closed opportunity (`FR-APP-06`); withdrawal before acceptance; student-only data isolation (`FR-STU-05`).
- **Expected Report**: `docs/implementation-reports/stage-07-student-discovery-and-application.md`

### Stage 08 — Organization Applicant Review & Selection
- **Stage Number & Subsystem Name**: `Stage 08` — Organization Applicant Review & Selection
- **Objectives**: Provide Organization Admins with an applicant review queue per opportunity (showing applicant profile and `participation_type`), controlled state transitions (`PENDING` -> `UNDER_REVIEW` -> `SHORTLISTED` -> `REJECTED` / decision recording), explicit non-FCFS selection, capacity guard (`FR-APP-07`), and decision visibility to students (`FR-APP-08`).
- **Functional Requirements Covered**: `FR-ORG-07`, `FR-APP-02`–`FR-APP-04`, `FR-APP-07`, `FR-APP-08`, `AC-11`, `BR-07`, `SRS 7.1`.
- **Components Involved**:
  - Backend (`Diagram 6`): `Organization Review Queue`, `Shortlisting Service`, `Decision Service`, `Application Status History` (transition rules).
  - Frontend (`Diagram 2`): Organization Applicant Review Queue, Candidate Detail & Decision controls, Student Decision status visibility.
  - Database: `applications` decision fields (`decided_at`, `decided_by`, decision/rejection reason if applicable).
- **Dependencies**: Stage 07 (`Applications`). *(Note: Atomic Acceptance -> Placement transaction is finalized with Stage 09 per Architecture Diagram 11! See `Section 6.2` cross-subsystem coordination.)*
- **Expected Deliverables**: Org applicant list/detail APIs & UI, review/shortlist/reject transition endpoints, position-capacity validation with explicit override support, non-FCFS acceptance verification.
- **Testing Requirements**: All valid/invalid status transitions (`SRS 7.1`); accepting any applicant out-of-order (`AC-11`); capacity limit + explicit override (`FR-APP-07`); cross-org isolation; rejecting non-org-admin roles (`403`).
- **Expected Report**: `docs/implementation-reports/stage-08-applicant-review-and-selection.md`

### Stage 09 — Placement Management
- **Stage Number & Subsystem Name**: `Stage 09` — Placement Management
- **Objectives**: Implement atomic acceptance-to-placement creation (`Architecture Diagram 11`), placement configuration (`start_date`, `end_date`, `mentor_id`, `assessment_frequency` = `WEEKLY` | `MONTHLY`), placement lifecycle transitions (`PENDING_START`, `ACTIVE`, `COMPLETED`, `CANCELLED_BY_ORGANIZATION`, `WITHDRAWN_BY_STUDENT` with required reason), post-acceptance student withdrawal coordination (`SRS 7.1`), mentor reassignment (`FR-PLC-05`), and read-only placement views for students.
- **Functional Requirements Covered**: `FR-PLC-01`–`FR-PLC-05`, `FR-STU-04` (placement view), `FR-APP-04` (`ACCEPTED` -> `WITHDRAWN` coordination), `FR-SUP-08`, `BR-08`, `BR-15`, `SRS 7.1 & 7.4`, `OI-07`.
- **Components Involved**:
  - Backend (`Diagrams 7 & 11`): `Placement Creation Service`, `Placement Details`, `Mentor Assignment Service`, `Assignment History` (if tracked) / `Placement Lifecycle`, atomic transaction coordinator across `Application Service` + `Placement Service`.
  - Frontend (`Diagram 2`): Organization Acceptance/Placement Creation modal, Placements management & Mentor Assignment UI, Student Placement detail view.
  - Database (`Diagram 9`): `internship_placements` (unique `application_id`).
- **Dependencies**: Stage 04 (`Organization Mentors`), Stage 08 (`Application Acceptance`).
- **Expected Deliverables**: Atomic accept-and-create-placement transaction, placement CRUD/lifecycle & mentor reassignment APIs/UI, student post-acceptance withdrawal coordinating placement status (`WITHDRAWN_BY_STUDENT`), rollback tests.
- **Testing Requirements**: Transaction atomicity (failure in placement insert rolls back application `ACCEPTED` state); 1 placement per accepted application constraint; cancellation/withdrawal without reason rejected; mentor reassignment preserves historical attribution; cross-org and student ownership checks.
- **Expected Report**: `docs/implementation-reports/stage-09-placement-management.md`

### Stage 10 — Workplace Mentor & Participation Tracking (Periodic Assessments)
- **Stage Number & Subsystem Name**: `Stage 10` — Workplace Mentor & Participation Tracking
- **Objectives**: Build the Workplace Mentor view (only currently assigned placements), periodic assessment scheduler (`WEEKLY` or `MONTHLY` periods from placement config with duplicate-period prevention), 7-criteria `1–5` rubric + feedback authoring (`DRAFT` & `SUBMITTED`), immutable `Assessment Revisions` on mentor corrections (`FR-ASM-06`), and read-only assessment views for students and org admins.
- **Functional Requirements Covered**: `FR-ASM-01`–`FR-ASM-09` (supervisor read-only completed/verified in Stage 11), `FR-STU-04`, `AC-12`–`AC-14`, `BR-08`, `BR-09`, `OI-06`, `OI-12`, `OI-15`.
- **Components Involved**:
  - Backend (`Diagrams 5 & 7`): `Assigned Placement Query`, `Assessment Period Scheduler`, `Assessment Rubric`, `Assessment Draft Service`, `Assessment Submission`, `Revision History Service`, `Read-only Assessment API`, `Mentor Dashboard`.
  - Frontend (`Diagram 2`): Mentor Portal (assigned interns, assessment form, revision history), Student Read-Only Assessments tab, Org Admin Read-Only Assessments view.
  - Database (`Diagram 9`): `workplace_assessments`, `assessment_revisions`.
- **Dependencies**: Stage 09 (`Placements` + `Mentor Assignment`).
- **Expected Deliverables**: Mentor dashboard, period validation & duplicate-period guard, draft/submit/correct assessment endpoints, immutable revision snapshots, read-only endpoints for student/org admin.
- **Testing Requirements**: Unassigned mentor blocked (`403`, `FR-ASM-01`); duplicate period rejected (`AC-12`); `DRAFT` invisible to student/supervisor (`FR-ASM-07`); correction creates revision keeping old content (`AC-13`); student/supervisor/unassigned-mentor edit attempts rejected (`AC-14`); reassigned mentor read-only access to prior assessments (`OI-15`).
- **Expected Report**: `docs/implementation-reports/stage-10-workplace-mentor-and-assessments.md`

### Stage 11 — Institution Monitoring & Student Mentoring
- **Stage Number & Subsystem Name**: `Stage 11` — Institution Monitoring & Student Mentoring
- **Objectives**: Deliver University Supervisor read-only monitoring (only currently linked students, strictly `INSTITUTIONAL` applications, outcomes, organization/mentor info, duration, and submitted assessments, dynamically resolving historical placement supervisor via `FR-SUP-08`) and University Administrator read-only institutional monitoring (registered students, placed vs. seeking status, applications, placements, submitted assessments within own university).
- **Functional Requirements Covered**: `FR-UNI-12`, `FR-UNI-13`, `FR-SUP-04`–`FR-SUP-08`, `FR-ASM-03`, `FR-ASM-04`, `FR-ASM-09`, `AC-08`, `AC-09`, `AC-15`, `BR-14`, `BR-15`.
- **Components Involved**:
  - Backend (`Diagrams 4, 7, 12`): `Supervisor Monitoring`, `Institutional Monitoring Queries`, `Policy / Relationship Checker` (active supervisor-link & `participation_type = INSTITUTIONAL` filter).
  - Frontend (`Diagram 2`): University Supervisor read-only dashboard & student detail views; University Admin monitoring views (students, applications, placements, assessments, filters by department/batch/status).
- **Dependencies**: Stages 05, 07, 08, 09, 10.
- **Expected Deliverables**: Supervisor scoped monitoring APIs/UI, University Admin institutional monitoring APIs/UI, dynamic link-history resolver for placements.
- **Testing Requirements**: Supervisor sees ONLY currently linked students (`AC-08`); supervisor immediately loses access when link ends (`AC-09`); unlinked student ID tampering returns `403` (`AC-15`); historical records remain unchanged after link change (`FR-SUP-07`); `INDEPENDENT` records never exposed to supervisors (`FR-SUP-06`); cross-university isolation (`FR-UNI-13`).
- **Expected Report**: `docs/implementation-reports/stage-11-institution-monitoring.md`

### Stage 12 — Notifications & Communication (In-App V0)
- **Stage Number & Subsystem Name**: `Stage 12` — Notifications & Communication
- **Objectives**: Implement the internal post-commit domain event dispatcher and Delivery Interface (`SRS 8.2`), persistent `Notifications` table, unread count & mark-as-read APIs, frontend Notification Inbox / bell (`SRS 8.1`), and wire all V0 business events (`FR-NOT-02`, `FR-INS-11`, `FR-UNI-11`) without introducing email delivery (`v1`).
- **Functional Requirements Covered**: `FR-NOT-01`–`FR-NOT-03`, `FR-INS-11`, `FR-UNI-11`, `AC-18`, `BR-16`, `OI-14`.
- **Components Involved**:
  - Backend (`Diagram 8`): `Internal Event Dispatcher` (after-commit), `Notification Service`, `Notification Delivery Interface` (`InAppNotificationAdapter`; stubbed interface ready for `v1` Email Adapter).
  - Frontend (`Diagram 2`): Notification bell, unread counter, inbox drawer/page, mark-as-read controls.
  - Database (`Diagram 9`): `notifications`.
- **Dependencies**: Stages 04, 05, 07, 08, 09, 10 (event producers).
- **Expected Deliverables**: Notifications DB table, post-commit event hook integration in earlier services, notification inbox API & UI, delivery interface abstraction.
- **Testing Requirements**: Verify notifications created after commit and NOT created on rolled-back transactions (`Diagram 11`); verify all `FR-NOT-02` events (institution verified/rejected, new application, application status changed -> `AC-18`, placement created, mentor assigned -> student/supervisor/mentor, assessment submitted/corrected -> student/supervisor, supervisor deactivated -> linked students); verify recipient isolation (`FR-NOT-01` `own` scope only).
- **Expected Report**: `docs/implementation-reports/stage-12-notifications.md`

### Stage 13 — Reporting, Analytics & Exports *(SCOPE CONFLICT WITH SRS V1.2 — PROPOSED DEFER TO V3)*
- **Roadmap Step**: `13. Reporting, analytics and exports` (operational reports, dashboard metrics, CSV/PDF exports).
- **Conflict with SRS v1.2**: SRS v1.2 explicitly assigns `FR-RPT-01` (*Reports within authority*) and `FR-RPT-02` (*Reports exportable to CSV*) to **`v3`**! The only V0 export features in SRS v1.2 are:
  1. `FR-UNI-05` — University Supervisor list export (CSV & Excel), assigned to Stage 05 above;
  2. `NFR-REL-01` — Database backup/export & restore procedure, assigned to Stage 14 below.
- **Proposed Resolution (Requires Approval)**: Do **NOT** implement `v3` reporting/analytics/PDF exports in V0 (`Strict V0 Scope`). Defer Stage 13 to release `v3`, proceeding directly from Stage 12 to Stage 14 after approval. *(See Section 9 & Section 11 Q6.)*

### Stage 14 — Security, Quality Assurance & Production Readiness
- **Stage Number & Subsystem Name**: `Stage 14` — Security, Quality Assurance & Production Readiness
- **Objectives**: Perform system-wide security hardening (OWASP Top 10 checks, rate-limiting verification, secrets/env hygiene, CORS/headers), complete cross-role authorization & end-to-end acceptance testing (`AC-01`–`AC-18`), verify free-hosting portability (`Render` / local, cold-start loading state `NFR-USA-01`), execute DB backup/export & restore testing (`NFR-REL-01`), and verify `NFR-PERF-01` baseline readiness.
- **Functional Requirements Covered**: `NFR-PERF-01`, `NFR-SEC-01`–`NFR-SEC-03`, `NFR-PRV-01`, `NFR-REL-01`, `NFR-USA-01`, `NFR-PRT-01`, `AC-01`–`AC-18` (excluding `AC-19` which is `v1`).
- **Components Involved**: Full system (`Backend`, `Frontend`, `PostgreSQL`, `Deployment configs`, `Backup/Restore scripts`, `Runbooks`).
- **Dependencies**: All prior V0 stages (01–12).
- **Expected Deliverables**: Complete E2E acceptance test suite (`AC-01`–`AC-18`), cross-role authorization security test matrix, OWASP verification checklist, database backup/export & restore scripts + test evidence, deployment runbook (local & free-plan hosting).
- **Testing Requirements**: Full regression suite (unit, integration, API, DB integrity, authorization boundary matrix, E2E workflows A–E, backup/restore verification, responsive viewport `>= 360px` verification).
- **Expected Report**: `docs/implementation-reports/stage-14-security-qa-and-readiness.md` (followed by Final V0 Integration Review Report).

---

## 6. Subsystem Dependency Analysis

### 6.1 Dependency Graph (Strict Build Chain)

```text
Stage 01 (Domain Model & Contracts)
   └──> Stage 02 (Foundation: Modular Monolith, DB/Migrations, SPA Shell)
           └──> Stage 03 (IAM: Users, Activation Codes, RBAC, Seeded Super Admin)
                   └──> Stage 04 (Institutions: Self-Reg, Verification, Profiles, Depts, Mentors)
                           ├──> Stage 05 (University Enrollment: Supervisors+Export, Students, Supervisor Links)
                           │       │
                           └──> Stage 06 (Opportunities: Authoring, Publication Lifecycle)
                                   │
                                   └──> Stage 07 (Discovery & Applications: Search, Apply, Withdraw) <── [needs Stage 05 Supervisor Link]
                                           └──> Stage 08 (Applicant Review & Selection: Shortlist, Reject, Decision Rules)
                                                   └──> Stage 09 (Placements: Atomic Accept->Create, Mentor Assign, Lifecycle) <── [needs Stage 04 Mentors]
                                                           └──> Stage 10 (Mentor Tracking & Assessments: Periods, Rubric, Revisions)
                                                                   └──> Stage 11 (Institution Monitoring: Supervisor & Univ Admin Views) <── [needs Stages 05, 07..10]
                                                                           └──> Stage 12 (In-App Notifications: Post-commit Dispatcher & Inbox) <── [wires into Stages 04, 05, 07..10]
                                                                                   └──> [Stage 13 Deferred to v3 per SRS]
                                                                                           └──> Stage 14 (Security, QA, Backup/Restore, Release Readiness)
```

### 6.2 Critical Cross-Subsystem Interfaces & Transaction Boundaries
1. **IAM Gate (`Stage 03` -> All Stages `04–12`)**: Every controller/service passes through identity resolution -> `status == ACTIVE` check -> role permission -> record ownership/relationship check.
2. **Verification Gate (`Stage 04` -> `Stages 05 & 06`)**: `University.status == VERIFIED` required before department/supervisor/student endpoints; `Organization.status == VERIFIED` required before mentor/opportunity publish endpoints and public opportunity visibility.
3. **Supervisor-Link Prerequisite & Dynamic Resolution (`Stage 05` -> `Stages 07, 09, 11`)**: `Stage 07` requires an active open `SupervisorLink` for `INSTITUTIONAL` submission (`FR-SUP-10`); `Stage 11` resolves placement supervisor dynamically from `SupervisorLink` effective dates (`FR-SUP-08`).
4. **Acceptance -> Placement Coupling (`Stage 08` + `Stage 09`, `Architecture Diagram 11`)**: Accepting an application (`Stage 08`) and inserting the placement (`Stage 09`) share a **single database transaction**, and student post-acceptance withdrawal (`SRS 7.1`) cascades from `Applications` to `InternshipPlacements`.
5. **Post-Commit Event Hooks (`Stage 12` -> `Stages 04, 05, 07–10`)**: To keep Stage 12 cleanly modular without rewriting business logic, Stages 04–10 should structure service mutations cleanly around transaction boundaries so Stage 12 can attach after-commit domain events (`FR-NOT-02`) with minimal, explicitly documented hook additions.

---

## 7. Proposed Git Branching Plan

Following **Master Instruction Sections 5 & 7**:
- Keep `main` clean and stable until final V0 acceptance.
- Create `develop` from `main` as the integration branch.
- Create one isolated `feature/stage-XX-...` branch from `develop` per stage, never merging until explicit approval.

```text
main (stable baseline; initial commit of docs/)
  └── develop (integration branch)
        ├── feature/stage-01-requirements-and-domain-model   (if Stage 01 executed separately)
        ├── feature/stage-02-project-foundation
        ├── feature/stage-03-authentication-and-authorization
        ├── feature/stage-04-institution-and-organization-profiles
        ├── feature/stage-05-student-records-and-enrollment
        ├── feature/stage-06-opportunity-management
        ├── feature/stage-07-student-discovery-and-application
        ├── feature/stage-08-applicant-review-and-selection
        ├── feature/stage-09-placement-management
        ├── feature/stage-10-workplace-mentor-and-assessments
        ├── feature/stage-11-institution-monitoring
        ├── feature/stage-12-notifications
        └── feature/stage-14-security-qa-and-readiness       (Stage 13 deferred to v3)
```

*(Note: Branch initialization MUST wait until the critical repository setup issue in Section 8 is resolved!)*

---

## 8. Existing Codebase, Environment & Git Assessment (Initial Environment Verification)

### 8.1 Existing Codebase (Pre-Foundation)
- Prior to Stage 02 setup inside `/home/yoni/yinternproject `, **only `docs/` existed** containing the three PDF documents listed in Section 1 and `docs/implementation-reports/`.
- There was **no existing FastAPI setup, React/TypeScript setup, `Dockerfile`, `docker-compose.yml`, Alembic config, or test suite**.

### 8.2 Verified Local Environment & Dependencies
1. **Python Environment**:
   - System Python `3.12.3` with `python3.12-venv` (`1ubuntu0.18`) and `pip 24.0` installed.
   - System site-packages include OS tools (`bcrypt 3.2.2`, `cryptography 41.0.7`, `click 8.1.6`, `Jinja2 3.1.2`, `Mako 1.3.2.dev0`, etc.), but **no `fastapi`, `sqlalchemy`, `alembic`, `pydantic`, `uvicorn`, or `psycopg`** in global environment — requiring an isolated project virtual environment (`backend/.venv`).
2. **Node.js / Frontend Environment**:
   - Node.js `v20.20.0` and `npm 10.8.2` installed; `frontend/` (`package.json`, Vite, React, TypeScript) not yet initialized.
3. **PostgreSQL Service & Connection Configuration**:
   - Host PostgreSQL `16.15` (`psql 16.15`) is running and accepting connections on `/var/run/postgresql:5432` and `127.0.0.1:5432`.
   - **Configuration Risk / Port Collision**: Because host PostgreSQL already binds `127.0.0.1:5432`, binding the Docker Compose PostgreSQL service to host port `5432` would fail or conflict. Containerized PostgreSQL will bind host port `5433:5432` (configurable via `POSTGRES_HOST_PORT`) while using `postgres:5432` internally on the Compose network, preserving host PostgreSQL untouched.
4. **Docker & Docker Compose Configuration**:
   - Docker Engine `29.10.1` and Docker Compose `v5.8.1` are installed and running.
   - Existing unrelated containers (`localstack`, `ecommerce_project-web-1`), networks (`ecommerce_project_default`, `localstack_default`), and images (`postgres:16` ID `e17e86066e5e` 642MB, `localstack/localstack:latest`, `ecommerce_project-web:latest`) are present. All existing containers, images, volumes, and networks must remain untouched.
   - Notably, **`postgres:16` is already present locally**, so it can be verified and reused directly.
5. **Configuration Gaps Identified (Resolved in Stage 02 Foundation)**:
   - Missing project-local `.git` repository, `.gitignore`, `.env.example`, `docker-compose.yml`, `backend/Dockerfile`, `frontend/Dockerfile`, `backend/` modular FastAPI + Alembic layout, and `frontend/` React + strict TypeScript + Vite layout.

### 8.3 CRITICAL Git & Workspace Findings
1. **Parent `/home/yoni/.git` Repo**: Before initializing project-local Git, `git rev-parse --show-toplevel` inside `/home/yoni/yinternproject ` resolved to `/home/yoni` (an unrelated `FastApi-Todos` repository). Initializing `git init -b main` inside `/home/yoni/yinternproject ` isolates this project completely without touching `/home/yoni/.git`.
2. **Trailing space in workspace folder name**: `/home/yoni/yinternproject ` ends with a space character. Verified that `python3 -m venv` generates quoted `#!/bin/sh` wrapper shebangs that execute cleanly in paths with spaces; Docker Compose uses an explicit `name: internship-platform` project name to avoid normalization issues from the trailing space.

---

## 9. Risks, Conflicts & Documentation Inconsistencies

Per Instruction Section 2 (*"Identify the conflict, explain its technical impact, document affected requirements, propose a resolution, wait for approval"*):

| ID | Conflict / Gap | Conflicting Sources | Technical Impact | Affected Requirements | Proposed Resolution |
|---|---|---|---|---|---|
| **C1** | **CV/Document Uploads, Audit Logs, Email Delivery, Bulk Upload, & Reporting in Roadmap/Architecture vs. SRS v1.2** | `Roadmap` (Steps 05, 07, 12, 13, 14; Sec. 3 & 5) & `Architecture` (Diagrams 1, 3, 6, 8–10) include file uploads, object storage, audit logs, email, bulk CSV upload, and reporting/analytics. `SRS v1.2` (Sec. 1.2, 2.5, 12, 14.1) explicitly defers them to `v1`, `v2`, and `v3`. | Implementing them violates **V0 ONLY** scope, introduces object-storage/SMTP dependencies incompatible with `v0` free-hosting rules, and creates premature schema/UI bloat. | `FR-STU-07`, `FR-UNI-14`, `FR-AUD-01..05`, `FR-ADM-07`, `FR-IAM-16`, `FR-NOT-04`, `FR-RPT-01..02`, `NFR-FIL-01`, `AC-19` | Follow **SRS v1.2 as authoritative for V0 scope**: exclude all `v1`/`v2`/`v3` features from V0 implementation; defer Roadmap Stage 13 (`FR-RPT-*`) to `v3`; keep clean extension interfaces (e.g., `NotificationDelivery` interface, `participation_type` column). |
| **C2** | **Departments, Supervisors, Supervisor Links & Mentors Placement in Sequence** | `Roadmap` Steps 04–05 jump from Institution/Org profiles to Student enrollment without listing Departments, Supervisor registration/export, Student-recorded Supervisor Links, or Org Mentor registration. `SRS v1.2` (`14.1`, `BR-04`, `FR-UNI-02..06`, `FR-SUP-01..10`, `FR-ORG-02`) requires Departments + Supervisors before Students & Links, and Links before Institutional Applications. | Building Student registration before Departments/Supervisors breaks foreign-key/eligibility rules (`FR-UNI-02`, `FR-UNI-08`, `FR-SUP-10`). | `FR-UNI-02..06`, `FR-UNI-08`, `FR-SUP-01..10`, `FR-ORG-02` | Place `Departments` + `Mentor creation` in **Stage 04** (with Univ/Org setup, matching Architecture Diagrams 4 & 5), and `Supervisor Registry + Export` -> `Student Enrollment` -> `Supervisor Link` in **Stage 05** (or place Supervisors in Stage 04). |
| **C3** | **Assessment Cadence: Weekly/Monthly vs. Monthly + Optional Weekly Updates** | `Roadmap` Step 10 & Sec. 3 mention *"monthly formal assessments, and optionally submit weekly progress updates"*. `SRS v1.2` (`FR-PLC-03`, `FR-ASM-01`, `BR-08`) says `Decided`: organization sets `WEEKLY` or `MONTHLY` assessment frequency per placement. | Building a separate optional weekly progress update entity would diverge from `SRS` `Workplace Assessments` (`period_type`). | `FR-PLC-03`, `FR-ASM-01`, `FR-ASM-02`, `BR-08` | Follow **SRS v1.2 (`Decided`)**: support configurable `WEEKLY` or `MONTHLY` periodic `Workplace Assessments` per placement, with no separate weekly update model. |
| **C4** | **Technology Stack Unspecified in Original PDFs** | `SRS v1.2` & `Architecture` (p. 14) left framework/stack choices open (`"to be finalized during implementation"`). | Stage 02 (`Project Foundation`) requires a fixed stack. | All V0 implementation | **RESOLVED BY PROJECT OWNER**: Fixed stack is **Python + FastAPI + Pydantic + SQLAlchemy + Alembic**, **React + strict TypeScript + Vite + React Router**, **PostgreSQL 16**, and **Docker + Docker Compose** (no microservices). |
| **C5** | **Acceptance vs. Placement Creation Timing & Required Mentor** | `FR-PLC-01` says *"When an application is ACCEPTED the organization shall confirm the applicant and create the placement"*; `FR-PLC-02/03` & `FR-NOT-02` distinguish `placement created` and `mentor assigned`; `Architecture Diagram 11` executes `ACCEPTED` + `Create placement` in one atomic transaction. | If atomic creation runs on `Accept`, the `Accept` API payload must include `start_date`, `end_date`, `assessment_frequency`, and optionally/mandatorily `mentor_id`; otherwise an `ACCEPTED` application could temporarily exist without a placement (impacting `SRS 7.1` withdrawal cascade). | `FR-APP-04`, `FR-PLC-01..03`, `FR-NOT-02`, `SRS 7.1`, `Diagram 11` | Execute `ACCEPTED` + `Placement` insert in one atomic transaction (requiring `start_date`, `end_date`, `assessment_frequency`; `mentor_id` optional at acceptance or required — confirm in `Q8`), and support separate mentor assignment/reassignment endpoint (`FR-PLC-05`). |
| **C6** | **Reapplication After `WITHDRAWN` vs. `REJECTED` (`FR-APP-05` vs. `SRS 7.1`)** | `FR-APP-05`: *"at most one active application per opportunity"*. `SRS 7.1`: `WITHDRAWN` -> *"a new application is needed to reapply"*. | Ambiguous whether `REJECTED` also counts as inactive (allowing reapplication) or blocks reapplying to the same opportunity, and whether `WITHDRAWN` is always re-applicable before deadline. | `FR-APP-05`, `SRS 7.1` | Define "active" as status NOT in `{WITHDRAWN, REJECTED}` (or allow reapply only after `WITHDRAWN` while `REJECTED` is final per opportunity — confirm in `Q9`). Enforce partial unique index on `(applicant_id, opportunity_id)` for active statuses. |
| **C7** | **Who Can Deactivate/Suspend Students & Supervisors (`Section 9` vs `FR-UNI-11`, `FR-IAM-15`)** | `SRS Section 9` gives Univ Admin `C R U D` on Supervisors, `C R U` (no `D`) on Students; `FR-ADM-03` restricts Super Admin account status control to *administrators*; `Roadmap Step 05` mentions *"manage active/inactive status"* for students. | Unclear whether Univ Admin can deactivate/reactivate students (e.g., expelled/graduated/wrongly registered) or Super Admin handles non-admin users. | `FR-IAM-15`, `FR-ADM-03`, `FR-UNI-11`, `SRS Section 9` | Allow Univ Admin to deactivate/reactivate students & supervisors within own university (non-destructive `DEACTIVATED` status), and Org Admin for own mentors (`Section 9` already gives `D` on mentors). Confirm in `Q10`. |
| **C8** | **Platform Administrator (`FR-ADM-02`, `OI-02`) Permissions in V0** | `SRS 2.3` & `FR-ADM-02` allow Super Admin to register `Administrator (platform)` accounts in `v0`, while `OI-02` states *"Only the Super Admin verifies in v0; define other duties before v1"*. | If Super Admin registers a non-Super platform administrator in `v0`, their portal landing view and endpoint permissions are undefined (`Section 9` excludes them). | `FR-ADM-02`, `FR-ADM-03`, `SRS 2.3`, `OI-02` | Clarify whether non-Super platform `Administrator` accounts are deferred to `v1` or have read-only platform overview / limited verification permissions in `v0` (`Q11`). |
| **C9** | **Password Reset Code Authority (`FR-IAM-13`)** | `FR-IAM-13` states *"the administrator who registered the account (or the Super Admin for administrators) issues a reset code"*. | Breaks if the specific registering admin was later deactivated, or for the self-registered first institution admin. | `FR-IAM-13`, `FR-INS-04` | Authorize **any active admin of the same university/organization** to issue reset codes for their scoped users (supervisors/students or mentors), and **Super Admin** for all administrator accounts (including self-registered first admins). |
| **C10** | **Git Repository & Trailing-Space Workspace Directory** | Workspace is `/home/yoni/yinternproject ` (trailing space) with no `.git`; parent `/home/yoni/.git` is an unrelated `FastApi-Todos` repo. | Branching without project-local `git init` risks damaging `/home/yoni` repo/files; trailing space can break tooling. | Instruction Sec. 5 & 7 | Rename folder to `/home/yoni/yinternproject` (no trailing space, if allowed by user), run `git init`, commit `docs/` baseline to `main`, and branch `develop` (`Q1`). |

---

## 10. Open Issues Requiring Project-Owner Decisions Before Implementation

Please review and approve or answer the following questions before Stage 01 / implementation begins:

### A. Repository, Environment & Tech Stack Decisions (Partially Resolved)
1. **Q1 — Git & Workspace Setup**: **RESOLVED (Git init authorized)** — Dedicated `git init -b main` + `develop` initialized inside `/home/yoni/yinternproject ` (workspace folder kept as-is to preserve active IDE session).
2. **Q2 — Stage 01 Execution Mode**: In `Internship_Platform_Implementation_Roadmap (1).pdf`, Step `01` is *Requirements, domain model and acceptance criteria* (design/contracts), and Step `02` is *Project foundation and engineering setup* (authorized now for setup). Confirm whether to execute Stage 01 (`feature/stage-01-requirements-and-domain-model`) next to freeze the V0 ERD/API contracts before Stage 03 (`Authentication & Authorization`).
3. **Q3 — Technology Stack Selection**: **RESOLVED BY FIXED STACK SPECIFICATION**:
   - **Backend**: Python 3.12 + **FastAPI** + **Pydantic** + **SQLAlchemy ORM** + **Alembic** + **PostgreSQL 16** + **Docker**.
   - **Frontend**: **React** + **Strict TypeScript** + **Vite** + **React Router**.
   - **Open Sub-Decision (`Q3b`)**: Confirm the exact **authentication session strategy** for Stage 03 (DB-backed revocable session/refresh token vs. JWT with server-side session/token-version lookup to enforce immediate blocking per `FR-IAM-15`).

### B. Scope, Sequence & SRS Open Issue Decisions (`V0`)
4. **Q4 — Scope Reconciliation (`C1`)**: **RESOLVED** — Project owner confirmed **V0 ONLY** scope (SRS v1.2 `v0` requirements only; `v1`/`v2`/`v3` features excluded).
5. **Q5 — Stage 04/05 Boundary (`C2`)**: Confirm placing `Departments` (`FR-UNI-02`) and `Organization Mentors` (`FR-ORG-02`) in **Stage 04**, and `University Supervisors + CSV/Excel Export` (`FR-UNI-03..05`) + `Student Enrollment + Supervisor Link` (`FR-UNI-07..11`, `FR-SUP-01..10`) in **Stage 05** (built in exact dependency order: Departments -> Supervisors -> Students -> Supervisor Links).
6. **Q6 — Stage 13 (`Reporting, analytics and exports`) (`C1`)**: Confirm **deferring Stage 13 to `v3`** (since `FR-RPT-01..02` are `v3` in SRS v1.2, while `FR-UNI-05` supervisor export is delivered in Stage 05 and `NFR-REL-01` DB backup/export in Stage 14).
7. **Q7 — Confirmation of SRS Section 14.2 V0 Proposed Defaults (`OI-01`–`OI-15`)**: Please confirm whether all SRS v1.2 proposed defaults apply for V0, especially:
   - `OI-01`: Organizations undergo the exact same Super Admin verification before publishing as universities (`Yes`).
   - `OI-03`: Student-selected supervisor link requires **no** supervisor confirmation in V0 (`No confirmation`; or do you want a university admin correction / supervisor flag mechanism?).
   - `OI-04`: Student **must** have a linked active supervisor before submitting an `INSTITUTIONAL` application (`Yes`).
   - `OI-06`: Assessment rubric uses the 7 criteria scored `1–5` with per-criterion comment + overall feedback (`Yes`).
   - `OI-12` & `OI-15`: University/Org Admins have read-only access to scoped assessments; after mentor reassignment, the new mentor has read-only access to earlier assessments (`Yes`).
8. **Q8 — Placement Creation at Acceptance (`C5`)**: When an Org Admin clicks **Accept** on an application (`Diagram 11` atomic transaction), should `mentor_id` be **required immediately** in the Accept/Create Placement payload, or **optional at acceptance** (allowing placement creation in `PENDING_START` first and mentor assignment shortly afterward)?
9. **Q9 — Reapplication & Position Capacity Override (`C6`, `FR-APP-07`)**:
   - Can a student reapply to an opportunity after `WITHDRAWN`, after `REJECTED`, or only after `WITHDRAWN`?
   - When accepted applicants equal `opportunity.positions`, should overriding require an explicit boolean flag + reason from the Org Admin, and does a `WITHDRAWN_BY_STUDENT` placement free up a slot?
10. **Q10 — Student Account Deactivation (`C7`) & Reset Code Authority (`C9`)**:
    - May a University Admin deactivate/reactivate students belonging to their own university (using `DEACTIVATED`, never hard delete)?
    - May **any** active admin within the same university/organization issue password reset codes for their institution's users (and Super Admin for any admin, including first self-registered admins)?
11. **Q11 — Non-Super Platform Administrators in V0 (`C8`, `OI-02`)**: Since Super Admin can register `Administrator (platform)` accounts in `v0` (`FR-ADM-02`), what exact capabilities should a non-Super platform administrator have in `v0` (e.g., read-only dashboard + institution verification, read-only only, or defer non-Super platform admins to `v1` alongside `OI-02`)?
12. **Q12 — Assessment Period Definition (`FR-ASM-02`)**: Should `WEEKLY` / `MONTHLY` assessment periods be auto-derived from `placement.start_date`..`placement.end_date` (e.g., Week 1, Week 2...) or entered as custom non-overlapping `(period_start, period_end)` windows by the mentor?

---

## 11. Next Action Upon Approval

Once you review and approve this Initial Project Analysis, Implementation Roadmap, and the decisions above:
1. Initialize the project Git setup (`main` + `develop` branches).
2. Create the Stage 01 (or Stage 02, per `Q2`) branch from `develop`.
3. Follow the strict lifecycle per stage: **ANALYZE -> BRANCH -> IMPLEMENT -> TEST -> DOCUMENT -> REPORT -> STOP -> APPROVAL -> MERGE**.
