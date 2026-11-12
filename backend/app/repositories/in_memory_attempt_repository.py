"""In-memory attempt repository implementation for deterministic tests and local dev."""
from datetime import datetime, timezone
import threading
from typing import Dict, List, Optional, Tuple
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


class InMemoryAttemptRepository(AttemptRepository):
    """In-memory thread-safe dictionary-backed repository enforcing strict student data isolation."""

    def __init__(self):
        self._lock = threading.Lock()
        self._attempts: Dict[str, AttemptResponse] = {}

    def get_active_for_student(
        self,
        student_id: str,
    ) -> Optional[AttemptResponse]:
        """Retrieve the current in-progress attempt session for student_id under lock."""
        with self._lock:
            for attempt in self._attempts.values():
                if attempt.student_id == student_id and attempt.status == AttemptStatus.IN_PROGRESS:
                    return attempt
            return None

    def create(
        self,
        student_id: str,
        create_data: AttemptCreateRequest,
        enforce_single_active: bool = False,
    ) -> AttemptResponse:
        """Create and store an in-progress attempt session.

        When enforce_single_active is True, atomically verifies that no in_progress
        session already exists for this student under the thread lock.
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

        with self._lock:
            if enforce_single_active:
                for existing in self._attempts.values():
                    if existing.student_id == student_id and existing.status == AttemptStatus.IN_PROGRESS:
                        raise ActiveAttemptConflictError(student_id, existing.id)

            self._attempts[attempt_id] = attempt
        return attempt

    def get_by_id(
        self,
        student_id: str,
        attempt_id: str,
    ) -> Optional[AttemptResponse]:
        """Look up attempt by ID, enforcing tenant ownership."""
        with self._lock:
            attempt = self._attempts.get(attempt_id)
            if attempt is None or attempt.student_id != student_id:
                return None
            return attempt

    def update(
        self,
        student_id: str,
        attempt_id: str,
        update_data: AttemptUpdateRequest,
    ) -> Optional[AttemptResponse]:
        """Update existing attempt, validating ownership and timing invariants."""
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

        # Completion metadata handling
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

        with self._lock:
            self._attempts[attempt_id] = updated
        return updated

    def list_by_student(
        self,
        student_id: str,
        problem_id: Optional[str] = None,
        status: Optional[AttemptStatus] = None,
        limit: int = 20,
        offset: int = 0,
    ) -> Tuple[List[AttemptResponse], int]:
        """List attempts strictly scoped to student_id."""
        with self._lock:
            student_attempts = [
                a for a in self._attempts.values() if a.student_id == student_id
            ]

            if problem_id is not None:
                student_attempts = [
                    a for a in student_attempts if a.problem_id == problem_id
                ]

            if status is not None:
                student_attempts = [
                    a for a in student_attempts if a.status == status
                ]

            # Order by started_at descending
            student_attempts.sort(key=lambda a: a.started_at, reverse=True)

            total = len(student_attempts)
            paginated = student_attempts[offset : offset + limit]
            return paginated, total

    def get_all_for_student(
        self,
        student_id: str,
    ) -> List[AttemptResponse]:
        """Retrieve complete attempt history for student in chronological order."""
        with self._lock:
            student_attempts = [
                a for a in self._attempts.values() if a.student_id == student_id
            ]
            student_attempts.sort(key=lambda a: a.started_at)
            return student_attempts

    def clear(self) -> None:
        """Clear all stored attempts (useful for deterministic tests)."""
        with self._lock:
            self._attempts.clear()
