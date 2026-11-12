"""Authentication and identity claims schemas."""
from typing import Optional
from pydantic import BaseModel, Field, field_validator, model_validator


class UserClaims(BaseModel):
    """Authoritative user identity claims verified via token authentication."""
    uid: str = Field(..., description="Authoritative verified student user ID")
    email: Optional[str] = Field(default=None, description="User email address if present in token")
    email_verified: Optional[bool] = Field(default=False, description="Email verification status")
    display_name: Optional[str] = Field(default=None, description="User display name")
    auth_time: Optional[int] = Field(
        default=None, description="Unix timestamp of authentication event"
    )


class RegisterRequest(BaseModel):
    """Payload for student registration."""
    email: str = Field(..., description="Student email address")
    password: str = Field(..., min_length=6, max_length=128, description="Plaintext password")
    display_name: Optional[str] = Field(default=None, max_length=64, description="Optional display name")

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        trimmed = v.strip().lower()
        if not trimmed or "@" not in trimmed or "." not in trimmed.split("@")[-1]:
            raise ValueError("Please enter a valid email address.")
        return trimmed


class LoginRequest(BaseModel):
    """Payload for student authentication."""
    email: str = Field(..., description="Student email address")
    password: str = Field(..., description="Plaintext password")

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        trimmed = v.strip().lower()
        if not trimmed:
            raise ValueError("Please enter a valid email address.")
        return trimmed


class AuthResponse(BaseModel):
    """Response returned upon successful registration or sign in."""
    access_token: str = Field(..., description="Cryptographically secure Bearer session token")
    token_type: str = Field(default="bearer", description="Token type")
    user: UserClaims = Field(..., description="Verified user profile")
    session_token: Optional[str] = Field(default=None, description="Alias for access_token")

    @model_validator(mode="after")
    def populate_session_token(self) -> "AuthResponse":
        if self.session_token is None:
            self.session_token = self.access_token
        return self

