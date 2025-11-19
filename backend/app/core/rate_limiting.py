"""
Rate Limiting Middleware
Protect API endpoints from abuse
"""

from fastapi import Request, HTTPException
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
from datetime import datetime, timedelta
from typing import Dict, Tuple
import time

# In-memory rate limit storage (use Redis in production)
_rate_limits: Dict[str, Dict[str, Tuple[int, float]]] = {}

class RateLimitMiddleware(BaseHTTPMiddleware):
    """
    Rate limiting middleware

    Default limits:
    - 100 requests per minute per IP
    - 1000 requests per hour per IP
    - Stricter limits for auth endpoints
    """

    def __init__(self, app, requests_per_minute: int = 100, requests_per_hour: int = 1000):
        super().__init__(app)
        self.requests_per_minute = requests_per_minute
        self.requests_per_hour = requests_per_hour

        # Special limits for sensitive endpoints
        self.endpoint_limits = {
            "/api/v1/auth/login": (5, 60),  # 5 requests per minute
            "/api/v1/auth/login-dev": (5, 60),
            "/api/v1/auth/register": (3, 60),
        }

    async def dispatch(self, request: Request, call_next):
        # Skip rate limiting for health checks
        if request.url.path in ["/health", "/api/v1/health", "/api/v1/monitoring/health"]:
            return await call_next(request)

        # Get client identifier (IP address)
        client_id = self.get_client_id(request)
        endpoint = request.url.path

        # Check rate limits
        if not self.check_rate_limit(client_id, endpoint):
            return JSONResponse(
                status_code=429,
                content={
                    "detail": "Rate limit exceeded. Please try again later.",
                    "retry_after": 60
                },
                headers={"Retry-After": "60"}
            )

        response = await call_next(request)
        return response

    def get_client_id(self, request: Request) -> str:
        """Get client identifier from request"""
        # Try X-Forwarded-For first (if behind proxy)
        forwarded = request.headers.get("X-Forwarded-For")
        if forwarded:
            return forwarded.split(",")[0].strip()

        # Fall back to direct client IP
        if request.client:
            return request.client.host

        return "unknown"

    def check_rate_limit(self, client_id: str, endpoint: str) -> bool:
        """
        Check if request is within rate limits
        Returns True if allowed, False if rate limited
        """
        current_time = time.time()

        # Check endpoint-specific limits first
        if endpoint in self.endpoint_limits:
            limit, window = self.endpoint_limits[endpoint]
            key = f"{client_id}:{endpoint}"

            if key not in _rate_limits:
                _rate_limits[key] = {}

            # Clean old entries
            _rate_limits[key] = {
                ts: count for ts, count in _rate_limits[key].items()
                if current_time - float(ts) < window
            }

            # Count requests in window
            total_requests = sum(_rate_limits[key].values())

            if total_requests >= limit:
                return False

            # Record this request
            timestamp_key = str(current_time)
            _rate_limits[key][timestamp_key] = _rate_limits[key].get(timestamp_key, 0) + 1
            return True

        # Global rate limiting
        key = client_id
        if key not in _rate_limits:
            _rate_limits[key] = {}

        # Clean entries older than 1 hour
        _rate_limits[key] = {
            ts: count for ts, count in _rate_limits[key].items()
            if current_time - float(ts) < 3600
        }

        # Check minute limit
        minute_ago = current_time - 60
        minute_requests = sum(
            count for ts, count in _rate_limits[key].items()
            if float(ts) > minute_ago
        )

        if minute_requests >= self.requests_per_minute:
            return False

        # Check hour limit
        hour_requests = sum(_rate_limits[key].values())

        if hour_requests >= self.requests_per_hour:
            return False

        # Record this request
        timestamp_key = str(current_time)
        _rate_limits[key][timestamp_key] = _rate_limits[key].get(timestamp_key, 0) + 1

        return True


def cleanup_rate_limits():
    """
    Cleanup old rate limit entries
    Call this periodically (e.g., every 5 minutes)
    """
    current_time = time.time()
    hour_ago = current_time - 3600

    for client_id in list(_rate_limits.keys()):
        _rate_limits[client_id] = {
            ts: count for ts, count in _rate_limits[client_id].items()
            if float(ts) > hour_ago
        }

        # Remove empty clients
        if not _rate_limits[client_id]:
            del _rate_limits[client_id]


# Database-backed rate limiting (for production)
from sqlalchemy.orm import Session
from app.database.models import RateLimit

def check_rate_limit_db(
    db: Session,
    identifier: str,
    endpoint: str,
    limit: int = 100,
    window_seconds: int = 60
) -> bool:
    """
    Check rate limit using database
    More persistent but slower than in-memory
    """
    # Find or create rate limit record
    rate_limit = db.query(RateLimit).filter(
        RateLimit.identifier == identifier,
        RateLimit.endpoint == endpoint
    ).first()

    current_time = datetime.now()

    if not rate_limit:
        # First request
        rate_limit = RateLimit(
            identifier=identifier,
            endpoint=endpoint,
            request_count=1,
            window_start=current_time
        )
        db.add(rate_limit)
        db.commit()
        return True

    # Check if window has expired
    window_end = rate_limit.window_start + timedelta(seconds=window_seconds)

    if current_time > window_end:
        # Reset window
        rate_limit.window_start = current_time
        rate_limit.request_count = 1
        db.commit()
        return True

    # Check if limit exceeded
    if rate_limit.request_count >= limit:
        return False

    # Increment counter
    rate_limit.request_count += 1
    db.commit()
    return True
