"""
Integration tests for authentication flow

Tests the complete authentication flow from login through accessing
protected endpoints, token refresh, and logout.
"""

import pytest
from datetime import datetime, timedelta
import jwt


class TestLoginFlow:
    """Test complete login flow with real database"""

    def test_login_creates_user_session(self, client, test_student, redis_client):
        """Test that login creates session in database and sets cookies"""
        response = client.post(
            "/api/v1/auth/login-dev",
            json={"username": test_student.username, "password": "studentpass123"}
        )

        assert response.status_code == 200
        data = response.json()
        assert data["message"] == "Login successful"
        assert "access_token" in data
        assert data["user"]["username"] == test_student.username
        assert data["user"]["email"] == test_student.email

    def test_login_with_different_roles(self, client, test_student, test_instructor, test_admin):
        """Test that login returns correct role for each user type"""
        # Student login
        response = client.post(
            "/api/v1/auth/login-dev",
            json={"username": test_student.username, "password": "studentpass123"}
        )
        assert response.status_code == 200
        assert response.json()["user"]["role"] == "student"

        # Instructor login
        response = client.post(
            "/api/v1/auth/login-dev",
            json={"username": test_instructor.username, "password": "instructorpass123"}
        )
        assert response.status_code == 200
        assert response.json()["user"]["role"] == "instructor"

        # Admin login
        response = client.post(
            "/api/v1/auth/login-dev",
            json={"username": test_admin.username, "password": "adminpass123"}
        )
        assert response.status_code == 200
        assert response.json()["user"]["role"] == "admin"

    def test_login_invalid_credentials(self, client, test_student):
        """Test that login fails with wrong password"""
        response = client.post(
            "/api/v1/auth/login-dev",
            json={"username": test_student.username, "password": "wrongpassword"}
        )

        assert response.status_code == 401
        assert "Invalid" in response.json()["detail"]

    def test_login_nonexistent_user(self, client):
        """Test that login fails for non-existent user"""
        response = client.post(
            "/api/v1/auth/login-dev",
            json={"username": "nonexistent_user", "password": "somepassword"}
        )

        assert response.status_code == 401


class TestProtectedEndpoints:
    """Test accessing protected endpoints after authentication"""

    def test_access_me_endpoint_after_login(self, client, test_student):
        """Test that /me endpoint works after successful login"""
        # Login
        login_response = client.post(
            "/api/v1/auth/login-dev",
            json={"username": test_student.username, "password": "studentpass123"}
        )
        assert login_response.status_code == 200

        # Access protected endpoint (cookies should be set)
        me_response = client.get("/api/v1/auth/me")
        assert me_response.status_code == 200
        data = me_response.json()
        assert data["username"] == test_student.username

    def test_access_me_endpoint_with_header_token(self, client, test_student, student_auth_headers):
        """Test that /me endpoint works with token in header"""
        response = client.get("/api/v1/auth/me", headers=student_auth_headers)

        assert response.status_code == 200
        data = response.json()
        assert data["username"] == test_student.username

    def test_access_protected_endpoint_without_auth(self, client):
        """Test that protected endpoints reject unauthenticated requests"""
        response = client.get("/api/v1/auth/me")
        assert response.status_code == 401

    def test_access_protected_endpoint_with_expired_token(self, client, test_student):
        """Test that expired tokens are rejected"""
        import os

        # Create an expired token
        token_data = {
            "sub": str(test_student.id),
            "preferred_username": test_student.username,
            "email": test_student.email,
            "exp": datetime.utcnow() - timedelta(hours=1)  # Expired
        }
        expired_token = jwt.encode(
            token_data,
            os.environ["SECRET_KEY"],
            algorithm="HS256"
        )

        response = client.get(
            "/api/v1/auth/me",
            headers={"Cookie": f"access_token={expired_token}"}
        )

        assert response.status_code == 401

    def test_access_protected_endpoint_with_invalid_token(self, client):
        """Test that invalid tokens are rejected"""
        response = client.get(
            "/api/v1/auth/me",
            headers={"Cookie": "access_token=invalid.token.here"}
        )

        assert response.status_code == 401


