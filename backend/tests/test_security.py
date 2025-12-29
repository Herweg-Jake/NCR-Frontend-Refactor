"""
Tests for security features (CSRF, rate limiting)
"""

import pytest
import time
from unittest.mock import patch


class TestCSRFProtection:
    """Test CSRF protection"""

    def test_csrf_token_generation(self):
        """Test CSRF token generation"""
        from app.core.csrf import csrf_protection

        cookie_value, header_value = csrf_protection.generate_token()

        # Cookie should have 3 parts (token:timestamp:signature)
        parts = cookie_value.split(":")
        assert len(parts) == 3

        # Header should be the token part
        assert header_value == parts[0]

    def test_csrf_token_validation_success(self):
        """Test valid CSRF token validation"""
        from app.core.csrf import csrf_protection

        cookie_value, header_value = csrf_protection.generate_token()
        assert csrf_protection.validate_token(cookie_value, header_value) is True

    def test_csrf_token_validation_wrong_header(self):
        """Test CSRF validation with wrong header token"""
        from app.core.csrf import csrf_protection

        cookie_value, _ = csrf_protection.generate_token()
        assert csrf_protection.validate_token(cookie_value, "wrong-token") is False

    def test_csrf_token_validation_missing_cookie(self):
        """Test CSRF validation with missing cookie"""
        from app.core.csrf import csrf_protection

        _, header_value = csrf_protection.generate_token()
        assert csrf_protection.validate_token(None, header_value) is False

    def test_csrf_token_validation_missing_header(self):
        """Test CSRF validation with missing header"""
        from app.core.csrf import csrf_protection

        cookie_value, _ = csrf_protection.generate_token()
        assert csrf_protection.validate_token(cookie_value, None) is False

    def test_csrf_token_validation_tampered_signature(self):
        """Test CSRF validation with tampered signature"""
        from app.core.csrf import csrf_protection

        cookie_value, header_value = csrf_protection.generate_token()
        # Tamper with signature
        parts = cookie_value.split(":")
        parts[2] = "tampered" + parts[2][8:]
        tampered_cookie = ":".join(parts)

        assert csrf_protection.validate_token(tampered_cookie, header_value) is False

    def test_csrf_token_validation_malformed_cookie(self):
        """Test CSRF validation with malformed cookie"""
        from app.core.csrf import csrf_protection

        _, header_value = csrf_protection.generate_token()
        # Cookie with wrong format
        assert csrf_protection.validate_token("malformed", header_value) is False


class TestRateLimiter:
    """Test RateLimiter class"""

    def test_rate_limiter_allows_requests_within_limit(self):
        """Test that requests within limit are allowed"""
        from app.core.rate_limiting import RateLimiter, _memory_store

        _memory_store.clear()
        limiter = RateLimiter()
        limiter._redis_available = False  # Force memory storage

        for i in range(5):
            allowed, remaining, reset_time = limiter.check_rate_limit("test-client", 10, 60)
            assert allowed is True

    def test_rate_limiter_blocks_after_limit(self):
        """Test that requests are blocked after limit reached"""
        from app.core.rate_limiting import RateLimiter, _memory_store

        _memory_store.clear()
        limiter = RateLimiter()
        limiter._redis_available = False

        # Use up all requests
        for _ in range(5):
            limiter.check_rate_limit("block-test", 5, 60)

        # Next request should be blocked
        allowed, remaining, reset_time = limiter.check_rate_limit("block-test", 5, 60)
        assert allowed is False
        assert remaining == 0

    def test_rate_limiter_different_clients(self):
        """Test rate limits are per-client"""
        from app.core.rate_limiting import RateLimiter, _memory_store

        _memory_store.clear()
        limiter = RateLimiter()
        limiter._redis_available = False

        # Client A hits limit
        for _ in range(3):
            limiter.check_rate_limit("client-a", 3, 60)

        allowed_a, _, _ = limiter.check_rate_limit("client-a", 3, 60)
        assert allowed_a is False

        # Client B should still have requests
        allowed_b, _, _ = limiter.check_rate_limit("client-b", 3, 60)
        assert allowed_b is True

    def test_rate_limiter_returns_reset_time(self):
        """Test that reset time is returned correctly"""
        from app.core.rate_limiting import RateLimiter, _memory_store

        _memory_store.clear()
        limiter = RateLimiter()
        limiter._redis_available = False

        now = time.time()
        _, _, reset_time = limiter.check_rate_limit("reset-test", 10, 60)

        # Reset time should be approximately now + 60 seconds
        assert reset_time >= int(now + 59)
        assert reset_time <= int(now + 61)


