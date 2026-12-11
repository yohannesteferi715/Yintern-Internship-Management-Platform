"""Domain enumerations shared across IAM models and services."""

from enum import StrEnum


class UserRole(StrEnum):
    """Supported platform user roles (SRS Section 2.3)."""

    SUPER_ADMIN = "SUPER_ADMIN"
    PLATFORM_ADMIN = "PLATFORM_ADMIN"
    UNIVERSITY_ADMIN = "UNIVERSITY_ADMIN"
    UNIVERSITY_SUPERVISOR = "UNIVERSITY_SUPERVISOR"
    ORGANIZATION_ADMIN = "ORGANIZATION_ADMIN"
    WORKPLACE_MENTOR = "WORKPLACE_MENTOR"
    STUDENT = "STUDENT"


class UserStatus(StrEnum):
    """Account lifecycle states (SRS Section 7.3)."""

    PENDING_ACTIVATION = "PENDING_ACTIVATION"
    ACTIVE = "ACTIVE"
    DEACTIVATED = "DEACTIVATED"
    SUSPENDED = "SUSPENDED"


class CodePurpose(StrEnum):
    """Purposes for single-use activation and reset codes (SRS Section 6.1)."""

    ACTIVATION = "ACTIVATION"
    RESET = "RESET"
