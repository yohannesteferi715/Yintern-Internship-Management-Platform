"""Unit tests for password hashing, activation code alphabet, and HMAC verification."""

import uuid

from app.core.security import (
    CODE_ALPHABET,
    compute_code_hmac,
    generate_activation_code,
    hash_password,
    normalize_activation_code,
    verify_code_hmac,
    verify_password,
)
from app.models.enums import CodePurpose


def test_argon2id_password_hashing_and_verification() -> None:
    """Verify passwords use Argon2id and never match plaintext or wrong values (FR-IAM-02)."""
    digest = hash_password("SecurePass123!")

    assert digest.startswith("$argon2id$")
    assert "SecurePass123!" not in digest
    assert verify_password("SecurePass123!", digest) is True
    assert verify_password("WrongPass123!", digest) is False


def test_activation_code_format_and_unambiguous_alphabet() -> None:
    """Verify XXXX-XXXX format and absence of 0/O/1/I/L look-alike chars (FR-IAM-06)."""
    forbidden = set("0O1IL")
    assert forbidden.isdisjoint(set(CODE_ALPHABET))

    for _ in range(200):
        code = generate_activation_code()
        assert len(code) == 9
        assert code[4] == "-"
        body = code.replace("-", "")
        assert len(body) == 8
        assert set(body).issubset(set(CODE_ALPHABET))
        assert forbidden.isdisjoint(set(body))


def test_code_hmac_binds_user_and_purpose_and_normalizes_input() -> None:
    """Verify HMAC normalization, user binding, and purpose binding (FR-IAM-07)."""
    user_id = uuid.uuid4()
    other_user_id = uuid.uuid4()
    secret = "test-hmac-secret-key"
    raw_code = "AB23-CD45"

    digest = compute_code_hmac(user_id, CodePurpose.ACTIVATION, raw_code, secret)

    assert len(digest) == 64
    assert raw_code not in digest
    assert verify_code_hmac(user_id, CodePurpose.ACTIVATION, " ab23 cd45 ", digest, secret) is True
    assert verify_code_hmac(user_id, CodePurpose.RESET, raw_code, digest, secret) is False
    assert verify_code_hmac(other_user_id, CodePurpose.ACTIVATION, raw_code, digest, secret) is False
    assert normalize_activation_code("ab23-cd45") == "AB23CD45"