class TestRateLimitMiddleware:
    """Test RateLimitMiddleware"""

    def test_health_endpoint_skips_rate_limit(self, client):
        """Test that health endpoints skip rate limiting"""
        for _ in range(150):  # More than any rate limit
            response = client.get("/health")
            assert response.status_code == 200

    def test_docs_endpoint_skips_rate_limit(self, client):
        """Test that docs endpoints skip rate limiting"""
        for _ in range(20):
            response = client.get("/docs")
            assert response.status_code != 429


class TestMemoryStoreCleanup:
    """Test memory store cleanup"""

    def test_cleanup_removes_old_entries(self):
        """Test that cleanup removes entries older than 1 hour"""
        from app.core.rate_limiting import _memory_store, cleanup_memory_store

        _memory_store.clear()

        # Add old entry (2 hours ago)
        old_time = time.time() - 7200
        _memory_store["old-client"] = [old_time]

        # Add current entry
        current_time = time.time()
        _memory_store["current-client"] = [current_time]

        cleanup_memory_store()

        # Old entry should be removed
        assert "old-client" not in _memory_store
        # Current entry should remain
        assert "current-client" in _memory_store


class TestAccountLockout:
    """Test account lockout functionality"""

    def test_lockout_allows_initial_attempts(self):
        """Test that initial attempts are allowed"""
        from app.core.account_lockout import AccountLockout

        lockout = AccountLockout(max_attempts=3, lockout_duration=60, attempt_window=60)
        lockout._redis_available = False  # Force memory storage

        is_locked, _ = lockout.is_locked("test-user-1")
        assert is_locked is False

    def test_lockout_tracks_failures(self):
        """Test that failures are tracked correctly"""
        from app.core.account_lockout import AccountLockout, _lockout_store

        _lockout_store.clear()
        lockout = AccountLockout(max_attempts=3, lockout_duration=60, attempt_window=60)
        lockout._redis_available = False

        # First failure
        is_locked, count, _ = lockout.record_failure("track-test")
        assert is_locked is False
        assert count == 1

        # Second failure
        is_locked, count, _ = lockout.record_failure("track-test")
        assert is_locked is False
        assert count == 2

    def test_lockout_locks_after_max_attempts(self):
        """Test that account locks after max attempts"""
        from app.core.account_lockout import AccountLockout, _lockout_store

        _lockout_store.clear()
        lockout = AccountLockout(max_attempts=3, lockout_duration=60, attempt_window=60)
        lockout._redis_available = False

        # Use up all attempts
        for _ in range(2):
            lockout.record_failure("lock-test")

        # Third attempt should lock
        is_locked, count, duration = lockout.record_failure("lock-test")
        assert is_locked is True
        assert count == 3
        assert duration == 60

    def test_lockout_blocks_when_locked(self):
        """Test that locked accounts are blocked"""
        from app.core.account_lockout import AccountLockout, _lockout_store

        _lockout_store.clear()
        lockout = AccountLockout(max_attempts=2, lockout_duration=60, attempt_window=60)
        lockout._redis_available = False

        # Lock the account
        lockout.record_failure("block-test")
        lockout.record_failure("block-test")

        # Should now be locked
        is_locked, remaining = lockout.is_locked("block-test")
        assert is_locked is True
        assert remaining > 0

    def test_lockout_success_clears_attempts(self):
        """Test that successful login clears failed attempts"""
        from app.core.account_lockout import AccountLockout, _lockout_store

        _lockout_store.clear()
        lockout = AccountLockout(max_attempts=5, lockout_duration=60, attempt_window=60)
        lockout._redis_available = False

        # Add some failures
        lockout.record_failure("success-test")
        lockout.record_failure("success-test")

        # Clear on success
        lockout.record_success("success-test")

        # Should have full attempts again
        remaining = lockout.get_remaining_attempts("success-test")
        assert remaining == 5

    def test_lockout_different_users_independent(self):
        """Test that lockout is per-user"""
        from app.core.account_lockout import AccountLockout, _lockout_store

        _lockout_store.clear()
        lockout = AccountLockout(max_attempts=2, lockout_duration=60, attempt_window=60)
        lockout._redis_available = False

        # Lock user A
        lockout.record_failure("user-a")
        lockout.record_failure("user-a")

        is_locked_a, _ = lockout.is_locked("user-a")
        is_locked_b, _ = lockout.is_locked("user-b")

        assert is_locked_a is True
        assert is_locked_b is False


