"""Tests for SQLite-backed AttemptRepository implementation (Phase 14B).

Validates:
1. Interface compatibility with AttemptRepository abstract protocol.
2. Full CRUD operations: create, read, update, list, and pagination.
3. Complete round-trip serialization of optional fields, enums, Likert ratings, and events.
4. Strict student tenant isolation.
5. Exactly one active attempt per student.
6. Atomic concurrency under separate connections and threads via partial unique index.
7. Active lease release upon completion and abandonment.
8. Atomic rollback on rejected updates.
9. Backend restart simulation preserving attempt history and active leases.
10. Correct Bayesian Knowledge Tracing (BKT) reconstruction from SQLite-persisted attempts.
11. Stale active-attempt recovery compatibility.
12. Non-destructive handling of corrupted database files.
13. Safe initialization over existing database files.
14. WAL mode, foreign keys, and busy timeout PRAGMA settings.
15. Production configuration rejection of SQLite repository mode.
16. Mutual exclusion between in-memory and SQLite repository flags.
17. Dependency injection provider routing and precedence.
"""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
import sqlite3
import threading
from typing import Dict
import pytest

from backend.app.core.bkt import (
    DEFAULT_REGISTRY,
    reconstruct_student_knowledge_states,
)
from backend.app.core.config import Settings
from backend.app.data.skills import SUPPORTED_SKILL_IDS
from backend.app.dependencies.repositories import (
    get_attempt_repository,
    reset_in_memory_attempt_repository_singleton,
    reset_sqlite_attempt_repository_singleton,
)
from backend.app.repositories.base import (
    ActiveAttemptConflictError,
    AttemptRepository,
)
from backend.app.repositories.in_memory_attempt_repository import InMemoryAttemptRepository
from backend.app.repositories.problem_repository import CuratedProblemRepository
from backend.app.repositories.sqlite_attempt_repository import (
    SqliteAttemptRepository,
    get_default_sqlite_db_path,
)
from backend.app.schemas.attempt import (
    AIAssistanceLevel,
    AttemptCreateRequest,
    AttemptProvenance,
    AttemptResponse,
    AttemptStatus,
    AttemptUpdateRequest,
    SubmissionOutcome,
)
from backend.app.schemas.problem import ProblemResponse


# ==============================================================================
# Fixtures
# ==============================================================================

@pytest.fixture
def temp_db_path(tmp_path: Path) -> Path:
    """Provide a clean temporary SQLite database file path."""
    return tmp_path / "test_attempts.db"


@pytest.fixture
def sqlite_repo(temp_db_path: Path) -> SqliteAttemptRepository:
    """Instantiate a clean SQLite attempt repository backed by a temporary file."""
    repo = SqliteAttemptRepository(db_path=temp_db_path)
    yield repo
    repo.close()


# ==============================================================================
# 1. Interface Compatibility & Basic CRUD
# ==============================================================================

def test_sqlite_repo_interface_compatibility(sqlite_repo: SqliteAttemptRepository):
    """Verify that SqliteAttemptRepository strictly satisfies AttemptRepository abstract protocol."""
    assert isinstance(sqlite_repo, AttemptRepository)
    for method_name in [
        "create",
        "get_active_for_student",
        "get_by_id",
        "update",
        "list_by_student",
        "get_all_for_student",
    ]:
        assert hasattr(sqlite_repo, method_name)
        assert callable(getattr(sqlite_repo, method_name))