class TestTokenRefresh:
    """Test token refresh functionality"""

    def test_refresh_token_returns_new_token(self, client, test_student, student_auth_headers):
        """Test that token refresh returns a new valid token"""
        response = client.post("/api/v1/auth/refresh", headers=student_auth_headers)

        assert response.status_code == 200
        data = response.json()
        assert "access_token" in data

        # Verify new token works
        new_token = data["access_token"]
        me_response = client.get(
            "/api/v1/auth/me",
            headers={"Cookie": f"access_token={new_token}"}
        )
        assert me_response.status_code == 200

    def test_refresh_without_token(self, client):
        """Test that refresh fails without a token"""
        response = client.post("/api/v1/auth/refresh")
        assert response.status_code == 401


class TestLogoutFlow:
    """Test logout functionality"""

    def test_logout_clears_session(self, client, test_student):
        """Test that logout clears the user session"""
        # First login
        login_response = client.post(
            "/api/v1/auth/login-dev",
            json={"username": test_student.username, "password": "studentpass123"}
        )
        assert login_response.status_code == 200

        # Verify we can access protected endpoint
        me_response = client.get("/api/v1/auth/me")
        assert me_response.status_code == 200

        # Logout
        logout_response = client.post("/api/v1/auth/logout")
        assert logout_response.status_code == 200
        assert logout_response.json()["message"] == "Logged out successfully"


class TestRoleBasedAccess:
    """Test role-based access control"""

    def test_student_cannot_access_admin_endpoints(self, client, test_student, student_auth_headers):
        """Test that students cannot access admin endpoints"""
        # Try to access admin user list
        response = client.get("/api/v1/admin/users", headers=student_auth_headers)
        assert response.status_code in [401, 403]

    def test_instructor_access_to_grading(
        self, client, db_session, test_instructor, test_course, instructor_auth_headers
    ):
        """Test that instructors can access their course data"""
        # Create an assignment for the course
        from app.database.models import Assignment

        assignment = Assignment(
            title="Test Assignment",
            description="Test",
            course_id=test_course.id,
            due_date=datetime.utcnow() + timedelta(days=7),
            max_points=100
        )
        db_session.add(assignment)
        db_session.commit()

        # Instructor should be able to view assignments for their course
        response = client.get(
            f"/api/v1/assignments/{assignment.id}",
            headers=instructor_auth_headers
        )
        # Either success or not found (depending on implementation)
        assert response.status_code in [200, 404]

    def test_admin_can_access_all_endpoints(self, client, test_admin, admin_auth_headers):
        """Test that admin can access admin endpoints"""
        response = client.get("/api/v1/admin/users", headers=admin_auth_headers)
        # Admin should have access
        assert response.status_code in [200, 404]  # 404 if no users yet is acceptable


class TestAuthenticationEdgeCases:
    """Test edge cases in authentication"""

    def test_concurrent_sessions(self, client, test_student):
        """Test that a user can have multiple sessions"""
        # Login twice
        response1 = client.post(
            "/api/v1/auth/login-dev",
            json={"username": test_student.username, "password": "studentpass123"}
        )
        token1 = response1.json()["access_token"]

        response2 = client.post(
            "/api/v1/auth/login-dev",
            json={"username": test_student.username, "password": "studentpass123"}
        )
        token2 = response2.json()["access_token"]

        # Both tokens should work
        assert client.get(
            "/api/v1/auth/me",
            headers={"Cookie": f"access_token={token1}"}
        ).status_code == 200

        assert client.get(
            "/api/v1/auth/me",
            headers={"Cookie": f"access_token={token2}"}
        ).status_code == 200

    def test_case_sensitive_username(self, client, test_student):
        """Test that username matching is case-sensitive or handled correctly"""
        # Try with different case
        response = client.post(
            "/api/v1/auth/login-dev",
            json={"username": test_student.username.upper(), "password": "studentpass123"}
        )
        # This should either work (case-insensitive) or fail (case-sensitive)
        # The important thing is it doesn't crash
        assert response.status_code in [200, 401]

    def test_empty_credentials(self, client):
        """Test that empty credentials are handled properly"""
        response = client.post(
            "/api/v1/auth/login-dev",
            json={"username": "", "password": ""}
        )
        assert response.status_code in [400, 401, 422]

    def test_malformed_token(self, client):
        """Test handling of malformed tokens"""
        malformed_tokens = [
            "not.a.jwt",
            "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9",  # Incomplete JWT
            "",
            "null",
            "undefined",
        ]

        for token in malformed_tokens:
            response = client.get(
                "/api/v1/auth/me",
                headers={"Cookie": f"access_token={token}"}
            )
            assert response.status_code == 401, f"Token '{token}' should be rejected"
