"""SQLAlchemy ORM models registry for Alembic metadata discovery."""

from app.db.base import Base
from app.models.activation_code import ActivationCode
from app.models.department import Department
from app.models.enums import (
    CodePurpose,
    InstitutionStatus,
    InstitutionType,
    UserRole,
    UserStatus,
    VerificationDecision,
)
from app.models.organization import Organization
from app.models.organization_mentor import OrganizationMentor
from app.models.university import University
from app.models.user import User
from app.models.user_session import UserSession

__all__ = [
    "ActivationCode",
    "Base",
    "CodePurpose",
    "Department",
    "InstitutionStatus",
    "InstitutionType",
    "Organization",
    "OrganizationMentor",
    "University",
    "User",
    "UserRole",
    "UserSession",
    "UserStatus",
    "VerificationDecision",
]
