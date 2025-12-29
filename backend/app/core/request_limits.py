"""
Request Body Size Limiting Middleware
Prevents denial-of-service through oversized request bodies
"""

from fastapi import Request, HTTPException, status
from starlette.middleware.base import BaseHTTPMiddleware


class RequestSizeLimitMiddleware(BaseHTTPMiddleware):
    """
    Middleware to limit request body sizes.
    Prevents memory exhaustion from large uploads.
    """

    # Default limits in bytes
    DEFAULT_LIMIT = 1 * 1024 * 1024  # 1 MB
    FILE_UPLOAD_LIMIT = 50 * 1024 * 1024  # 50 MB for file uploads

    # Paths with custom limits
    UPLOAD_PATHS = ["/api/v1/upload", "/api/v1/assignments/submit"]

    def __init__(self, app, default_limit: int = None, upload_limit: int = None):
        super().__init__(app)
        self.default_limit = default_limit or self.DEFAULT_LIMIT
        self.upload_limit = upload_limit or self.FILE_UPLOAD_LIMIT

    async def dispatch(self, request: Request, call_next):
        # Skip size check for GET, HEAD, OPTIONS requests
        if request.method in ("GET", "HEAD", "OPTIONS"):
            return await call_next(request)

        # Get content length if available
        content_length = request.headers.get("content-length")

        if content_length:
            content_length = int(content_length)
            limit = self._get_limit_for_path(request.url.path)

            if content_length > limit:
                raise HTTPException(
                    status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                    detail=f"Request body too large. Maximum size is {limit // 1024 // 1024} MB.",
                )

        return await call_next(request)

    def _get_limit_for_path(self, path: str) -> int:
        """Get the appropriate size limit for a path."""
        for upload_path in self.UPLOAD_PATHS:
            if path.startswith(upload_path):
                return self.upload_limit
        return self.default_limit


async def validate_json_body_size(request: Request, max_size: int = 1024 * 1024):
    """
    Dependency to validate JSON body size.
    Use this for specific endpoints that need stricter limits.
    """
    content_length = request.headers.get("content-length")
    if content_length and int(content_length) > max_size:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"Request body too large. Maximum size is {max_size // 1024} KB.",
        )
