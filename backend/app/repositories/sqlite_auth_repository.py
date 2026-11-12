"""SQLite authentication and session repository implementation.

Provides durable, thread-safe persistence for student accounts, salted password hashes,
and cryptographic session token hashes with automatic table creation and WAL mode.
"""
from contextlib import contextmanager
from datetime import datetime, timezone
import logging
from pathlib import Path
import re
import sqlite3
import threading
from typing import Generator, Optional, Union

from backend.app.repositories.base import AuthRepository, SessionRecord, UserRecord

logger = logging.getLogger(__name__)

_UID_CLEAN_REGEX = re.compile(r"[^a-zA-Z0-9_\-]")

INIT_AUTH_STATEMENTS = [
    """
    CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        display_name TEXT,
        email_verified INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
    );
    """,
    """
    CREATE TABLE IF NOT EXISTS user_sessions (
        token_hash TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        created_at TEXT NOT NULL,
        expires_at REAL NOT NULL,
        is_revoked INTEGER NOT NULL DEFAULT 0,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    """,
    """
    CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
    """,
    """
    CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON user_sessions(user_id);
    """,
    """
    CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON user_sessions(expires_at);
    """,
]


def get_default_sqlite_db_path() -> Path:
    """Resolve default SQLite database path relative to project package structure."""
    base_dir = Path(__file__).resolve().parent.parent / "data"
    return base_dir / "thought_trace_local.db"


