"""
Rate Limiting Middleware
Redis-backed rate limiting for production use
"""

import time
import logging
from typing import Optional, Tuple
from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

logger = logging.getLogger(__name__)

# Fallback in-memory storage (used if Redis unavailable)
_memory_store: dict = {}


class RateLimiter:
    """
    Redis-backed rate limiter using sliding window algorithm.
    Falls back to in-memory storage if Redis is unavailable.
    """

    def __init__(self, redis_client=None):
        self.redis = redis_client
        self._redis_available = True

    def _get_redis(self):
        """Get Redis client, checking availability"""
        if not self._redis_available:
            return None
        if self.redis is None:
            try:
                from app.core.redis_client import redis_client
                self.redis = redis_client
                # Test connection
                self.redis.ping()
            except Exception as e:
                logger.warning(f"Redis unavailable, using memory storage: {e}")
                self._redis_available = False
                return None
        return self.redis

    def check_rate_limit(
        self,
        key: str,
        limit: int,
        window_seconds: int
    ) -> Tuple[bool, int, int]:
        """
        Check if request is within rate limit.

        Returns:
            (allowed, remaining, reset_time)
        """
        redis = self._get_redis()

        if redis:
            return self._check_redis(key, limit, window_seconds)
        else:
            return self._check_memory(key, limit, window_seconds)

    def _check_redis(
        self,
        key: str,
        limit: int,
        window_seconds: int
    ) -> Tuple[bool, int, int]:
        """Redis-backed rate limit check using sliding window"""
        try:
            now = time.time()
            window_start = now - window_seconds
            redis_key = f"ratelimit:{key}"

            pipe = self.redis.pipeline()

            # Remove old entries outside window
            pipe.zremrangebyscore(redis_key, 0, window_start)

            # Count current requests in window
            pipe.zcard(redis_key)

            # Add current request
            pipe.zadd(redis_key, {str(now): now})

            # Set expiry on key
            pipe.expire(redis_key, window_seconds + 1)

            results = pipe.execute()
            current_count = results[1]

            remaining = max(0, limit - current_count - 1)
            reset_time = int(now + window_seconds)

            if current_count >= limit:
                # Remove the request we just added
                self.redis.zrem(redis_key, str(now))
                return False, 0, reset_time

            return True, remaining, reset_time

        except Exception as e:
            logger.error(f"Redis rate limit error: {e}")
            # Fall back to memory on error
            self._redis_available = False
            return self._check_memory(key, limit, window_seconds)

    def _check_memory(
        self,
        key: str,
        limit: int,
        window_seconds: int
    ) -> Tuple[bool, int, int]:
        """In-memory rate limit check (fallback)"""
        now = time.time()
        window_start = now - window_seconds

        if key not in _memory_store:
            _memory_store[key] = []

        # Clean old entries
        _memory_store[key] = [
            ts for ts in _memory_store[key]
            if ts > window_start
        ]

        current_count = len(_memory_store[key])
        remaining = max(0, limit - current_count - 1)
        reset_time = int(now + window_seconds)

        if current_count >= limit:
            return False, 0, reset_time

        _memory_store[key].append(now)
        return True, remaining, reset_time


# Global rate limiter instance
_rate_limiter: Optional[RateLimiter] = None


def get_rate_limiter() -> RateLimiter:
    """Get or create global rate limiter"""
    global _rate_limiter
    if _rate_limiter is None:
        _rate_limiter = RateLimiter()
    return _rate_limiter


class RateLimitMiddleware(BaseHTTPMiddleware):
    """
    Rate limiting middleware with Redis support.

    Features:
    - Per-IP rate limiting
    - Endpoint-specific stricter limits
    - Rate limit headers in responses
    - Redis-backed with memory fallback
    """

    # Skip rate limiting for these paths
    SKIP_PATHS = {
        "/health",
        "/",
        "/docs",
        "/redoc",
        "/openapi.json",
        "/api/v1/health",
        "/api/v1/monitoring/health",
    }

    # Stricter limits for sensitive endpoints: (limit, window_seconds)
    ENDPOINT_LIMITS = {
        "/api/v1/auth/login": (5, 60),
        "/api/v1/auth/login-dev": (10, 60),
        "/api/v1/auth/register": (3, 60),
        "/api/v1/auth/refresh": (20, 60),
    }

    def __init__(
        self,
        app,
        requests_per_minute: int = 100,
        requests_per_hour: int = 1000
    ):
        super().__init__(app)
        self.requests_per_minute = requests_per_minute
        self.requests_per_hour = requests_per_hour
        self.limiter = get_rate_limiter()

    async def dispatch(self, request: Request, call_next):
        path = request.url.path

        # Skip rate limiting for allowed paths
        if path in self.SKIP_PATHS or path.startswith("/api/v1/monitoring/health"):
            return await call_next(request)

        client_id = self._get_client_id(request)

        # Check endpoint-specific limits first
        if path in self.ENDPOINT_LIMITS:
            limit, window = self.ENDPOINT_LIMITS[path]
            key = f"{client_id}:{path}"
            allowed, remaining, reset_time = self.limiter.check_rate_limit(
                key, limit, window
            )

            if not allowed:
                return self._rate_limit_response(remaining, reset_time, window)

        # Check global per-minute limit
        minute_key = f"{client_id}:minute"
        allowed, remaining, reset_time = self.limiter.check_rate_limit(
            minute_key, self.requests_per_minute, 60
        )

        if not allowed:
            return self._rate_limit_response(remaining, reset_time, 60)

        # Process request
        response = await call_next(request)

        # Add rate limit headers to response
        response.headers["X-RateLimit-Limit"] = str(self.requests_per_minute)
        response.headers["X-RateLimit-Remaining"] = str(remaining)
        response.headers["X-RateLimit-Reset"] = str(reset_time)

        return response

    def _get_client_id(self, request: Request) -> str:
        """Extract client identifier from request"""
        # Check X-Forwarded-For header (behind proxy)
        forwarded = request.headers.get("X-Forwarded-For")
        if forwarded:
            return forwarded.split(",")[0].strip()

        # Check X-Real-IP header
        real_ip = request.headers.get("X-Real-IP")
        if real_ip:
            return real_ip.strip()

        # Fall back to direct client IP
        if request.client:
            return request.client.host

        return "unknown"

    def _rate_limit_response(
        self,
        remaining: int,
        reset_time: int,
        retry_after: int
    ) -> JSONResponse:
        """Generate rate limit exceeded response"""
        return JSONResponse(
            status_code=429,
            content={
                "detail": "Rate limit exceeded. Please try again later.",
                "retry_after": retry_after
            },
            headers={
                "Retry-After": str(retry_after),
                "X-RateLimit-Limit": str(self.requests_per_minute),
                "X-RateLimit-Remaining": "0",
                "X-RateLimit-Reset": str(reset_time),
            }
        )


def cleanup_memory_store():
    """Clean up old entries from memory store"""
    now = time.time()
    hour_ago = now - 3600

    for key in list(_memory_store.keys()):
        _memory_store[key] = [
            ts for ts in _memory_store[key]
            if ts > hour_ago
        ]
        if not _memory_store[key]:
            del _memory_store[key]
