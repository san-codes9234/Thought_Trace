"""Authentication and session management endpoints."""
import time
from typing import Optional
from fastapi import APIRouter, Depends, Header, HTTPException, status

from backend.app.core.security import (
    generate_session_token,
    hash_password,
    hash_token,
    verify_password,
)
from backend.app.dependencies.auth import get_current_user
from backend.app.dependencies.repositories import get_auth_repository
from backend.app.repositories.base import AuthRepository
from backend.app.schemas.auth import (
    AuthResponse,
    LoginRequest,
    RegisterRequest,
    UserClaims,
)

auth_router = APIRouter()

# Default session duration: 7 days
SESSION_DURATION_SECONDS = 7 * 86400


@auth_router.post(
    "/register",
    response_model=AuthResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register New Student Account",
    description="Registers a student user account and issues a cryptographically secure session token.",
)
async def register(
    payload: RegisterRequest,
    auth_repo: AuthRepository = Depends(get_auth_repository),
) -> AuthResponse:
    """Create a new student account with salted PBKDF2 password hashing."""
    existing_user = auth_repo.get_user_by_email(payload.email)
    if existing_user is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email address already exists.",
        )

    pwd_hash = hash_password(payload.password)
    user = auth_repo.create_user(
        email=payload.email,
        password_hash=pwd_hash,
        display_name=payload.display_name,
    )

    raw_token, token_hash = generate_session_token()
    expires_at = time.time() + SESSION_DURATION_SECONDS
    auth_repo.create_session(
        user_id=user.id,
        token_hash=token_hash,
        expires_at=expires_at,
    )

    user_claims = UserClaims(
        uid=user.id,
        email=user.email,
        email_verified=user.email_verified,
        display_name=user.display_name,
        auth_time=int(time.time()),
    )

    return AuthResponse(access_token=raw_token, user=user_claims)


@auth_router.post(
    "/login",
    response_model=AuthResponse,
    summary="Student Sign In",
    description="Authenticates student credentials and issues a cryptographically secure session token.",
)
async def login(
    payload: LoginRequest,
    auth_repo: AuthRepository = Depends(get_auth_repository),
) -> AuthResponse:
    """Verify student credentials using constant-time password hash comparison."""
    user = auth_repo.get_user_by_email(payload.email)
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    raw_token, token_hash = generate_session_token()
    expires_at = time.time() + SESSION_DURATION_SECONDS
    auth_repo.create_session(
        user_id=user.id,
        token_hash=token_hash,
        expires_at=expires_at,
    )

    user_claims = UserClaims(
        uid=user.id,
        email=user.email,
        email_verified=user.email_verified,
        display_name=user.display_name,
        auth_time=int(time.time()),
    )

    return AuthResponse(access_token=raw_token, user=user_claims)


@auth_router.post(
    "/logout",
    summary="Sign Out and Revoke Session",
    description="Revokes the active session token, immediately invalidating subsequent requests.",
)
async def logout(
    authorization: Optional[str] = Header(None),
    auth_repo: AuthRepository = Depends(get_auth_repository),
    current_user: UserClaims = Depends(get_current_user),
) -> dict:
    """Revoke active session token in the authentication repository."""
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
        auth_repo.revoke_session(hash_token(token))

    return {"detail": "Successfully logged out.", "status": "logged_out"}


@auth_router.get(
    "/me",
    response_model=UserClaims,
    summary="Get Authenticated User Identity",
    description="Returns verified identity claims from the cryptographically validated session token.",
)
async def get_me(
    current_user: UserClaims = Depends(get_current_user),
) -> UserClaims:
    """Return verified user claims for the authenticated caller."""
    return current_user