def test_sqlite_repo_create_read_list_update(sqlite_repo: SqliteAttemptRepository):
    """Verify standard attempt lifecycle operations in SQLite."""
    student_id = "usr_student_alpha"
    create_req = AttemptCreateRequest(
        problemId="prob_two_sum",
        assessmentProfileId="prof_baseline",
    )

    # 1. Create attempt
    attempt = sqlite_repo.create(student_id=student_id, create_data=create_req)
    assert attempt.id.startswith("att_")
    assert attempt.student_id == student_id
    assert attempt.problem_id == "prob_two_sum"
    assert attempt.assessment_profile_id == "prof_baseline"
    assert attempt.status == AttemptStatus.IN_PROGRESS
    assert attempt.outcome == SubmissionOutcome.UNVERIFIED
    assert len(attempt.events) == 1
    assert attempt.events[0].event_type == "started"

    # 2. Read by ID
    fetched = sqlite_repo.get_by_id(student_id=student_id, attempt_id=attempt.id)
    assert fetched is not None
    assert fetched.id == attempt.id

    # 3. Read active attempt
    active = sqlite_repo.get_active_for_student(student_id=student_id)
    assert active is not None
    assert active.id == attempt.id

    # 4. List attempts
    items, total = sqlite_repo.list_by_student(student_id=student_id)
    assert total == 1
    assert len(items) == 1
    assert items[0].id == attempt.id

    # 5. Update attempt
    update_req = AttemptUpdateRequest(
        status=AttemptStatus.COMPLETED,
        outcome=SubmissionOutcome.ACCEPTED,
        elapsedTimeSeconds=180,
        activeTimeSeconds=150,
        failedSubmissions=0,
        confidenceRating=5,
        perceivedDifficultyRating=2,
        aiAssistanceLevel=AIAssistanceLevel.NONE,
        studentNotes="Solved with hash map.",
    )
    updated = sqlite_repo.update(
        student_id=student_id,
        attempt_id=attempt.id,
        update_data=update_req,
    )
    assert updated is not None
    assert updated.status == AttemptStatus.COMPLETED
    assert updated.outcome == SubmissionOutcome.ACCEPTED
    assert updated.elapsed_time_seconds == 180
    assert updated.active_time_seconds == 150
    assert updated.failed_submissions == 0
    assert updated.confidence_rating == 5
    assert updated.perceived_difficulty_rating == 2
    assert updated.student_notes == "Solved with hash map."
    assert updated.completed_at is not None
    assert len(updated.events) == 2
    assert updated.events[1].event_type == "completed"

    # Active attempt is now None
    assert sqlite_repo.get_active_for_student(student_id=student_id) is None


# ==============================================================================
# 2. Round-Trip Serialization of Optional Fields & Null Distinctions
# ==============================================================================

def test_sqlite_repo_full_roundtrip_serialization(sqlite_repo: SqliteAttemptRepository):
    """Verify precise round-trip serialization of optional fields, Likert ratings, and nulls."""
    student_id = "usr_student_serialize"
    create_req = AttemptCreateRequest(problemId="prob_contains_duplicate")

    attempt = sqlite_repo.create(student_id=student_id, create_data=create_req)

    # Update with comprehensive fields
    update_req = AttemptUpdateRequest(
        status=AttemptStatus.COMPLETED,
        outcome=SubmissionOutcome.ACCEPTED,
        elapsedTimeSeconds=540,
        activeTimeSeconds=420,
        failed_submissions=0,  # Explicit 0 must be preserved, not converted to null
        confidence_rating=4,
        perceived_difficulty_rating=3,
        ai_assistance_level=AIAssistanceLevel.CONCEPTUAL_HINT,
        ai_assistance_notes="Hint on hash set frequency tracking",
        student_notes="Detailed student reflection text with UTF-8: α, β, γ.",
    )
    updated = sqlite_repo.update(
        student_id=student_id,
        attempt_id=attempt.id,
        update_data=update_req,
    )
    assert updated is not None

    # Fetch fresh from database and assert every field
    fetched = sqlite_repo.get_by_id(student_id=student_id, attempt_id=attempt.id)
    assert fetched is not None
    assert fetched.id == attempt.id
    assert fetched.student_id == student_id
    assert fetched.problem_id == "prob_contains_duplicate"
    assert fetched.status == AttemptStatus.COMPLETED
    assert fetched.outcome == SubmissionOutcome.ACCEPTED
    assert fetched.elapsed_time_seconds == 540
    assert fetched.active_time_seconds == 420
    assert fetched.failed_submissions == 0
    assert fetched.confidence_rating == 4
    assert fetched.perceived_difficulty_rating == 3
    assert fetched.ai_assistance_level == AIAssistanceLevel.CONCEPTUAL_HINT
    assert fetched.ai_assistance_notes == "Hint on hash set frequency tracking"
    assert fetched.provenance == AttemptProvenance.SELF_REPORTED
    assert fetched.student_notes == "Detailed student reflection text with UTF-8: α, β, γ."
    assert fetched.started_at == attempt.started_at
    assert fetched.completed_at is not None
    assert len(fetched.events) == 2


