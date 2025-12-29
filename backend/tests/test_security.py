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


class TestRateLimiting:
    """Test rate limiting middleware"""

    def test_rate_limit_not_exceeded(self, client):
        """Test requests within rate limit pass through"""
        # Make a few requests - should all succeed
        for _ in range(5):
            response = client.get("/health")
            assert response.status_code == 200

    def test_health_endpoint_skips_rate_limit(self, client):
        """Test that health endpoints skip rate limiting"""
        # Health endpoints should never be rate limited
        for _ in range(150):  # More than rate limit
            response = client.get("/health")
            assert response.status_code == 200

    def test_rate_limit_check_function(self):
        """Test rate limit check logic"""
        from app.core.rate_limiting import RateLimitMiddleware

        middleware = RateLimitMiddleware(app=None, requests_per_minute=5, requests_per_hour=100)

        # Should allow first 5 requests
        for i in range(5):
            assert middleware.check_rate_limit("test-client", "/api/v1/test") is True

        # 6th request should be denied
        assert middleware.check_rate_limit("test-client", "/api/v1/test") is False

    def test_rate_limit_different_clients(self):
        """Test rate limits are per-client"""
        from app.core.rate_limiting import RateLimitMiddleware, _rate_limits

        # Clear any existing rate limits
        _rate_limits.clear()

        middleware = RateLimitMiddleware(app=None, requests_per_minute=2, requests_per_hour=100)

        # Client A should have their own limit
        assert middleware.check_rate_limit("client-a", "/api/v1/test") is True
        assert middleware.check_rate_limit("client-a", "/api/v1/test") is True
        assert middleware.check_rate_limit("client-a", "/api/v1/test") is False

        # Client B should still have requests available
        assert middleware.check_rate_limit("client-b", "/api/v1/test") is True

    def test_rate_limit_stricter_for_auth_endpoints(self):
        """Test that auth endpoints have stricter limits"""
        from app.core.rate_limiting import RateLimitMiddleware, _rate_limits

        _rate_limits.clear()

        middleware = RateLimitMiddleware(app=None, requests_per_minute=100, requests_per_hour=1000)

        # Login endpoint has limit of 5/minute
        for i in range(5):
            assert middleware.check_rate_limit("test-client", "/api/v1/auth/login") is True

        # 6th login attempt should be denied
        assert middleware.check_rate_limit("test-client", "/api/v1/auth/login") is False

    def test_rate_limit_cleanup(self):
        """Test rate limit cleanup function"""
        from app.core.rate_limiting import cleanup_rate_limits, _rate_limits

        # Add some old entries
        import time
        old_time = str(time.time() - 7200)  # 2 hours ago
        _rate_limits["old-client"] = {old_time: 100}

        # Add current entry
        current_time = str(time.time())
        _rate_limits["current-client"] = {current_time: 5}

        cleanup_rate_limits()

        # Old entries should be removed
        assert "old-client" not in _rate_limits
        # Current entries should remain
        assert "current-client" in _rate_limits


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
