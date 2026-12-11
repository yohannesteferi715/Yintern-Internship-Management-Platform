"""User data access repository."""

import uuid

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.models.enums import UserRole, UserStatus
from app.models.user import User
from app.repositories.base import BaseRepository


def normalize_email(email: str) -> str:
    """Normalize email addresses consistently for case-insensitive uniqueness."""
    return email.strip().lower()


class UserRepository(BaseRepository):
    """Persistence operations for User records."""

    def get_by_id(self, user_id: uuid.UUID, for_update: bool = False) -> User | None:
        """Fetch a user by UUID, optionally locking the row."""
        stmt = select(User).where(User.id == user_id)
        if for_update:
            stmt = stmt.with_for_update()
        return self.db.execute(stmt).scalar_one_or_none()

    def get_by_email(self, email: str, for_update: bool = False) -> User | None:
        """Fetch a user by case-insensitive email address."""
        stmt = select(User).where(User.email == normalize_email(email))
        if for_update:
            stmt = stmt.with_for_update()
        return self.db.execute(stmt).scalar_one_or_none()

    def create(self, user: User) -> User:
        """Persist a new User row and flush to obtain defaults."""
        user.email = normalize_email(user.email)
        self.db.add(user)
        self.db.flush()
        return user

    def count_active_super_admins(self, for_update: bool = False) -> int:
        """Count active Super Admins, optionally locking rows to prevent concurrent lockout."""
        stmt = select(User.id).where(
            User.role == UserRole.SUPER_ADMIN,
            User.status == UserStatus.ACTIVE,
        )
        if for_update:
            stmt = stmt.with_for_update()
            return len(self.db.execute(stmt).scalars().all())
        count_stmt = select(func.count(User.id)).where(
            User.role == UserRole.SUPER_ADMIN,
            User.status == UserStatus.ACTIVE,
        )
        return int(self.db.execute(count_stmt).scalar_one())

    def list_users_by_roles(
        self,
        roles: tuple[UserRole, ...],
        status_filter: UserStatus | None = None,
        search: str | None = None,
        page: int = 1,
        page_size: int = 20,
    ) -> tuple[list[User], int]:
        """Return paginated users matching allowed roles and optional filters."""
        filters = [User.role.in_(roles)]
        if status_filter is not None:
            filters.append(User.status == status_filter)
        if search:
            term = f"%{search.strip().lower()}%"
            filters.append(
                or_(
                    func.lower(User.email).like(term),
                    func.lower(User.full_name).like(term),
                )
            )

        total_stmt = select(func.count(User.id)).where(*filters)
        total = int(self.db.execute(total_stmt).scalar_one())

        items_stmt = (
            select(User)
            .where(*filters)
            .order_by(User.created_at.desc(), User.email.asc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        items = list(self.db.execute(items_stmt).scalars().all())
        return items, total