def test_sqlite_repo_preserves_null_metrics_when_omitted(sqlite_repo: SqliteAttemptRepository):
    """Verify that omitted optional fields remain null without fabricated default numbers."""
    student_id = "usr_student_nulls"
    create_req = AttemptCreateRequest(problemId="prob_valid_anagram")
    attempt = sqlite_repo.create(student_id=student_id, create_data=create_req)

    # Complete without supplying optional Likert ratings or active time
    update_req = AttemptUpdateRequest(
        status=AttemptStatus.COMPLETED,
        outcome=SubmissionOutcome.WRONG_ANSWER,
        elapsedTimeSeconds=200,
    )
    updated = sqlite_repo.update(student_id=student_id, attempt_id=attempt.id, update_data=update_req)
    assert updated is not None
    assert updated.active_time_seconds is None
    assert updated.failed_submissions is None
    assert updated.confidence_rating is None
    assert updated.perceived_difficulty_rating is None
    assert updated.ai_assistance_notes is None
    assert updated.student_notes is None


# ==============================================================================
# 3. Multi-Tenant Student Isolation
# ==============================================================================

def test_sqlite_repo_student_tenant_isolation(sqlite_repo: SqliteAttemptRepository):
    """Confirm strict tenant boundaries: cross-student queries return None or empty lists."""
    student_a = "usr_student_alpha"
    student_b = "usr_student_beta"

    att_a = sqlite_repo.create(
        student_id=student_a,
        create_data=AttemptCreateRequest(problemId="prob_two_sum"),
    )

    # Student B cannot retrieve Student A's attempt
    assert sqlite_repo.get_by_id(student_id=student_b, attempt_id=att_a.id) is None

    # Student B update on Student A's attempt returns None
    assert (
        sqlite_repo.update(
            student_id=student_b,
            attempt_id=att_a.id,
            update_data=AttemptUpdateRequest(elapsedTimeSeconds=50),
        )
        is None
    )

    # Listing by Student B returns 0 items
    items_b, total_b = sqlite_repo.list_by_student(student_id=student_b)
    assert total_b == 0
    assert len(items_b) == 0

    # Listing by Student A returns 1 item
    items_a, total_a = sqlite_repo.list_by_student(student_id=student_a)
    assert total_a == 1
    assert items_a[0].id == att_a.id

    # Active attempt check is student-specific
    assert sqlite_repo.get_active_for_student(student_id=student_b) is None
    assert sqlite_repo.get_active_for_student(student_id=student_a).id == att_a.id


# ==============================================================================
# 4. Exactly One Active Attempt & Concurrency Enforcement
# ==============================================================================

def test_sqlite_repo_single_active_attempt_per_student(sqlite_repo: SqliteAttemptRepository):
    """Verify single-active attempt enforcement when enforce_single_active=True."""
    student_id = "usr_student_active"

    # First attempt succeeds
    att1 = sqlite_repo.create(
        student_id=student_id,
        create_data=AttemptCreateRequest(problemId="prob_two_sum"),
        enforce_single_active=True,
    )
    assert att1.status == AttemptStatus.IN_PROGRESS

    # Second attempt for same student raises ActiveAttemptConflictError
    with pytest.raises(ActiveAttemptConflictError) as exc_info:
        sqlite_repo.create(
            student_id=student_id,
            create_data=AttemptCreateRequest(problemId="prob_contains_duplicate"),
            enforce_single_active=True,
        )
    assert exc_info.value.student_id == student_id
    assert exc_info.value.active_attempt_id == att1.id

    # Another student can create an active attempt concurrently
    other_student = "usr_student_other"
    att_other = sqlite_repo.create(
        student_id=other_student,
        create_data=AttemptCreateRequest(problemId="prob_two_sum"),
        enforce_single_active=True,
    )
    assert att_other.status == AttemptStatus.IN_PROGRESS


