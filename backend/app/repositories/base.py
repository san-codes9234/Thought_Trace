"""Abstract base protocols for problem catalog and attempt persistence repositories."""
from abc import ABC, abstractmethod
from typing import List, Optional, Tuple

from backend.app.schemas.attempt import (
    AttemptCreateRequest,
    AttemptResponse,
    AttemptStatus,
    AttemptUpdateRequest,
)
from backend.app.schemas.problem import (
    ProblemDifficulty,
    ProblemResponse,
    ProblemStatus,
)


class ProblemRepository(ABC):
    """Repository interface for querying the curated problem catalog."""

    @abstractmethod
    def get_all(
        self,
        difficulty: Optional[ProblemDifficulty] = None,
        skill_id: Optional[str] = None,
        status: Optional[ProblemStatus] = None,
        limit: int = 20,
        offset: int = 0,
    ) -> Tuple[List[ProblemResponse], int]:
        """Retrieve paginated problem catalog items matching optional filters.

        Returns:
            Tuple of (matched_items, total_matching_count)
        """
        pass

    @abstractmethod
    def get_by_id(self, problem_id: str) -> Optional[ProblemResponse]:
        """Look up problem by stable ID. Returns None if not found."""
        pass


class ActiveAttemptConflictError(Exception):
    """Raised when an attempt creation conflicts with an existing active in-progress session."""

    def __init__(self, student_id: str, active_attempt_id: str):
        super().__init__(
            f"Student '{student_id}' already has an active attempt session '{active_attempt_id}'."
        )
        self.student_id = student_id
        self.active_attempt_id = active_attempt_id


class ActiveAssessmentConflictError(Exception):
    """Raised when an assessment creation conflicts with an existing active in-progress assessment session."""

    def __init__(self, student_id: str, active_assessment_id: str):
        super().__init__(
            f"Student '{student_id}' already has an active assessment session '{active_assessment_id}'."
        )
        self.student_id = student_id
        self.active_assessment_id = active_assessment_id


from backend.app.schemas.assessment import AssessmentResponse


class AssessmentRepository(ABC):
    """Repository interface for student timed coding assessment sessions.

    SECURITY REQUIREMENT:
    All operations are strictly scoped to verified student UID.
    Cross-tenant queries or modifications are disallowed.
    """

    @abstractmethod
    def create(
        self,
        student_id: str,
        assessment: AssessmentResponse,
    ) -> AssessmentResponse:
        """Create a new assessment session. Raises ActiveAssessmentConflictError if one is active."""
        pass

    @abstractmethod
    def get_active_for_student(
        self,
        student_id: str,
    ) -> Optional[AssessmentResponse]:
        """Retrieve the currently active in_progress assessment for student_id, if any."""
        pass

    @abstractmethod
    def get_by_id(
        self,
        student_id: str,
        assessment_id: str,
    ) -> Optional[AssessmentResponse]:
        """Retrieve an assessment by ID scoped to student_id."""
        pass

    @abstractmethod
    def update(
        self,
        student_id: str,
        assessment: AssessmentResponse,
    ) -> Optional[AssessmentResponse]:
        """Update an existing assessment session."""
        pass

    @abstractmethod
    def list_by_student(
        self,
        student_id: str,
        limit: int = 20,
        offset: int = 0,
    ) -> Tuple[List[AssessmentResponse], int]:
        """List assessment history strictly scoped to verified student UID."""
        pass



