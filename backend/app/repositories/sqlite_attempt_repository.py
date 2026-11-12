"""SQLite-backed attempt repository implementation for durable local development.

Provides durable, transactional persistence for student coding attempt sessions,
reflections, Likert ratings, and active-attempt leases across backend restarts.
Enforces the single-active-attempt invariant at the database engine level via
a partial unique index on (student_id) WHERE status = 'in_progress'.
"""
from contextlib import contextmanager
from datetime import datetime, timezone
import json
import logging
from pathlib import Path
import sqlite3
import threading
from typing import Any, Generator, List, Optional, Tuple, Union
import uuid

from backend.app.repositories.base import ActiveAttemptConflictError, AttemptRepository
from backend.app.schemas.attempt import (
    AIAssistanceLevel,
    AttemptCreateRequest,
    AttemptEventSchema,
    AttemptEventType,
    AttemptProvenance,
    AttemptResponse,
    AttemptStatus,
    AttemptUpdateRequest,
    SubmissionOutcome,
)

logger = logging.getLogger(__name__)

SCHEMA_VERSION = 1

INIT_STATEMENTS = [
    """
    CREATE TABLE IF NOT EXISTS schema_versions (
        version INTEGER PRIMARY KEY,
        applied_at TEXT NOT NULL
    );
    """,
    """
    CREATE TABLE IF NOT EXISTS attempts (
        id TEXT PRIMARY KEY,
        student_id TEXT NOT NULL,
        problem_id TEXT NOT NULL,
        assessment_profile_id TEXT,
        status TEXT NOT NULL,
        outcome TEXT NOT NULL,
        elapsed_time_seconds INTEGER NOT NULL,
        active_time_seconds INTEGER,
        failed_submissions INTEGER,
        confidence_rating INTEGER,
        perceived_difficulty_rating INTEGER,
        ai_assistance_level TEXT NOT NULL,
        ai_assistance_notes TEXT,
        provenance TEXT NOT NULL,
        student_notes TEXT,
        events_json TEXT NOT NULL DEFAULT '[]',
        started_at TEXT NOT NULL,
        completed_at TEXT
    );
    """,
    """
    CREATE INDEX IF NOT EXISTS idx_attempts_student_started
    ON attempts(student_id, started_at DESC);
    """,
    """
    CREATE INDEX IF NOT EXISTS idx_attempts_student_problem
    ON attempts(student_id, problem_id);
    """,
    """
    CREATE UNIQUE INDEX IF NOT EXISTS uq_attempts_student_active
    ON attempts(student_id) WHERE status = 'in_progress';
    """,
]


def get_default_sqlite_db_path() -> Path:
    """Resolve default SQLite database path relative to project package structure."""
    base_dir = Path(__file__).resolve().parent.parent / "data"
    return base_dir / "thought_trace_local.db"