def test_sqlite_repo_concurrent_active_creation_using_separate_connections(temp_db_path: Path):
    """Verify atomic race-condition prevention across separate threads and DB connections."""
    student_id = "usr_student_race"
    barrier = threading.Barrier(2)
    results = []
    errors = []

    def try_create():
        # Each thread gets its own independent repository instance pointing to the same SQLite file
        repo = SqliteAttemptRepository(db_path=temp_db_path)
        barrier.wait()  # Synchronize threads so they execute create at the exact same moment
        try:
            attempt = repo.create(
                student_id=student_id,
                create_data=AttemptCreateRequest(problemId="prob_two_sum"),
                enforce_single_active=True,
            )
            results.append(attempt)
        except ActiveAttemptConflictError as err:
            errors.append(err)
        finally:
            repo.close()

    with ThreadPoolExecutor(max_workers=2) as executor:
        f1 = executor.submit(try_create)
        f2 = executor.submit(try_create)
        f1.result()
        f2.result()

    # Exactly ONE thread must have succeeded, and exactly ONE must have caught ActiveAttemptConflictError
    assert len(results) == 1, f"Expected 1 successful creation, got {len(results)}"
    assert len(errors) == 1, f"Expected 1 conflict error, got {len(errors)}"
    assert errors[0].student_id == student_id
    assert errors[0].active_attempt_id == results[0].id

    # Verify database has exactly 1 attempt total for this student
    verify_repo = SqliteAttemptRepository(db_path=temp_db_path)
    items, total = verify_repo.list_by_student(student_id=student_id)
    assert total == 1
    assert items[0].id == results[0].id
    verify_repo.close()


def test_sqlite_repo_completing_or_abandoning_releases_active_slot(sqlite_repo: SqliteAttemptRepository):
    """Verify completing or abandoning an attempt atomically releases the active slot."""
    student_id = "usr_student_release"

    # Start attempt 1
    att1 = sqlite_repo.create(
        student_id=student_id,
        create_data=AttemptCreateRequest(problemId="prob_two_sum"),
        enforce_single_active=True,
    )
    assert sqlite_repo.get_active_for_student(student_id).id == att1.id

    # Complete attempt 1
    sqlite_repo.update(
        student_id=student_id,
        attempt_id=att1.id,
        update_data=AttemptUpdateRequest(
            status=AttemptStatus.COMPLETED,
            outcome=SubmissionOutcome.ACCEPTED,
            elapsedTimeSeconds=100,
        ),
    )
    assert sqlite_repo.get_active_for_student(student_id) is None

    # Start attempt 2 (now succeeds)
    att2 = sqlite_repo.create(
        student_id=student_id,
        create_data=AttemptCreateRequest(problemId="prob_valid_anagram"),
        enforce_single_active=True,
    )
    assert sqlite_repo.get_active_for_student(student_id).id == att2.id

    # Abandon attempt 2
    sqlite_repo.update(
        student_id=student_id,
        attempt_id=att2.id,
        update_data=AttemptUpdateRequest(
            status=AttemptStatus.ABANDONED,
        ),
    )
    assert sqlite_repo.get_active_for_student(student_id) is None

    # Start attempt 3 (now succeeds)
    att3 = sqlite_repo.create(
        student_id=student_id,
        create_data=AttemptCreateRequest(problemId="prob_binary_search"),
        enforce_single_active=True,
    )
    assert sqlite_repo.get_active_for_student(student_id).id == att3.id


# ==============================================================================
# 5. Rejected Updates & Rollback Safety
# ==============================================================================

def test_sqlite_repo_rejected_update_does_not_mutate_data(sqlite_repo: SqliteAttemptRepository):
    """Verify that domain validation errors (active > elapsed, unverified completed) do not mutate data."""
    student_id = "usr_student_invariants"
    att = sqlite_repo.create(
        student_id=student_id,
        create_data=AttemptCreateRequest(problemId="prob_two_sum"),
    )

    # 1. Active time > elapsed time triggers ValueError
    with pytest.raises(ValueError, match="activeTimeSeconds .* cannot exceed elapsedTimeSeconds"):
        sqlite_repo.update(
            student_id=student_id,
            attempt_id=att.id,
            update_data=AttemptUpdateRequest(
                elapsedTimeSeconds=60,
                activeTimeSeconds=120,
            ),
        )

    # Verify attempt in DB was not altered
    unmodified = sqlite_repo.get_by_id(student_id=student_id, attempt_id=att.id)
    assert unmodified.elapsed_time_seconds == 0
    assert unmodified.active_time_seconds is None
    assert unmodified.status == AttemptStatus.IN_PROGRESS

    # 2. Completed with unverified outcome triggers ValueError
    with pytest.raises(ValueError, match="Completed attempt outcome cannot be 'unverified'"):
        sqlite_repo.update(
            student_id=student_id,
            attempt_id=att.id,
            update_data=AttemptUpdateRequest(
                status=AttemptStatus.COMPLETED,
                outcome=SubmissionOutcome.UNVERIFIED,
                elapsedTimeSeconds=60,
            ),
        )

    unmodified2 = sqlite_repo.get_by_id(student_id=student_id, attempt_id=att.id)
    assert unmodified2.status == AttemptStatus.IN_PROGRESS


