"""
Tests for authentication endpoints
"""

import pytest
from unittest.mock import patch, MagicMock


class TestDevAuthentication:
    """Test development authentication endpoints"""

    def test_login_dev_success(self, client, test_user):
        """Test successful dev login"""
        response = client.post(
            "/api/v1/auth/login-dev",
            json={"username": "testuser", "password": "testpass"}
        )
        assert response.status_code == 200
        data = response.json()
        assert data["message"] == "Login successful"
        assert "access_token" in data
        assert data["user"]["username"] == "testuser"
        assert data["user"]["role"] == "student"

    def test_login_dev_invalid_credentials(self, client, test_user):
        """Test dev login with wrong password"""
        response = client.post(
            "/api/v1/auth/login-dev",
            json={"username": "testuser", "password": "wrongpass"}
        )
        assert response.status_code == 401
        assert "Invalid" in response.json()["detail"]

    def test_login_dev_missing_username(self, client):
        """Test dev login without username"""
        response = client.post(
            "/api/v1/auth/login-dev",
            json={"password": "testpass"}
        )
        assert response.status_code == 400

    def test_login_dev_missing_password(self, client):
        """Test dev login without password"""
        response = client.post(
            "/api/v1/auth/login-dev",
            json={"username": "testuser"}
        )
        assert response.status_code == 400

    def test_login_dev_nonexistent_user(self, client):
        """Test dev login with non-existent user"""
        response = client.post(
            "/api/v1/auth/login-dev",
            json={"username": "nonexistent", "password": "testpass"}
        )
        assert response.status_code == 401

    def test_login_dev_sets_cookies(self, client, test_user):
        """Test that dev login sets required cookies"""
        response = client.post(
            "/api/v1/auth/login-dev",
            json={"username": "testuser", "password": "testpass"}
        )
        assert response.status_code == 200
        # Check cookies are set
        cookies = response.cookies
        assert "access_token" in cookies or "access_token" in str(response.headers.get("set-cookie", ""))

    def test_login_dev_returns_role(self, client, test_instructor):
        """Test that login returns correct role"""
        response = client.post(
            "/api/v1/auth/login-dev",
            json={"username": "instructor", "password": "instructorpass"}
        )
        assert response.status_code == 200
        data = response.json()
        assert data["user"]["role"] == "instructor"


class TestGetCurrentUser:
    """Test /me endpoint"""

    def test_get_me_authenticated(self, client, test_user, auth_headers):
        """Test getting current user when authenticated"""
        response = client.get("/api/v1/auth/me", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert data["username"] == "testuser"

    def test_get_me_unauthenticated(self, client):
        """Test getting current user without authentication"""
        response = client.get("/api/v1/auth/me")
        assert response.status_code == 401


class TestLogout:
    """Test logout endpoint"""

    def test_logout_success(self, client, test_user, auth_headers):
        """Test successful logout"""
        # First login
        login_response = client.post(
            "/api/v1/auth/login-dev",
            json={"username": "testuser", "password": "testpass"}
        )
        assert login_response.status_code == 200

        # Then logout
        response = client.post("/api/v1/auth/logout")
        assert response.status_code == 200
        data = response.json()
        assert data["message"] == "Logged out successfully"


class TestTokenRefresh:
    """Test token refresh endpoint"""

    def test_refresh_with_valid_token(self, client, test_user, auth_headers):
        """Test token refresh with valid token"""
        response = client.post("/api/v1/auth/refresh", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert "access_token" in data

    def test_refresh_without_token(self, client):
        """Test token refresh without token"""
        response = client.post("/api/v1/auth/refresh")
        assert response.status_code == 401
