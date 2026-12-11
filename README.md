# Internship Management Platform (V0)

Modular monolith web platform for managing institutional internships across Universities, Organizations, Workplace Mentors, University Supervisors, Students, and Super Admins.

## Technology Stack

- **Backend**: Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2, Alembic, `openpyxl`, `python-multipart`
- **Frontend**: React, Strict TypeScript, Vite, React Router
- **Database**: PostgreSQL 16
- **Containerization**: Docker & Docker Compose

## Project Structure

```text
.
├── backend/
│   ├── alembic/                 # Alembic migration environment and version history
│   ├── app/
│   │   ├── api/v1/routes/       # FastAPI route handlers (HTTP boundary only)
│   │   ├── auth/                # Authentication & RBAC/ownership policy boundary (Stage 03+)
│   │   ├── core/                # Config, logging, global exception handlers
│   │   ├── db/                  # SQLAlchemy Base, TimestampMixin, SessionLocal, get_db
│   │   ├── events/              # Post-commit internal domain event dispatcher boundary
│   │   ├── models/              # SQLAlchemy ORM models registry
│   │   ├── repositories/        # Data access repositories
│   │   ├── schemas/             # Pydantic request/response DTOs
│   │   ├── services/            # Business logic layer
│   │   └── main.py              # FastAPI app factory
│   ├── tests/                   # Pytest API and integration tests
│   ├── alembic.ini
│   ├── Dockerfile
│   ├── pyproject.toml
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/          # Reusable UI state components & layout shells
│   │   ├── features/            # Feature modules (landing, auth, admin, institutions, university, organization, student, health)
│   │   ├── routes/              # React Router & ProtectedRoute boundary
│   │   ├── services/            # REST API client separated from UI components
│   │   ├── styles/              # Responsive CSS baseline
│   │   └── types/               # Shared TypeScript DTO & role types
│   ├── Dockerfile
│   ├── package.json
│   ├── tsconfig.json
│   └── vite.config.ts
├── docs/                        # SRS, Architecture diagrams, Roadmap, Implementation reports
├── docker-compose.yml
└── .env.example
```

## Quick Start (Docker Compose)

1. Copy `.env.example` to `.env` if `.env` does not already exist:
   ```bash
   cp .env.example .env
   ```
   *(Note: Containerized PostgreSQL maps host port `5433` -> `5432` by default to avoid colliding with any local host PostgreSQL instance on port `5432`.)*
2. Start PostgreSQL, FastAPI backend, and React frontend:
   ```bash
   docker compose up -d --build
   ```
3. Run migrations and seed the initial Super Admin (`FR-ADM-01`):
   ```bash
   docker compose exec -T backend alembic upgrade head
   docker compose exec -T backend python -m app.cli.seed_super_admin
   ```
   *(To recover a forgotten Super Admin password per `OI-16`, update `SEED_SUPER_ADMIN_PASSWORD` in `.env` and pass `--reset-password`.)*
4. Verify services:
   - Public Landing Page & Institution Registration: `http://localhost:5173` (`/register`)
   - Authentication & Portal Routes: `/login`, `/activate`, `/reset-password`, `/admin`, `/university`, `/organization`, `/student`
   - Backend Health: `http://localhost:8000/api/v1/health`
   - Swagger UI: `http://localhost:8000/docs`

## Local Verification Commands

- **Backend tests & Alembic** (using `backend/.venv`, running tests against isolated `internship_platform_test` DB):
  ```bash
  cd backend
  .venv/bin/alembic current
  .venv/bin/pytest
  ```
- **Or inside the Docker backend container**:
  ```bash
  docker compose exec -T backend alembic current
  docker compose exec -T backend pytest
  ```
- **Frontend strict TypeScript check & build**:
  ```bash
  cd frontend
  npm run typecheck
  npm run build
  ```