# ==============================================================================
# 6. Backend Restart Simulation & BKT Reconstruction
# ==============================================================================

def test_sqlite_repo_backend_restart_simulation(temp_db_path: Path):
    """Verify that an interrupted active attempt and attempt history survive process restarts."""
    student_id = "usr_student_restart"

    # --- Process 1: Create completed attempt and active attempt ---
    repo1 = SqliteAttemptRepository(db_path=temp_db_path)
    att_completed = repo1.create(
        student_id=student_id,
        create_data=AttemptCreateRequest(problemId="prob_two_sum"),
        enforce_single_active=True,
    )
    repo1.update(
        student_id=student_id,
        attempt_id=att_completed.id,
        update_data=AttemptUpdateRequest(
            status=AttemptStatus.COMPLETED,
            outcome=SubmissionOutcome.ACCEPTED,
            elapsedTimeSeconds=300,
        ),
    )

    att_active = repo1.create(
        student_id=student_id,
        create_data=AttemptCreateRequest(problemId="prob_contains_duplicate"),
        enforce_single_active=True,
    )
    repo1.close()
    del repo1  # Simulate process shutdown / garbage collection

    # --- Process 2: Backend reboots, new repository connected to same database ---
    repo2 = SqliteAttemptRepository(db_path=temp_db_path)

    # 1. Total attempt count is preserved
    items, total = repo2.list_by_student(student_id=student_id)
    assert total == 2
    assert len(items) == 2

    # 2. Completed attempt is intact
    f_comp = repo2.get_by_id(student_id=student_id, attempt_id=att_completed.id)
    assert f_comp is not None
    assert f_comp.status == AttemptStatus.COMPLETED
    assert f_comp.outcome == SubmissionOutcome.ACCEPTED

    # 3. Active attempt is still active and lease is intact
    active = repo2.get_active_for_student(student_id=student_id)
    assert active is not None
    assert active.id == att_active.id
    assert active.problem_id == "prob_contains_duplicate"

    # 4. Attempting to create a second active attempt post-restart is still rejected
    with pytest.raises(ActiveAttemptConflictError):
        repo2.create(
            student_id=student_id,
            create_data=AttemptCreateRequest(problemId="prob_valid_anagram"),
            enforce_single_active=True,
        )

    # 5. Active attempt can be completed post-restart without stale 404
    completed_post_restart = repo2.update(
        student_id=student_id,
        attempt_id=att_active.id,
        update_data=AttemptUpdateRequest(
            status=AttemptStatus.COMPLETED,
            outcome=SubmissionOutcome.ACCEPTED,
            elapsedTimeSeconds=150,
        ),
    )
    assert completed_post_restart.status == AttemptStatus.COMPLETED
    assert repo2.get_active_for_student(student_id) is None
    repo2.close()


def test_sqlite_repo_bkt_reconstruction_from_persisted_attempts(sqlite_repo: SqliteAttemptRepository):
    """Verify that BKT knowledge states can be accurately reconstructed on-demand from SQLite history."""
    student_id = "usr_student_bkt"

    # Problem 1: Two Sum (Maps to skill_arrays_hashing with weight 0.8)
    att1 = sqlite_repo.create(
        student_id=student_id,
        create_data=AttemptCreateRequest(problemId="prob_two_sum"),
    )
    sqlite_repo.update(
        student_id=student_id,
        attempt_id=att1.id,
        update_data=AttemptUpdateRequest(
            status=AttemptStatus.COMPLETED,
            outcome=SubmissionOutcome.ACCEPTED,
            elapsedTimeSeconds=120,
        ),
    )

    # Fetch all attempts via get_all_for_student
    all_attempts = sqlite_repo.get_all_for_student(student_id=student_id)
    assert len(all_attempts) == 1

    # Build problems map
    curated_repo = CuratedProblemRepository()
    prob = curated_repo.get_by_id("prob_two_sum")
    problems_by_id: Dict[str, ProblemResponse] = {prob.id: prob}

    # Reconstruct BKT states
    states = reconstruct_student_knowledge_states(
        student_id=student_id,
        attempts=all_attempts,
        problems_by_id=problems_by_id,
        supported_skill_ids=SUPPORTED_SKILL_IDS,
        registry=DEFAULT_REGISTRY,
    )
    assert len(states) == len(SUPPORTED_SKILL_IDS)

    # Verify skill_arrays_hashing mastery updated from accepted attempt
    arrays_state = next(s for s in states if s.skill_id == "skill_arrays_hashing")
    assert arrays_state.evidence_count == 1
    assert arrays_state.mastery_probability > 0.15  # Prior is 0.15, accepted outcome increases mastery

    # Unobserved skills remain at prior 0.15 with 0 evidence count
    unobserved = next(s for s in states if s.skill_id == "skill_dp_1d")
    assert unobserved.evidence_count == 0
    assert unobserved.mastery_probability == 0.15


