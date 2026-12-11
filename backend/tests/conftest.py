"""Shared pytest fixtures bound to the isolated test PostgreSQL database."""

from collections.abc import Generator
from pathlib import Path

from alembic import command
from alembic.config import Config
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session, sessionmaker

from app.cli.seed_super_admin import seed_super_admin
from app.core.config import Settings, get_settings
from app.core.rate_limit import rate_limiter
from app.db.session import get_db
from app.main import app
from app.models.user import User

settings = get_settings()
test_engine = create_engine(settings.test_database_url, pool_pre_ping=True, future=True)
TestSessionLocal = sessionmaker(
    bind=test_engine,
    autoflush=False,
    autocommit=False,
    expire_on_commit=False,
)


@pytest.fixture(scope="session", autouse=True)
def apply_test_migrations() -> None:
    """Apply Alembic migrations to the isolated test database once per test session."""
    backend_root = Path(__file__).resolve().parents[1]
    alembic_cfg = Config(str(backend_root / "alembic.ini"))
    alembic_cfg.set_main_option("script_location", str(backend_root / "alembic"))
    alembic_cfg.set_main_option("sqlalchemy.url", settings.test_database_url)
    command.upgrade(alembic_cfg, "head")


@pytest.fixture(autouse=True)
def reset_test_state() -> Generator[None, None, None]:
    """Reset in-memory rate limits and clean test database tables between tests."""
    rate_limiter.reset()
    with test_engine.begin() as conn:
        conn.execute(
            text(
                "TRUNCATE TABLE supervisor_links, institutional_memberships, students, university_supervisors, organization_mentors, departments, user_sessions, activation_codes, users, universities, organizations CASCADE"
            )
        )
    yield
    rate_limiter.reset()


@pytest.fixture
def db_session() -> Generator[Session, None, None]:
    """Provide a SQLAlchemy session connected to internship_platform_test."""
    session = TestSessionLocal()
    try:
        yield session
    finally:
        session.rollback()
        session.close()


@pytest.fixture
def test_settings() -> Settings:
    """Return mutable test settings isolated from global cache."""
    return Settings(
        app_env="test",
        database_url=settings.test_database_url,
        test_database_url=settings.test_database_url,
        seed_super_admin_email="superadmin@example.com",
        seed_super_admin_password="SuperSecretPassword123!",
        seed_super_admin_full_name="Test Super Admin",
    )


@pytest.fixture
def client(db_session: Session, test_settings: Settings) -> Generator[TestClient, None, None]:
    """Return a FastAPI TestClient wired to the isolated test database and settings."""

    def override_get_db() -> Generator[Session, None, None]:
        yield db_session

    def override_get_settings() -> Settings:
        return test_settings

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_settings] = override_get_settings
    try:
        with TestClient(app) as test_client:
            yield test_client
    finally:
        app.dependency_overrides.clear()


@pytest.fixture
def seeded_super_admin(db_session: Session, test_settings: Settings) -> User:
    """Seed and return the default Super Admin user in the test database."""
    user, _ = seed_super_admin(db=db_session, settings=test_settings)
    return user
