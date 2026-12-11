"""Idempotent Super Admin seed procedure from environment variables (FR-ADM-01, OI-16)."""

import argparse
from datetime import datetime, timezone
import sys

from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models.enums import UserRole, UserStatus
from app.models.user import User
from app.repositories.session_repository import SessionRepository
from app.repositories.user_repository import UserRepository, normalize_email


def seed_super_admin(
    db: Session,
    settings: Settings,
    reset_password_if_exists: bool = False,
) -> tuple[User, bool]:
    """
    Create the initial Super Admin from environment settings if absent.

    Returns (user, created_flag). When reset_password_if_exists=True (OI-16 operational
    recovery), updates the existing Super Admin password and clears lockouts/sessions.
    """
    email = (settings.seed_super_admin_email or "").strip()
    password = settings.seed_super_admin_password or ""
    full_name = settings.seed_super_admin_full_name.strip() or "Platform Super Admin"

    if not email or not password:
        raise ValueError(
            "SEED_SUPER_ADMIN_EMAIL and SEED_SUPER_ADMIN_PASSWORD must be set before seeding."
        )
    if len(password) < 8:
        raise ValueError("SEED_SUPER_ADMIN_PASSWORD must be at least 8 characters.")

    repo = UserRepository(db)
    existing = repo.get_by_email(email)
    now = datetime.now(timezone.utc)

    if existing is not None:
        if existing.role != UserRole.SUPER_ADMIN:
            raise ValueError(
                f"Existing account {normalize_email(email)} has role {existing.role.value}, not SUPER_ADMIN."
            )
        if reset_password_if_exists:
            existing.password_hash = hash_password(password)
            existing.status = UserStatus.ACTIVE
            existing.failed_login_attempts = 0
            existing.login_locked_until = None
            existing.status_changed_at = now
            existing.status_reason = "Password recovered via seed script"
            SessionRepository(db).revoke_all_for_user(existing.id, now)
            db.commit()
            db.refresh(existing)
        return existing, False

    super_admin = User(
        email=normalize_email(email),
        full_name=full_name,
        password_hash=hash_password(password),
        role=UserRole.SUPER_ADMIN,
        status=UserStatus.ACTIVE,
        status_changed_at=now,
        status_reason="Initial Super Admin seed",
    )
    repo.create(super_admin)
    db.commit()
    db.refresh(super_admin)
    return super_admin, True


def main() -> int:
    """CLI entrypoint for seeding or recovering the initial Super Admin account."""
    parser = argparse.ArgumentParser(description="Seed the initial Super Admin account.")
    parser.add_argument(
        "--reset-password",
        action="store_true",
        help="Reset the Super Admin password if the account already exists (OI-16 recovery).",
    )
    args = parser.parse_args()

    settings = get_settings()
    db = SessionLocal()
    try:
        user, created = seed_super_admin(
            db=db,
            settings=settings,
            reset_password_if_exists=args.reset_password,
        )
        action = "Created" if created else ("Recovered" if args.reset_password else "Already exists")
        print(f"{action}: Super Admin {user.email} (id={user.id})")
        return 0
    except Exception as exc:  # noqa: BLE001
        db.rollback()
        print(f"Seed failed: {exc}", file=sys.stderr)
        return 1
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())
