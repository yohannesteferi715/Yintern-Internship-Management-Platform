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
from app.models.institutional_membership import InstitutionalMembership
from app.models.organization import Organization
from app.models.organization_mentor import OrganizationMentor
from app.models.student import Student
from app.models.supervisor_link import SupervisorLink
from app.models.university import University
from app.models.university_supervisor import UniversitySupervisor
from app.models.user import User
from app.models.user_session import UserSession

__all__ = [
    "ActivationCode",
    "Base",
    "CodePurpose",
    "Department",
    "InstitutionStatus",
    "InstitutionType",
    "InstitutionalMembership",
    "Organization",
    "OrganizationMentor",
    "Student",
    "SupervisorLink",
    "University",
    "UniversitySupervisor",
    "User",
    "UserRole",
    "UserSession",
    "UserStatus",
    "VerificationDecision",
]
