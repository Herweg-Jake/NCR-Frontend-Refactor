"""
Account Lockout System
Prevents brute force attacks by tracking failed login attempts
"""

import time
from typing import Tuple, Optional
import redis
from app.config import settings

# In-memory fallback storage
_lockout_store: dict = {}


class AccountLockout:
    """
    Tracks failed login attempts and locks accounts after threshold.
    Uses Redis when available, falls back to in-memory storage.
    """

    def __init__(
        self,
        max_attempts: int = 5,
        lockout_duration: int = 900,  # 15 minutes
        attempt_window: int = 300,    # 5 minutes
    ):
        self.max_attempts = max_attempts
        self.lockout_duration = lockout_duration
        self.attempt_window = attempt_window
        self._redis_client: Optional[redis.Redis] = None
        self._redis_available: Optional[bool] = None

    def _get_redis(self) -> Optional[redis.Redis]:
        """Get Redis connection with lazy initialization."""
        if self._redis_available is False:
            return None

        if self._redis_client is None:
            try:
                self._redis_client = redis.Redis(
                    host=settings.REDIS_HOST,
                    port=settings.REDIS_PORT,
                    db=1,  # Use different DB from rate limiting
                    decode_responses=True,
                    socket_connect_timeout=2,
                )
                self._redis_client.ping()
                self._redis_available = True
            except (redis.ConnectionError, redis.TimeoutError):
                self._redis_available = False
                self._redis_client = None

        return self._redis_client

    def _get_keys(self, username: str) -> Tuple[str, str]:
        """Get Redis keys for a username."""
        return (
            f"lockout:attempts:{username}",
            f"lockout:locked:{username}",
        )

    def is_locked(self, username: str) -> Tuple[bool, int]:
        """
        Check if account is locked.
        Returns (is_locked, seconds_remaining).
        """
        redis_client = self._get_redis()

        if redis_client:
            return self._is_locked_redis(username)
        return self._is_locked_memory(username)

    def _is_locked_redis(self, username: str) -> Tuple[bool, int]:
        """Check lockout status in Redis."""
        _, locked_key = self._get_keys(username)
        redis_client = self._get_redis()

        ttl = redis_client.ttl(locked_key)
        if ttl > 0:
            return True, ttl
        return False, 0

    def _is_locked_memory(self, username: str) -> Tuple[bool, int]:
        """Check lockout status in memory."""
        key = f"locked:{username}"
        if key in _lockout_store:
            unlock_time = _lockout_store[key]
            remaining = int(unlock_time - time.time())
            if remaining > 0:
                return True, remaining
            del _lockout_store[key]
        return False, 0

    def record_failure(self, username: str) -> Tuple[bool, int, int]:
        """
        Record a failed login attempt.
        Returns (is_now_locked, attempts_count, lockout_seconds).
        """
        redis_client = self._get_redis()

        if redis_client:
            return self._record_failure_redis(username)
        return self._record_failure_memory(username)

    def _record_failure_redis(self, username: str) -> Tuple[bool, int, int]:
        """Record failure in Redis using sliding window."""
        attempts_key, locked_key = self._get_keys(username)
        redis_client = self._get_redis()
        now = time.time()
        window_start = now - self.attempt_window

        pipe = redis_client.pipeline()

        # Remove old attempts outside window
        pipe.zremrangebyscore(attempts_key, 0, window_start)

        # Add current attempt
        pipe.zadd(attempts_key, {str(now): now})

        # Count attempts in window
        pipe.zcard(attempts_key)

        # Set expiry on attempts key
        pipe.expire(attempts_key, self.attempt_window)

        results = pipe.execute()
        attempt_count = results[2]

        if attempt_count >= self.max_attempts:
            # Lock the account
            redis_client.setex(locked_key, self.lockout_duration, "1")
            # Clear attempts after lockout
            redis_client.delete(attempts_key)
            return True, attempt_count, self.lockout_duration

        return False, attempt_count, 0

    def _record_failure_memory(self, username: str) -> Tuple[bool, int, int]:
        """Record failure in memory storage."""
        attempts_key = f"attempts:{username}"
        locked_key = f"locked:{username}"
        now = time.time()
        window_start = now - self.attempt_window

        # Get or create attempts list
        if attempts_key not in _lockout_store:
            _lockout_store[attempts_key] = []

        # Filter to recent attempts and add current
        attempts = [t for t in _lockout_store[attempts_key] if t > window_start]
        attempts.append(now)
        _lockout_store[attempts_key] = attempts

        if len(attempts) >= self.max_attempts:
            # Lock the account
            _lockout_store[locked_key] = now + self.lockout_duration
            # Clear attempts
            _lockout_store[attempts_key] = []
            return True, len(attempts), self.lockout_duration

        return False, len(attempts), 0

    def record_success(self, username: str) -> None:
        """Clear failed attempts after successful login."""
        redis_client = self._get_redis()

        if redis_client:
            attempts_key, _ = self._get_keys(username)
            redis_client.delete(attempts_key)
        else:
            attempts_key = f"attempts:{username}"
            if attempts_key in _lockout_store:
                del _lockout_store[attempts_key]

    def get_remaining_attempts(self, username: str) -> int:
        """Get remaining attempts before lockout."""
        redis_client = self._get_redis()

        if redis_client:
            attempts_key, _ = self._get_keys(username)
            now = time.time()
            window_start = now - self.attempt_window
            redis_client.zremrangebyscore(attempts_key, 0, window_start)
            count = redis_client.zcard(attempts_key)
        else:
            attempts_key = f"attempts:{username}"
            now = time.time()
            window_start = now - self.attempt_window
            if attempts_key in _lockout_store:
                count = len([t for t in _lockout_store[attempts_key] if t > window_start])
            else:
                count = 0

        return max(0, self.max_attempts - count)


# Global instance
account_lockout = AccountLockout()
