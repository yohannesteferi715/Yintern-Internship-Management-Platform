"""Cryptographic helpers for passwords, activation/reset codes, and session tokens."""

import hashlib
import hmac
import secrets
import uuid

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError

from app.models.enums import CodePurpose

# 31-character alphabet strictly excluding look-alike characters: 0, O, 1, I, L (FR-IAM-06)
CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"
CODE_LENGTH = 8

_password_hasher = PasswordHasher()


def hash_password(plain_password: str) -> str:
    """Hash a password using Argon2id with a cryptographic salt (FR-IAM-02)."""
    return _password_hasher.hash(plain_password)


def verify_password(plain_password: str, password_hash: str) -> bool:
    """Verify a plaintext password against a stored Argon2id hash."""
    try:
        return _password_hasher.verify(password_hash, plain_password)
    except (VerifyMismatchError, InvalidHashError, VerificationError):
        return False


def generate_activation_code() -> str:
    """Generate an 8-character code formatted as XXXX-XXXX using CSPRNG (FR-IAM-06)."""
    raw = "".join(secrets.choice(CODE_ALPHABET) for _ in range(CODE_LENGTH))
    return f"{raw[:4]}-{raw[4:]}"


def normalize_activation_code(raw_code: str) -> str:
    """Normalize user-entered code by stripping separators/spaces and uppercasing."""
    return raw_code.replace("-", "").replace(" ", "").strip().upper()


def compute_code_hmac(
    user_id: uuid.UUID,
    purpose: CodePurpose,
    raw_code: str,
    secret: str,
) -> str:
    """Compute keyed HMAC-SHA256 digest bound to user_id and purpose (FR-IAM-07)."""
    normalized = normalize_activation_code(raw_code)
    message = f"{user_id}:{purpose.value}:{normalized}".encode("utf-8")
    return hmac.new(secret.encode("utf-8"), message, hashlib.sha256).hexdigest()


def verify_code_hmac(
    user_id: uuid.UUID,
    purpose: CodePurpose,
    raw_code: str,
    expected_hmac: str,
    secret: str,
) -> bool:
    """Constant-time verification of a submitted activation or reset code."""
    candidate = compute_code_hmac(user_id=user_id, purpose=purpose, raw_code=raw_code, secret=secret)
    return hmac.compare_digest(candidate, expected_hmac)


def generate_session_token() -> str:
    """Generate a high-entropy opaque bearer session token."""
    return secrets.token_urlsafe(32)


def hash_session_token(token: str, secret: str) -> str:
    """Hash a bearer session token with keyed HMAC-SHA256 before persistence."""
    return hmac.new(secret.encode("utf-8"), token.encode("utf-8"), hashlib.sha256).hexdigest()
