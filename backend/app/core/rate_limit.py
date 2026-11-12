"""In-memory sliding-window rate limiting for FastAPI endpoints.

DEPLOYMENT ARCHITECTURE & CONCURRENCY NOTICE:
---------------------------------------------
1. Scope: This rate limiter enforces limits per-process using thread-safe, in-memory
   sliding windows.
2. Multi-worker / Multi-instance limitation:
   In deployments with multiple Uvicorn workers or horizontally autoscaled containers
   (e.g., Cloud Run, ECS), each worker process maintains an independent window.
   These process-local limits are NOT globally synchronized across instances.
   For globally enforced quotas across a distributed fleet, configure ingress-level
   controls (e.g., Cloud Armor, AWS WAF, or an external Redis store).
3. Identity Derivation:
   Identity is derived strictly from verified authentication claims (`current_user.uid`).
   Client-supplied student IDs or untrusted parameters are NEVER used for rate limit keys.
4. Fail-Safe Policy:
   If an unexpected error occurs during rate check execution, the system fails open
   (logs an error and allows the request) to guarantee student learning continuity
   rather than locking out legitimate learners.
"""
import logging
import time
from collections import defaultdict
from threading import Lock
from typing import Callable, Dict, List, Tuple
from fastapi import Depends, HTTPException, status
from backend.app.dependencies.auth import get_current_user
from backend.app.schemas.auth import UserClaims

logger = logging.getLogger(__name__)


class SlidingWindowRateLimiter:
    """Thread-safe sliding-window in-memory rate limiter."""

    def __init__(self) -> None:
        self._lock = Lock()
        self._records: Dict[str, List[float]] = defaultdict(list)

    def check(
        self,
        key: str,
        scope: str,
        limit: int,
        window_seconds: int,
    ) -> Tuple[bool, int]:
        """Check whether the given key is within the allowed limit for the specified window.

        Args:
            key: Authoritative subject identifier (e.g. verified student UID).
            scope: Endpoint or operation scope (e.g. "attempt_create", "recommendations").
            limit: Maximum allowed requests within the window.
            window_seconds: Duration of the sliding window in seconds.

        Returns:
            Tuple of (allowed: bool, retry_after_seconds: int).
        """
        composite_key = f"{scope}:{key}"
        now = time.time()
        window_start = now - window_seconds

        try:
            with self._lock:
                timestamps = self._records[composite_key]
                # Prune timestamps outside the current window
                valid_timestamps = [ts for ts in timestamps if ts > window_start]

                if len(valid_timestamps) >= limit:
                    # Rate limit exceeded: calculate earliest timestamp expiration
                    oldest_in_window = valid_timestamps[0]
                    retry_after = max(1, int(oldest_in_window + window_seconds - now) + 1)
                    self._records[composite_key] = valid_timestamps
                    return False, retry_after

                valid_timestamps.append(now)
                self._records[composite_key] = valid_timestamps
                return True, 0

        except Exception as err:
            # FAIL-SAFE POLICY: Log failure and fail open to prevent blocking learners
            logger.error("Rate limiter encountered unexpected error for %s: %s", composite_key, err)
            return True, 0

    def reset(self) -> None:
        """Clear all in-memory rate limit records (primarily used in tests)."""
        with self._lock:
            self._records.clear()


# Process-wide singleton rate limiter instance
limiter = SlidingWindowRateLimiter()


def rate_limit_authenticated(
    limit: int = 30,
    window_seconds: int = 60,
    scope: str = "default",
) -> Callable:
    """FastAPI dependency factory enforcing rate limits on authenticated endpoints.

    Derives identity strictly from the verified UserClaims UID.
    """

    async def _rate_limit_dependency(
        current_user: UserClaims = Depends(get_current_user),
    ) -> UserClaims:
        allowed, retry_after = limiter.check(
            key=current_user.uid,
            scope=scope,
            limit=limit,
            window_seconds=window_seconds,
        )

        if not allowed:
            logger.warning(
                "Rate limit exceeded for student %s on scope %s (retry after %ds)",
                current_user.uid,
                scope,
                retry_after,
            )
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Rate limit exceeded for {scope}. Please retry in {retry_after} seconds.",
                headers={"Retry-After": str(retry_after)},
            )

        return current_user

    return _rate_limit_dependency
