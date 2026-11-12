"""Cryptographic utilities for password hashing and session token management.

Implements:
1. Standard PBKDF2-HMAC-SHA256 password hashing with 600,000 iterations (OWASP recommendation)
   and a cryptographically secure 16-byte random salt.
2. Constant-time password verification via hmac.compare_digest.
3. Cryptographically secure 256-bit session token generation via secrets.token_urlsafe.
4. SHA-256 session token hashing for secure database storage.
"""
import hashlib
import hmac
import secrets
from typing import Tuple

PBKDF2_ALGORITHM = "sha256"
PBKDF2_ITERATIONS = 600000
SALT_BYTES = 16
HASH_PREFIX = "pbkdf2_sha256"


def hash_password(password: str) -> str:
    """Hash a plaintext password using salted PBKDF2-HMAC-SHA256.

    Returns:
        Formatted string: 'pbkdf2_sha256:<iterations>:<salt_hex>:<hash_hex>'
    """
    if not password:
        raise ValueError("Password cannot be empty")
    salt = secrets.token_hex(SALT_BYTES)
    dk = hashlib.pbkdf2_hmac(
        PBKDF2_ALGORITHM,
        password.encode("utf-8"),
        salt.encode("utf-8"),
        PBKDF2_ITERATIONS,
    )
    return f"{HASH_PREFIX}:{PBKDF2_ITERATIONS}:{salt}:{dk.hex()}"


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify a plaintext password against a stored PBKDF2 hash using constant-time comparison."""
    if not plain_password or not hashed_password:
        return False

    try:
        parts = hashed_password.split(":")
        if len(parts) != 4 or parts[0] != HASH_PREFIX:
            return False

        iterations = int(parts[1])
        salt = parts[2]
        expected_dk = bytes.fromhex(parts[3])

        actual_dk = hashlib.pbkdf2_hmac(
            PBKDF2_ALGORITHM,
            plain_password.encode("utf-8"),
            salt.encode("utf-8"),
            iterations,
        )
        return hmac.compare_digest(actual_dk, expected_dk)
    except Exception:
        return False


def generate_session_token() -> Tuple[str, str]:
    """Generate a high-entropy session token and its SHA-256 storage hash.

    Returns:
        Tuple of (raw_bearer_token, sha256_hash_for_storage)
    """
    raw_token = "tt_sess_" + secrets.token_urlsafe(32)
    token_hash = hash_token(raw_token)
    return raw_token, token_hash


def hash_token(raw_token: str) -> str:
    """Compute the SHA-256 hex digest of a raw bearer token for safe database lookups."""
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