class SqliteAttemptRepository(AttemptRepository):
    """Thread-safe SQLite attempt repository enforcing strict student tenant isolation."""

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
        self._is_memory = str(self.db_path) == ":memory:"
        self._lock = threading.Lock()

        if not self._is_memory:
            self.db_path.parent.mkdir(parents=True, exist_ok=True)

        self._memory_conn: Optional[sqlite3.Connection] = None
        if self._is_memory:
            self._memory_conn = sqlite3.connect(
                ":memory:",
                timeout=self.timeout_seconds,
                check_same_thread=False,
            )
            self._memory_conn.row_factory = sqlite3.Row
            self._memory_conn.execute("PRAGMA foreign_keys = ON;")
            self._memory_conn.execute(f"PRAGMA busy_timeout = {int(self.timeout_seconds * 1000)};")

        self._init_db()

    @contextmanager
    def _get_connection(self) -> Generator[sqlite3.Connection, None, None]:
        """Provide a thread-safe SQLite connection with foreign keys and busy timeout enabled."""
        if self._is_memory and self._memory_conn is not None:
            with self._lock:
                yield self._memory_conn
        else:
            conn = sqlite3.connect(
                str(self.db_path),
                timeout=self.timeout_seconds,
            )
            conn.row_factory = sqlite3.Row
            conn.execute("PRAGMA foreign_keys = ON;")
            conn.execute(f"PRAGMA busy_timeout = {int(self.timeout_seconds * 1000)};")
            try:
                yield conn
            finally:
                conn.close()

    def _init_db(self) -> None:
        """Safely initialize tables, indexes, and schema versioning."""
        if not self._is_memory and self.db_path.exists() and self.db_path.stat().st_size > 0:
            self._check_integrity()

        with self._get_connection() as conn:
            if not self._is_memory:
                try:
                    conn.execute("PRAGMA journal_mode = WAL;")
                except sqlite3.DatabaseError as err:
                    logger.warning("Could not set WAL mode (file locked or unsupported): %s", err)

            with conn:
                for stmt in INIT_STATEMENTS:
                    conn.execute(stmt)

                cur = conn.execute(
                    "SELECT version FROM schema_versions WHERE version = ?",
                    (SCHEMA_VERSION,),
                )
                if cur.fetchone() is None:
                    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
                    conn.execute(
                        "INSERT INTO schema_versions (version, applied_at) VALUES (?, ?)",
                        (SCHEMA_VERSION, now_iso),
                    )

    def _check_integrity(self) -> None:
        """Run PRAGMA quick_check to verify database file health without resetting data."""
        try:
            conn = sqlite3.connect(str(self.db_path), timeout=self.timeout_seconds)
            try:
                cur = conn.execute("PRAGMA quick_check;")
                row = cur.fetchone()
                if not row or row[0] != "ok":
                    msg = row[0] if row else "unknown error"
                    raise RuntimeError(f"Database integrity check failed: {msg}")
            finally:
                conn.close()
        except sqlite3.DatabaseError as err:
            logger.error("Corrupt or invalid SQLite database detected at %s: %s", self.db_path, err)
            raise RuntimeError(
                f"SQLite database at '{self.db_path}' is corrupt or unreadable: {err}"
            ) from err

    def get_active_for_student(
        self,
        student_id: str,
    ) -> Optional[AttemptResponse]:
        """Retrieve the currently active (in_progress) attempt for student_id, if any."""
        sql = """
        SELECT * FROM attempts
        WHERE student_id = ? AND status = ?
        LIMIT 1;
        """
        with self._get_connection() as conn:
            cur = conn.execute(sql, (student_id, AttemptStatus.IN_PROGRESS.value))
            row = cur.fetchone()
            if row is None:
                return None
            return self._row_to_attempt(row)

    def create(
        self,
        student_id: str,
        create_data: AttemptCreateRequest,
        enforce_single_active: bool = False,
    ) -> AttemptResponse:
        """Create and persist an in-progress attempt session in SQLite.

        Atomic Concurrency Guarantee:
        The database schema enforces a partial unique index on (student_id) WHERE status = 'in_progress'.
        Any race condition attempting to create two concurrent active sessions for the same student
        raises ActiveAttemptConflictError at the database engine level.
        """
        now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        timestamp_part = int(datetime.now(timezone.utc).timestamp())
        attempt_id = f"att_{timestamp_part}_{uuid.uuid4().hex[:8]}"

        start_event = AttemptEventSchema(
            id=f"evt_{uuid.uuid4().hex[:8]}",
            attemptId=attempt_id,
            eventType=AttemptEventType.STARTED,
            timestamp=now_iso,
        )

        attempt = AttemptResponse(
            id=attempt_id,
            studentId=student_id,
            problemId=create_data.problem_id,
            assessmentProfileId=create_data.assessment_profile_id,
            status=AttemptStatus.IN_PROGRESS,
            outcome=SubmissionOutcome.UNVERIFIED,
            elapsedTimeSeconds=0,
            activeTimeSeconds=None,
            failedSubmissions=None,
            confidenceRating=None,
            perceivedDifficultyRating=None,
            aiAssistanceLevel=AIAssistanceLevel.NONE,
            aiAssistanceNotes=None,
            provenance=AttemptProvenance.SELF_REPORTED,
            studentNotes=None,
            events=[start_event],
            startedAt=now_iso,
            completedAt=None,
        )

        events_json = json.dumps([e.model_dump(by_alias=True) for e in attempt.events])

        if enforce_single_active:
            existing_active = self.get_active_for_student(student_id)
            if existing_active:
                raise ActiveAttemptConflictError(student_id, existing_active.id)

        sql = """
        INSERT INTO attempts (
            id, student_id, problem_id, assessment_profile_id,
            status, outcome, elapsed_time_seconds, active_time_seconds,
            failed_submissions, confidence_rating, perceived_difficulty_rating,
            ai_assistance_level, ai_assistance_notes, provenance,
            student_notes, events_json, started_at, completed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
        """
        params = (
            attempt.id,
            attempt.student_id,
            attempt.problem_id,
            attempt.assessment_profile_id,
            attempt.status.value,
            attempt.outcome.value,
            attempt.elapsed_time_seconds,
            attempt.active_time_seconds,
            attempt.failed_submissions,
            attempt.confidence_rating,
            attempt.perceived_difficulty_rating,
            attempt.ai_assistance_level.value,
            attempt.ai_assistance_notes,
            attempt.provenance.value,
            attempt.student_notes,
            events_json,
            attempt.started_at,
            attempt.completed_at,
        )

        try:
            with self._get_connection() as conn:
                conn.execute("BEGIN IMMEDIATE;")
                try:
                    conn.execute(sql, params)
                    conn.commit()
                except Exception:
                    conn.rollback()
                    raise
        except sqlite3.IntegrityError as err:
            err_str = str(err).lower()
            if "uq_attempts_student_active" in err_str or "unique" in err_str:
                existing = self.get_active_for_student(student_id)
                active_id = existing.id if existing else "unknown"
                raise ActiveAttemptConflictError(student_id, active_id) from err
            raise

        return attempt

    def get_by_id(
        self,
        student_id: str,
        attempt_id: str,
    ) -> Optional[AttemptResponse]:
        """Look up attempt by ID, enforcing student tenant ownership."""
        sql = """
        SELECT * FROM attempts
        WHERE id = ? AND student_id = ?
        LIMIT 1;
        """
        with self._get_connection() as conn:
            cur = conn.execute(sql, (attempt_id, student_id))
            row = cur.fetchone()
            if row is None:
                return None
            return self._row_to_attempt(row)

    def update(
        self,
        student_id: str,
        attempt_id: str,
        update_data: AttemptUpdateRequest,
    ) -> Optional[AttemptResponse]:
        """Update existing attempt, validating ownership, domain invariants, and atomic lease release."""
        existing = self.get_by_id(student_id=student_id, attempt_id=attempt_id)
        if existing is None:
            return None

        # Cross-field timing check between incoming updates and existing record
        new_elapsed = (
            update_data.elapsed_time_seconds
            if update_data.elapsed_time_seconds is not None
            else existing.elapsed_time_seconds
        )
        new_active = (
            update_data.active_time_seconds
            if update_data.active_time_seconds is not None
            else existing.active_time_seconds
        )

        if new_active is not None and new_active > new_elapsed:
            raise ValueError(
                f"activeTimeSeconds ({new_active}) cannot exceed elapsedTimeSeconds ({new_elapsed})"
            )

        new_status = update_data.status if update_data.status is not None else existing.status
        new_outcome = update_data.outcome if update_data.outcome is not None else existing.outcome

        # Terminal state domain invariant: completed attempt cannot have unverified outcome
        if new_status == AttemptStatus.COMPLETED and new_outcome == SubmissionOutcome.UNVERIFIED:
            raise ValueError("Completed attempt outcome cannot be 'unverified'")

        # In-progress domain invariant: in-progress attempts cannot declare final evaluated outcomes
        if new_status == AttemptStatus.IN_PROGRESS and new_outcome != SubmissionOutcome.UNVERIFIED:
            raise ValueError("In-progress attempts cannot declare final evaluated outcomes")

        now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        events = list(existing.events)
        completed_at = existing.completed_at

        if update_data.status == AttemptStatus.COMPLETED and existing.status != AttemptStatus.COMPLETED:
            if completed_at is None:
                completed_at = now_iso
            events.append(
                AttemptEventSchema(
                    id=f"evt_{uuid.uuid4().hex[:8]}",
                    attemptId=attempt_id,
                    eventType=AttemptEventType.COMPLETED,
                    timestamp=now_iso,
                )
            )
        elif update_data.status == AttemptStatus.ABANDONED and existing.status != AttemptStatus.ABANDONED:
            events.append(
                AttemptEventSchema(
                    id=f"evt_{uuid.uuid4().hex[:8]}",
                    attemptId=attempt_id,
                    eventType=AttemptEventType.ABANDONED,
                    timestamp=now_iso,
                )
            )

        updated = AttemptResponse(
            id=existing.id,
            studentId=existing.student_id,
            problemId=existing.problem_id,
            assessmentProfileId=existing.assessment_profile_id,
            status=new_status,
            outcome=new_outcome,
            elapsedTimeSeconds=new_elapsed,
            activeTimeSeconds=new_active,
            failedSubmissions=(
                update_data.failed_submissions
                if update_data.failed_submissions is not None
                else existing.failed_submissions
            ),
            confidenceRating=(
                update_data.confidence_rating
                if update_data.confidence_rating is not None
                else existing.confidence_rating
            ),
            perceivedDifficultyRating=(
                update_data.perceived_difficulty_rating
                if update_data.perceived_difficulty_rating is not None
                else existing.perceived_difficulty_rating
            ),
            aiAssistanceLevel=(
                update_data.ai_assistance_level
                if update_data.ai_assistance_level is not None
                else existing.ai_assistance_level
            ),
            aiAssistanceNotes=(
                update_data.ai_assistance_notes
                if update_data.ai_assistance_notes is not None
                else existing.ai_assistance_notes
            ),
            provenance=existing.provenance,
            studentNotes=(
                update_data.student_notes
                if update_data.student_notes is not None
                else existing.student_notes
            ),
            events=events,
            startedAt=existing.started_at,
            completedAt=completed_at,
        )

        events_json = json.dumps([e.model_dump(by_alias=True) for e in updated.events])

        sql = """
        UPDATE attempts SET
            status = ?,
            outcome = ?,
            elapsed_time_seconds = ?,
            active_time_seconds = ?,
            failed_submissions = ?,
            confidence_rating = ?,
            perceived_difficulty_rating = ?,
            ai_assistance_level = ?,
            ai_assistance_notes = ?,
            student_notes = ?,
            events_json = ?,
            completed_at = ?
        WHERE id = ? AND student_id = ?;
        """
        params = (
            updated.status.value,
            updated.outcome.value,
            updated.elapsed_time_seconds,
            updated.active_time_seconds,
            updated.failed_submissions,
            updated.confidence_rating,
            updated.perceived_difficulty_rating,
            updated.ai_assistance_level.value,
            updated.ai_assistance_notes,
            updated.student_notes,
            events_json,
            updated.completed_at,
            attempt_id,
            student_id,
        )

        try:
            with self._get_connection() as conn:
                conn.execute("BEGIN IMMEDIATE;")
                try:
                    conn.execute(sql, params)
                    conn.commit()
                except Exception:
                    conn.rollback()
                    raise
        except sqlite3.IntegrityError as err:
            err_str = str(err).lower()
            if "uq_attempts_student_active" in err_str or "unique" in err_str:
                existing_active = self.get_active_for_student(student_id)
                active_id = existing_active.id if existing_active else "unknown"
                raise ActiveAttemptConflictError(student_id, active_id) from err
            raise

        return updated

    def list_by_student(
        self,
        student_id: str,
        problem_id: Optional[str] = None,
        status: Optional[AttemptStatus] = None,
        limit: int = 20,
        offset: int = 0,
    ) -> Tuple[List[AttemptResponse], int]:
        """List attempts strictly scoped to student_id, ordered by started_at DESC."""
        where_clauses = ["student_id = ?"]
        params: List[Any] = [student_id]

        if problem_id is not None:
            where_clauses.append("problem_id = ?")
            params.append(problem_id)

        if status is not None:
            where_clauses.append("status = ?")
            params.append(status.value)

        where_sql = " AND ".join(where_clauses)

        count_sql = f"SELECT COUNT(*) FROM attempts WHERE {where_sql};"
        query_sql = f"""
        SELECT * FROM attempts
        WHERE {where_sql}
        ORDER BY started_at DESC
        LIMIT ? OFFSET ?;
        """

        with self._get_connection() as conn:
            cur = conn.execute(count_sql, params)
            total = cur.fetchone()[0]

            page_params = list(params) + [limit, offset]
            cur = conn.execute(query_sql, page_params)
            rows = cur.fetchall()
            items = [self._row_to_attempt(r) for r in rows]

            return items, total

    def get_all_for_student(
        self,
        student_id: str,
    ) -> List[AttemptResponse]:
        """Retrieve complete attempt history for student in chronological order."""
        sql = """
        SELECT * FROM attempts
        WHERE student_id = ?
        ORDER BY started_at ASC;
        """
        with self._get_connection() as conn:
            cur = conn.execute(sql, (student_id,))
            rows = cur.fetchall()
            return [self._row_to_attempt(r) for r in rows]

    def clear(self) -> None:
        """Clear all stored attempts (useful for deterministic tests)."""
        with self._get_connection() as conn:
            with conn:
                conn.execute("DELETE FROM attempts;")

    def close(self) -> None:
        """Close persistent memory connection if applicable."""
        if self._is_memory and self._memory_conn is not None:
            try:
                self._memory_conn.close()
            except Exception:
                pass
            self._memory_conn = None

    def _row_to_attempt(self, row: sqlite3.Row) -> AttemptResponse:
        """Deserialize a SQLite row into an authoritative AttemptResponse model."""
        events_raw = row["events_json"]
        events: List[AttemptEventSchema] = []
        if events_raw:
            try:
                events_list = json.loads(events_raw)
                events = [AttemptEventSchema.model_validate(e) for e in events_list]
            except Exception as e:
                logger.warning("Failed to deserialize attempt events for %s: %s", row["id"], e)

        return AttemptResponse(
            id=row["id"],
            studentId=row["student_id"],
            problemId=row["problem_id"],
            assessmentProfileId=row["assessment_profile_id"],
            status=AttemptStatus(row["status"]),
            outcome=SubmissionOutcome(row["outcome"]),
            elapsedTimeSeconds=row["elapsed_time_seconds"],
            activeTimeSeconds=row["active_time_seconds"],
            failedSubmissions=row["failed_submissions"],
            confidenceRating=row["confidence_rating"],
            perceivedDifficultyRating=row["perceived_difficulty_rating"],
            aiAssistanceLevel=AIAssistanceLevel(row["ai_assistance_level"]),
            aiAssistanceNotes=row["ai_assistance_notes"],
            provenance=AttemptProvenance(row["provenance"]),
            studentNotes=row["student_notes"],
            events=events,
            startedAt=row["started_at"],
            completedAt=row["completed_at"],
        )
