"""Local Token Authentication and Identity Verification for FastAPI routes."""
import logging
import time
from typing import Optional
from fastapi import Depends, Header, HTTPException, status

from backend.app.core.config import settings
from backend.app.core.security import hash_token
from backend.app.dependencies.repositories import get_auth_repository
from backend.app.repositories.base import AuthRepository
from backend.app.schemas.auth import UserClaims

logger = logging.getLogger(__name__)

# Designated development student credentials and identity
DEV_LOCAL_TOKEN = "dev-local-student-token-tt-2026"
DEV_LOCAL_STUDENT_ID = "usr_student_dev_local"
DEV_LOCAL_USER_CLAIMS = UserClaims(
    uid=DEV_LOCAL_STUDENT_ID,
    email="dev.student@thoughttrace.local",
    email_verified=True,
    display_name="Local Dev Student",
    auth_time=1700000000,
)


async def get_current_user(
    authorization: Optional[str] = Header(None),
    auth_repo: AuthRepository = Depends(get_auth_repository),
) -> UserClaims:
    """Extract and verify student session token from the Authorization header.

    Enforces that:
    1. Authorization header exists and has format 'Bearer <token>'.
    2. Token is non-empty and well-formed.
    3. Gated local development token maps to designated student identity ONLY if
       explicitly allowed and running in development mode.
    4. Mock testing token is accepted ONLY in test mode.
    5. All other tokens are cryptographically checked against the server-side session repository
       using SHA-256 token hashing.
    6. Arbitrary client-controlled token parsing (e.g. 'student:<uid>') is STRICTLY PROHIBITED.
    7. Expired or revoked sessions are rejected with HTTP 401 Unauthorized.
    """
    if not authorization:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing Authorization header",
            headers={"WWW-Authenticate": "Bearer"},
        )

    parts = authorization.split(" ", 1)
    if len(parts) != 2 or parts[0].lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Malformed Authorization header. Format must be 'Bearer <token>'",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = parts[1].strip()
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authorization token is empty",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # 1. Check for designated development credential
    if token == DEV_LOCAL_TOKEN:
        if settings.is_development and settings.ALLOW_DEV_LOCAL_AUTH:
            return DEV_LOCAL_USER_CLAIMS
        else:
            logger.warning(
                "Rejected development credential: dev local auth is disabled or not permitted"
            )
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Development credentials are not permitted in this environment",
                headers={"WWW-Authenticate": 'Bearer error="invalid_token"'},
            )

    # 2. Check for standard test mock token (only in test environment)
    if token == "valid_mock_token" and settings.is_testing:
        return UserClaims(
            uid="usr_verified_student_123",
            email="student@thoughttrace.dev",
            email_verified=True,
            display_name="Verified Student",
            auth_time=1791740000,
        )

    # 3. Look up token hash in server-side session store
    token_h = hash_token(token)
    session = auth_repo.get_session(token_h)

    if session is None:
        logger.warning("Rejected unknown or forged authorization token")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authorization token",
            headers={
                "WWW-Authenticate": 'Bearer error="invalid_token", error_description="The token is invalid"'
            },
        )

    if session.is_revoked:
        logger.warning("Rejected revoked session token")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authorization token has been revoked",
            headers={
                "WWW-Authenticate": 'Bearer error="invalid_token", error_description="The token has been revoked"'
            },
        )

    if session.expires_at < time.time():
        logger.warning("Rejected expired session token")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authorization token has expired",
            headers={
                "WWW-Authenticate": 'Bearer error="invalid_token", error_description="The token has expired"'
            },
        )

    user = auth_repo.get_user_by_id(session.user_id)
    if user is None:
        logger.warning("Session references nonexistent user ID: %s", session.user_id)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User identity associated with token not found",
            headers={"WWW-Authenticate": 'Bearer error="invalid_token"'},
        )

    return UserClaims(
        uid=user.id,
        email=user.email,
        email_verified=user.email_verified,
        display_name=user.display_name,
        auth_time=int(session.expires_at) - 7 * 86400,
    )
