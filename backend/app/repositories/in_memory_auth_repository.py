"""In-memory authentication repository implementation for test isolation and mock execution."""
from datetime import datetime, timezone
import re
import threading
from typing import Dict, Optional

from backend.app.repositories.base import AuthRepository, SessionRecord, UserRecord

_UID_CLEAN_REGEX = re.compile(r"[^a-zA-Z0-9_\-]")


class InMemoryAuthRepository(AuthRepository):
    """Thread-safe in-memory user and session store for test isolation."""

    def __init__(self):
        self._lock = threading.Lock()
        self._users_by_id: Dict[str, UserRecord] = {}
        self._users_by_email: Dict[str, UserRecord] = {}
        self._sessions_by_hash: Dict[str, SessionRecord] = {}

    def create_user(
        self,
        email: str,
        password_hash: str,
        display_name: Optional[str] = None,
    ) -> UserRecord:
        normalized_email = email.strip().lower()
        with self._lock:
            if normalized_email in self._users_by_email:
                raise ValueError(f"User with email '{normalized_email}' already exists.")

            local_part = normalized_email.split("@")[0] or "student"
            sanitized = _UID_CLEAN_REGEX.sub("_", local_part)[:32] or "student"
            user_id = f"usr_{sanitized}"
            suffix = 1
            while user_id in self._users_by_id:
                user_id = f"usr_{sanitized}_{suffix}"
                suffix += 1

            now = datetime.now(timezone.utc).isoformat()
            user = UserRecord(
                id=user_id,
                email=normalized_email,
                password_hash=password_hash,
                display_name=display_name or local_part,
                email_verified=True,
                created_at=now,
            )
            self._users_by_id[user.id] = user
            self._users_by_email[normalized_email] = user
            return user

    def get_user_by_email(self, email: str) -> Optional[UserRecord]:
        normalized = email.strip().lower()
        with self._lock:
            return self._users_by_email.get(normalized)

    def get_user_by_id(self, user_id: str) -> Optional[UserRecord]:
        with self._lock:
            return self._users_by_id.get(user_id)

    def create_session(
        self,
        user_id: str,
        token_hash: str,
        expires_at: float,
    ) -> SessionRecord:
        with self._lock:
            now = datetime.now(timezone.utc).isoformat()
            session = SessionRecord(
                token_hash=token_hash,
                user_id=user_id,
                created_at=now,
                expires_at=expires_at,
                is_revoked=False,
            )
            self._sessions_by_hash[token_hash] = session
            return session

    def get_session(self, token_hash: str) -> Optional[SessionRecord]:
        with self._lock:
            return self._sessions_by_hash.get(token_hash)

    def revoke_session(self, token_hash: str) -> bool:
        with self._lock:
            session = self._sessions_by_hash.get(token_hash)
            if session:
                session.is_revoked = True
                return True
            return False

    def revoke_all_user_sessions(self, user_id: str) -> int:
        with self._lock:
            count = 0
            for session in self._sessions_by_hash.values():
                if session.user_id == user_id and not session.is_revoked:
                    session.is_revoked = True
                    count += 1
            return count

    def clear(self) -> None:
        """Clear all stored state (for test cleanup)."""
        with self._lock:
            self._users_by_id.clear()
            self._users_by_email.clear()
            self._sessions_by_hash.clear()
