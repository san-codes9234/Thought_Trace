"""Unit tests for in-memory sliding window rate limiting."""
from unittest.mock import patch
import pytest
from fastapi import HTTPException
from backend.app.core.rate_limit import SlidingWindowRateLimiter, limiter


@pytest.fixture(autouse=True)
def reset_rate_limiter():
    """Ensure clean rate limiter state before and after each test."""
    limiter.reset()
    yield
    limiter.reset()


def test_sliding_window_allows_within_limit():
    """Requests within the threshold must be allowed."""
    test_limiter = SlidingWindowRateLimiter()
    key = "usr_student_123"
    scope = "attempts:create"

    # Limit = 3 requests per 60 seconds
    for _ in range(3):
        allowed, retry_after = test_limiter.check(key=key, scope=scope, limit=3, window_seconds=60)
        assert allowed is True
        assert retry_after == 0


def test_sliding_window_exceeds_limit_returns_retry_after():
    """Exceeding the threshold must deny the request and return retry_after."""
    test_limiter = SlidingWindowRateLimiter()
    key = "usr_student_123"
    scope = "attempts:create"

    # Fill up limit of 2 requests
    test_limiter.check(key=key, scope=scope, limit=2, window_seconds=60)
    test_limiter.check(key=key, scope=scope, limit=2, window_seconds=60)

    # 3rd request exceeds limit
    allowed, retry_after = test_limiter.check(key=key, scope=scope, limit=2, window_seconds=60)
    assert allowed is False
    assert retry_after > 0
    assert retry_after <= 61


def test_rate_limiter_scopes_by_student_identity():
    """Rate limit exhaustion for student A must not impact student B."""
    test_limiter = SlidingWindowRateLimiter()
    student_a = "usr_student_a"
    student_b = "usr_student_b"
    scope = "recommendations:get"

    # Exhaust student A's limit
    test_limiter.check(key=student_a, scope=scope, limit=1, window_seconds=60)
    denied_a, _ = test_limiter.check(key=student_a, scope=scope, limit=1, window_seconds=60)
    assert denied_a is False

    # Student B should still be allowed
    allowed_b, _ = test_limiter.check(key=student_b, scope=scope, limit=1, window_seconds=60)
    assert allowed_b is True


def test_rate_limiter_distinct_scopes_independent():
    """Exhausting limits on one scope must not block other scopes for the same student."""
    test_limiter = SlidingWindowRateLimiter()
    student = "usr_student_123"

    # Exhaust attempts:create
    test_limiter.check(key=student, scope="attempts:create", limit=1, window_seconds=60)
    denied_create, _ = test_limiter.check(key=student, scope="attempts:create", limit=1, window_seconds=60)
    assert denied_create is False

    # recommendations:get remains allowed
    allowed_rec, _ = test_limiter.check(key=student, scope="recommendations:get", limit=1, window_seconds=60)
    assert allowed_rec is True


def test_rate_limiter_fail_safe_policy_on_unexpected_error():
    """If an unexpected exception occurs during check, fail open to prevent blocking learners."""
    test_limiter = SlidingWindowRateLimiter()

    # Simulate an unexpected error inside check
    with patch.object(test_limiter, "_records", side_effect=RuntimeError("Memory corruption")):
        allowed, retry_after = test_limiter.check(key="usr_fail_safe", scope="test", limit=1, window_seconds=60)
        assert allowed is True
        assert retry_after == 0