class AttemptRepository(ABC):
    """Repository interface for student coding attempts.

    SECURITY REQUIREMENT:
    All student-owned operations require the caller's verified student UID.
    Cross-tenant queries or unauthenticated multi-student listings are disallowed.
    """

    @abstractmethod
    def create(
        self,
        student_id: str,
        create_data: AttemptCreateRequest,
        enforce_single_active: bool = False,
    ) -> AttemptResponse:
        """Initialize an in-progress attempt session for the authenticated student.

        Args:
            student_id: Verified caller identity.
            create_data: Validated attempt payload.
            enforce_single_active: When True, raises ActiveAttemptConflictError if
                an in_progress attempt already exists for this student.
        """
        pass

    @abstractmethod
    def get_active_for_student(
        self,
        student_id: str,
    ) -> Optional[AttemptResponse]:
        """Retrieve the currently active (in_progress) attempt for student_id, if any.

        Returns None if the student has no active in-progress attempt.
        """
        pass

    @abstractmethod
    def get_by_id(
        self,
        student_id: str,
        attempt_id: str,
    ) -> Optional[AttemptResponse]:
        """Retrieve a single attempt. Returns None if not found or not owned by student."""
        pass

    @abstractmethod
    def update(
        self,
        student_id: str,
        attempt_id: str,
        update_data: AttemptUpdateRequest,
    ) -> Optional[AttemptResponse]:
        """Update an existing attempt session. Returns None if not found or not owned by student."""
        pass

    @abstractmethod
    def list_by_student(
        self,
        student_id: str,
        problem_id: Optional[str] = None,
        status: Optional[AttemptStatus] = None,
        limit: int = 20,
        offset: int = 0,
    ) -> Tuple[List[AttemptResponse], int]:
        """List attempt history strictly scoped to the specified verified student UID.

        Returns:
            Tuple of (matched_attempts, total_student_attempt_count)
        """
        pass

    @abstractmethod
    def get_all_for_student(
        self,
        student_id: str,
    ) -> List[AttemptResponse]:
        """Retrieve complete attempt history for the specified student without pagination.

        Guarantees complete historical evidence for knowledge state reconstruction and analytics.
        """
        pass


from backend.app.schemas.goal import (
    GoalStatus,
    StudentPreparationGoalCreate,
    StudentPreparationGoalResponse,
)


class GoalRepository(ABC):
    """Repository interface for student preparation goals.

    SECURITY REQUIREMENT:
    All operations are strictly scoped to verified student UID.
    Cross-tenant access is prohibited.
    """

    @abstractmethod
    def get_for_student(
        self,
        student_id: str,
    ) -> Optional[StudentPreparationGoalResponse]:
        """Retrieve the active preparation goal for the student, or None."""
        pass

    @abstractmethod
    def create_or_update_for_student(
        self,
        student_id: str,
        goal_data: StudentPreparationGoalCreate,
    ) -> StudentPreparationGoalResponse:
        """Create or atomically update the active preparation goal for the student."""
        pass

    @abstractmethod
    def update_status_for_student(
        self,
        student_id: str,
        status: GoalStatus,
    ) -> Optional[StudentPreparationGoalResponse]:
        """Update the status of the student's active goal (e.g. pause, complete, abandon)."""
        pass


class UserRecord:
    """User account record stored in the authentication repository."""

    def __init__(
        self,
        id: str,
        email: str,
        password_hash: str,
        display_name: Optional[str] = None,
        email_verified: bool = True,
        created_at: Optional[str] = None,
    ):
        self.id = id
        self.email = email
        self.password_hash = password_hash
        self.display_name = display_name
        self.email_verified = email_verified
        self.created_at = created_at or ""

    @property
    def uid(self) -> str:
        """Alias for id."""
        return self.id



class SessionRecord:
    """Session record stored in the authentication repository."""

    def __init__(
        self,
        token_hash: str,
        user_id: str,
        created_at: str,
        expires_at: float,
        is_revoked: bool = False,
    ):
        self.token_hash = token_hash
        self.user_id = user_id
        self.created_at = created_at
        self.expires_at = expires_at
        self.is_revoked = is_revoked


class AuthRepository(ABC):
    """Repository interface for student accounts and server-side session management."""

    @abstractmethod
    def create_user(
        self,
        email: str,
        password_hash: str,
        display_name: Optional[str] = None,
    ) -> UserRecord:
        """Register and store a new student user account."""
        pass

    @abstractmethod
    def get_user_by_email(self, email: str) -> Optional[UserRecord]:
        """Find a user account by email address (case-insensitive)."""
        pass

    @abstractmethod
    def get_user_by_id(self, user_id: str) -> Optional[UserRecord]:
        """Find a user account by user ID."""
        pass

    @abstractmethod
    def create_session(
        self,
        user_id: str,
        token_hash: str,
        expires_at: float,
    ) -> SessionRecord:
        """Create and store a new active session for the given user."""
        pass

    @abstractmethod
    def get_session(self, token_hash: str) -> Optional[SessionRecord]:
        """Look up a session by token hash."""
        pass

    @abstractmethod
    def revoke_session(self, token_hash: str) -> bool:
        """Revoke a single session token. Returns True if revoked."""
        pass

    @abstractmethod
    def revoke_all_user_sessions(self, user_id: str) -> int:
        """Revoke all active sessions for a user ID."""
        pass