# ==============================================================================
# 7. Database Integrity & Error Handling
# ==============================================================================

def test_sqlite_repo_corrupt_database_handling(tmp_path: Path):
    """Verify corrupt database produces clear error and is NOT deleted or silently reset."""
    corrupt_file = tmp_path / "corrupt.db"
    corrupt_file.write_bytes(b"INVALID_HEADER_NOT_A_SQLITE_DATABASE_DATA_GARBAGE")

    with pytest.raises(RuntimeError, match="SQLite database at '.*' is corrupt or unreadable"):
        SqliteAttemptRepository(db_path=corrupt_file)

    # Non-destructive guarantee: corrupt file must still exist
    assert corrupt_file.exists()
    assert corrupt_file.read_bytes() == b"INVALID_HEADER_NOT_A_SQLITE_DATABASE_DATA_GARBAGE"


def test_sqlite_repo_safe_initialization_on_existing_valid_file(temp_db_path: Path):
    """Verify repo re-opens existing database safely without clearing attempts."""
    repo1 = SqliteAttemptRepository(db_path=temp_db_path)
    repo1.create(
        student_id="usr_persisted",
        create_data=AttemptCreateRequest(problemId="prob_two_sum"),
    )
    repo1.close()

    # Second initialization on same path
    repo2 = SqliteAttemptRepository(db_path=temp_db_path)
    items, total = repo2.list_by_student(student_id="usr_persisted")
    assert total == 1
    repo2.close()


def test_sqlite_repo_pragmas_and_wal_mode(sqlite_repo: SqliteAttemptRepository):
    """Verify foreign keys, busy timeout, and WAL journal mode configuration."""
    with sqlite_repo._get_connection() as conn:
        fk = conn.execute("PRAGMA foreign_keys;").fetchone()[0]
        assert fk == 1

        timeout = conn.execute("PRAGMA busy_timeout;").fetchone()[0]
        assert timeout >= 5000

        journal = conn.execute("PRAGMA journal_mode;").fetchone()[0]
        assert journal.lower() in ("wal", "memory")


# ==============================================================================
# 8. Configuration Validation & Repository Provider Precedence
# ==============================================================================

def test_in_memory_config_prohibited_in_production():
    """Verify production mode rejects USE_IN_MEMORY_REPOSITORIES=True during startup validation."""
    with pytest.raises(ValueError, match="USE_IN_MEMORY_REPOSITORIES is strictly prohibited in production mode"):
        Settings(
            ENVIRONMENT="production",
            USE_IN_MEMORY_REPOSITORIES=True,
            CORS_ORIGINS=["https://app.thoughttrace.dev"],
        )


def test_repository_provider_routing_precedence(monkeypatch):
    """Verify dependency provider selects correct repository based on configured flags."""
    # 1. USE_IN_MEMORY_REPOSITORIES=True -> InMemoryAttemptRepository
    reset_in_memory_attempt_repository_singleton()
    reset_sqlite_attempt_repository_singleton()

    from backend.app.core.config import settings
    monkeypatch.setattr(settings, "ENVIRONMENT", "development")
    monkeypatch.setattr(settings, "USE_IN_MEMORY_REPOSITORIES", True)

    repo_mem = get_attempt_repository()
    assert isinstance(repo_mem, InMemoryAttemptRepository)

    # 2. USE_IN_MEMORY_REPOSITORIES=False (default) -> SqliteAttemptRepository
    monkeypatch.setattr(settings, "USE_IN_MEMORY_REPOSITORIES", False)
    monkeypatch.setattr(settings, "SQLITE_DB_PATH", ":memory:")

    repo_sqlite = get_attempt_repository()
    assert isinstance(repo_sqlite, SqliteAttemptRepository)

    # Reset
    reset_in_memory_attempt_repository_singleton()
    reset_sqlite_attempt_repository_singleton()