class TestAuditLogging:
    """Test audit logging functionality"""

    def test_audit_log_event_types_exist(self):
        """Test that all event types are defined"""
        from app.core.audit_log import AuditEventType

        # Authentication events
        assert AuditEventType.LOGIN_SUCCESS
        assert AuditEventType.LOGIN_FAILURE
        assert AuditEventType.LOGOUT
        assert AuditEventType.ACCOUNT_LOCKED

        # Authorization events
        assert AuditEventType.ACCESS_DENIED

        # VM events
        assert AuditEventType.VM_START
        assert AuditEventType.VM_STOP

    def test_audit_log_basic_logging(self):
        """Test basic audit log functionality"""
        from app.core.audit_log import AuditLog, AuditEventType

        # Should not raise
        AuditLog.log(
            event_type=AuditEventType.LOGIN_SUCCESS,
            username="test_user",
            user_id=1,
            action="Test login"
        )

    def test_audit_log_convenience_methods(self):
        """Test convenience logging methods"""
        from app.core.audit_log import AuditLog
        from unittest.mock import MagicMock

        # Create mock request
        mock_request = MagicMock()
        mock_request.client.host = "127.0.0.1"
        mock_request.headers = {"User-Agent": "TestAgent"}
        mock_request.url.path = "/api/v1/auth/login"
        mock_request.method = "POST"

        # Should not raise
        AuditLog.login_success("user", 1, mock_request)
        AuditLog.login_failure("user", mock_request, "Bad password")
        AuditLog.account_locked("user", mock_request, 5)
        AuditLog.logout("user", 1, mock_request)

    def test_audit_log_vm_operations(self):
        """Test VM operation logging"""
        from app.core.audit_log import AuditLog
        from unittest.mock import MagicMock

        mock_request = MagicMock()
        mock_request.client.host = "127.0.0.1"
        mock_request.headers = {}
        mock_request.url.path = "/api/v1/vm/start"
        mock_request.method = "POST"

        # Should not raise
        AuditLog.vm_operation("user", 1, mock_request, "start", "vm-123")
        AuditLog.vm_operation("user", 1, mock_request, "stop", "vm-123")

    def test_audit_log_client_info_extraction(self):
        """Test client info extraction"""
        from app.core.audit_log import AuditLog
        from unittest.mock import MagicMock

        mock_request = MagicMock()
        mock_request.client.host = "192.168.1.1"
        mock_request.headers = {
            "User-Agent": "Mozilla/5.0",
            "X-Forwarded-For": "10.0.0.1, 192.168.1.1"
        }
        mock_request.headers.get = lambda x, d="unknown": {
            "User-Agent": "Mozilla/5.0",
            "X-Forwarded-For": "10.0.0.1, 192.168.1.1"
        }.get(x, d)
        mock_request.url.path = "/test"
        mock_request.method = "GET"

        client_info = AuditLog._get_client_info(mock_request)

        assert client_info["ip"] == "10.0.0.1"  # First IP from X-Forwarded-For
        assert client_info["user_agent"] == "Mozilla/5.0"
        assert client_info["path"] == "/test"
        assert client_info["method"] == "GET"


class TestRequestSizeLimits:
    """Test request body size limiting"""

    def test_request_size_middleware_allows_small_requests(self, client):
        """Test that small requests are allowed"""
        response = client.post(
            "/api/v1/auth/login-dev",
            json={"username": "test", "password": "test"}
        )
        # Should not get 413 (actual auth may fail, but size check passes)
        assert response.status_code != 413

    def test_request_size_middleware_get_limit_for_path(self):
        """Test path-based size limits"""
        from app.core.request_limits import RequestSizeLimitMiddleware

        middleware = RequestSizeLimitMiddleware(None)

        # Default path should use default limit
        default_limit = middleware._get_limit_for_path("/api/v1/auth/login")
        assert default_limit == middleware.DEFAULT_LIMIT

        # Upload path should use larger limit
        upload_limit = middleware._get_limit_for_path("/api/v1/upload/file")
        assert upload_limit == middleware.FILE_UPLOAD_LIMIT

    def test_request_size_constants(self):
        """Test that size constants are reasonable"""
        from app.core.request_limits import RequestSizeLimitMiddleware

        # Default should be 1 MB
        assert RequestSizeLimitMiddleware.DEFAULT_LIMIT == 1 * 1024 * 1024

        # Upload should be 50 MB
        assert RequestSizeLimitMiddleware.FILE_UPLOAD_LIMIT == 50 * 1024 * 1024


class TestCookieSecurity:
    """Test cookie security settings"""

    def test_dev_login_sets_cookies_with_correct_flags(self, client, test_user):
        """Test that login sets cookies with proper security flags"""
        response = client.post(
            "/api/v1/auth/login-dev",
            json={"username": "testuser", "password": "testpass"}
        )
        assert response.status_code == 200

        # Get set-cookie headers
        set_cookie_headers = response.headers.get_list("set-cookie") if hasattr(response.headers, "get_list") else [
            v for k, v in response.headers.multi_items() if k.lower() == "set-cookie"
        ]

        # Should have multiple cookies set
        assert len(set_cookie_headers) > 0

        # Check that HttpOnly is set on sensitive cookies
        access_token_cookie = [c for c in set_cookie_headers if "access_token=" in c]
        if access_token_cookie:
            assert "httponly" in access_token_cookie[0].lower()
            assert "samesite=lax" in access_token_cookie[0].lower()