class SqliteAuthRepository(AuthRepository):
    """Thread-safe SQLite repository for user accounts and server-side sessions."""

    def __init__(
        self,
        db_path: Optional[Union[str, Path]] = None,
        timeout_seconds: float = 10.0,
    ):
        if db_path is None:
            self.db_path = get_default_sqlite_db_path()
        elif str(db_path) == ":memory:":
            self.db_path = Path(":memory:")
        else:
            self.db_path = Path(db_path).resolve()

        self.timeout_seconds = timeout_seconds
        self._local = threading.local()
        self._init_lock = threading.Lock()
        self._initialized = False

        self._ensure_schema()

    def _ensure_schema(self) -> None:
        """Create tables and indexes if they do not exist."""
        with self._init_lock:
            if self._initialized:
                return

            if str(self.db_path) != ":memory:":
                self.db_path.parent.mkdir(parents=True, exist_ok=True)

            with self._get_connection() as conn:
                cursor = conn.cursor()
                for stmt in INIT_AUTH_STATEMENTS:
                    cursor.execute(stmt)
                conn.commit()

            self._initialized = True

    @contextmanager
    def _get_connection(self) -> Generator[sqlite3.Connection, None, None]:
        """Obtain thread-local SQLite connection with WAL mode and foreign keys enabled."""
        if str(self.db_path) == ":memory:":
            if not hasattr(self._local, "conn") or self._local.conn is None:
                conn = sqlite3.connect(
                    ":memory:",
                    timeout=self.timeout_seconds,
                    check_same_thread=False,
                )
                conn.row_factory = sqlite3.Row
                conn.execute("PRAGMA foreign_keys = ON;")
                self._local.conn = conn
            yield self._local.conn
            return

        conn = sqlite3.connect(
            str(self.db_path),
            timeout=self.timeout_seconds,
        )
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON;")
        try:
            conn.execute("PRAGMA journal_mode = WAL;")
        except Exception:
            pass

        try:
            yield conn
        finally:
            conn.close()

    def create_user(
        self,
        email: str,
        password_hash: str,
        display_name: Optional[str] = None,
    ) -> UserRecord:
        normalized_email = email.strip().lower()

        local_part = normalized_email.split("@")[0] or "student"
        sanitized = _UID_CLEAN_REGEX.sub("_", local_part)[:32] or "student"
        user_id = f"usr_{sanitized}"

        now = datetime.now(timezone.utc).isoformat()

        with self._get_connection() as conn:
            cursor = conn.cursor()

            # Check if email exists
            cursor.execute("SELECT id FROM users WHERE email = ?;", (normalized_email,))
            if cursor.fetchone() is not None:
                raise ValueError(f"User with email '{normalized_email}' already exists.")

            # Ensure UID uniqueness
            candidate_id = user_id
            suffix = 1
            while True:
                cursor.execute("SELECT id FROM users WHERE id = ?;", (candidate_id,))
                if cursor.fetchone() is None:
                    break
                candidate_id = f"usr_{sanitized}_{suffix}"
                suffix += 1

            cursor.execute(
                """
                INSERT INTO users (id, email, password_hash, display_name, email_verified, created_at)
                VALUES (?, ?, ?, ?, 1, ?);
                """,
                (candidate_id, normalized_email, password_hash, display_name or local_part, now),
            )
            conn.commit()

            return UserRecord(
                id=candidate_id,
                email=normalized_email,
                password_hash=password_hash,
                display_name=display_name or local_part,
                email_verified=True,
                created_at=now,
            )

    def get_user_by_email(self, email: str) -> Optional[UserRecord]:
        normalized = email.strip().lower()
        with self._get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute(
                """
                SELECT id, email, password_hash, display_name, email_verified, created_at
                FROM users WHERE email = ?;
                """,
                (normalized,),
            )
            row = cursor.fetchone()
            if not row:
                return None
            return UserRecord(
                id=row["id"],
                email=row["email"],
                password_hash=row["password_hash"],
                display_name=row["display_name"],
                email_verified=bool(row["email_verified"]),
                created_at=row["created_at"],
            )

    def get_user_by_id(self, user_id: str) -> Optional[UserRecord]:
        with self._get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute(
                """
                SELECT id, email, password_hash, display_name, email_verified, created_at
                FROM users WHERE id = ?;
                """,
                (user_id,),
            )
            row = cursor.fetchone()
            if not row:
                return None
            return UserRecord(
                id=row["id"],
                email=row["email"],
                password_hash=row["password_hash"],
                display_name=row["display_name"],
                email_verified=bool(row["email_verified"]),
                created_at=row["created_at"],
            )

    def create_session(
        self,
        user_id: str,
        token_hash: str,
        expires_at: float,
    ) -> SessionRecord:
        now = datetime.now(timezone.utc).isoformat()
        with self._get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute(
                """
                INSERT INTO user_sessions (token_hash, user_id, created_at, expires_at, is_revoked)
                VALUES (?, ?, ?, ?, 0);
                """,
                (token_hash, user_id, now, expires_at),
            )
            conn.commit()
            return SessionRecord(
                token_hash=token_hash,
                user_id=user_id,
                created_at=now,
                expires_at=expires_at,
                is_revoked=False,
            )

    def get_session(self, token_hash: str) -> Optional[SessionRecord]:
        with self._get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute(
                """
                SELECT token_hash, user_id, created_at, expires_at, is_revoked
                FROM user_sessions WHERE token_hash = ?;
                """,
                (token_hash,),
            )
            row = cursor.fetchone()
            if not row:
                return None
            return SessionRecord(
                token_hash=row["token_hash"],
                user_id=row["user_id"],
                created_at=row["created_at"],
                expires_at=float(row["expires_at"]),
                is_revoked=bool(row["is_revoked"]),
            )

    def revoke_session(self, token_hash: str) -> bool:
        with self._get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute(
                "UPDATE user_sessions SET is_revoked = 1 WHERE token_hash = ?;",
                (token_hash,),
            )
            conn.commit()
            return cursor.rowcount > 0

    def revoke_all_user_sessions(self, user_id: str) -> int:
        with self._get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute(
                "UPDATE user_sessions SET is_revoked = 1 WHERE user_id = ? AND is_revoked = 0;",
                (user_id,),
            )
            conn.commit()
            return cursor.rowcount

    def close(self) -> None:
        """Close connection if open."""
        if hasattr(self._local, "conn") and self._local.conn is not None:
            try:
                self._local.conn.close()
            except Exception:
                pass
            self._local.conn = None
