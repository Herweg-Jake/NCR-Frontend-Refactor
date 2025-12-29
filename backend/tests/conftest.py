"""
Pytest configuration and fixtures for NCR backend tests
"""

import os
import sys
from typing import Generator
from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

# Add backend to path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

# Set test environment variables before importing app
os.environ.setdefault("ENVIRONMENT", "development")
os.environ.setdefault("DB_USER", "test_user")
os.environ.setdefault("DB_PASSWORD", "test_password")
os.environ.setdefault("DB_HOST", "localhost")
os.environ.setdefault("DB_PORT", "5432")
os.environ.setdefault("DB_NAME", "test_db")
os.environ.setdefault("REDIS_HOST", "localhost")
os.environ.setdefault("REDIS_PORT", "6379")
os.environ.setdefault("SECRET_KEY", "test-secret-key-for-testing-only")
os.environ.setdefault("KEYCLOAK_URL", "http://localhost:8080")
os.environ.setdefault("KEYCLOAK_REALM", "test")
os.environ.setdefault("KEYCLOAK_CLIENT_ID", "test-client")
os.environ.setdefault("KEYCLOAK_CLIENT_SECRET", "test-secret")
os.environ.setdefault("KEYCLOAK_REDIRECT_URI", "http://localhost:3000/callback")
os.environ.setdefault("PVE_HOST", "localhost")
os.environ.setdefault("PVE_USER", "test@pve")
os.environ.setdefault("PVE_PASSWORD", "test")
os.environ.setdefault("FRONTEND_URL", "http://localhost:3000")

from app.database import Base, get_db
from app.database.models import User, UserRole, Course, Environment


# Create in-memory SQLite database for testing
SQLALCHEMY_DATABASE_URL = "sqlite:///:memory:"

engine = create_engine(
    SQLALCHEMY_DATABASE_URL,
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def override_get_db():
    """Override database dependency for testing"""
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture(scope="function")
def db_session() -> Generator:
    """Create a fresh database session for each test"""
    Base.metadata.create_all(bind=engine)
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()
        Base.metadata.drop_all(bind=engine)


@pytest.fixture(scope="function")
def client(db_session) -> Generator:
    """Create a test client with database override"""
    from app_main import app

    app.dependency_overrides[get_db] = lambda: db_session

    with TestClient(app) as test_client:
        yield test_client

    app.dependency_overrides.clear()


@pytest.fixture
def test_user(db_session) -> User:
    """Create a test student user"""
    user = User(
        username="testuser",
        email="test@example.com",
        password="testpass",
        first_name="Test",
        last_name="User",
        role=UserRole.STUDENT
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


@pytest.fixture
def test_instructor(db_session) -> User:
    """Create a test instructor user"""
    user = User(
        username="instructor",
        email="instructor@example.com",
        password="instructorpass",
        first_name="Test",
        last_name="Instructor",
        role=UserRole.INSTRUCTOR
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


@pytest.fixture
def test_admin(db_session) -> User:
    """Create a test admin user"""
    user = User(
        username="admin",
        email="admin@example.com",
        password="adminpass",
        first_name="Test",
        last_name="Admin",
        role=UserRole.ADMIN
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


@pytest.fixture
def test_course(db_session, test_instructor) -> Course:
    """Create a test course"""
    course = Course(
        name="Test Course",
        description="A test course for unit testing",
        instructor_id=test_instructor.id
    )
    db_session.add(course)
    db_session.commit()
    db_session.refresh(course)
    return course


@pytest.fixture
def auth_headers(test_user) -> dict:
    """Generate authentication headers for test user"""
    import jwt
    from datetime import datetime, timedelta

    token_data = {
        "sub": str(test_user.id),
        "preferred_username": test_user.username,
        "email": test_user.email,
        "exp": datetime.utcnow() + timedelta(hours=1)
    }
    token = jwt.encode(token_data, os.environ["SECRET_KEY"], algorithm="HS256")
    return {"Cookie": f"access_token={token}"}


@pytest.fixture
def instructor_auth_headers(test_instructor) -> dict:
    """Generate authentication headers for instructor"""
    import jwt
    from datetime import datetime, timedelta

    token_data = {
        "sub": str(test_instructor.id),
        "preferred_username": test_instructor.username,
        "email": test_instructor.email,
        "exp": datetime.utcnow() + timedelta(hours=1)
    }
    token = jwt.encode(token_data, os.environ["SECRET_KEY"], algorithm="HS256")
    return {"Cookie": f"access_token={token}"}


@pytest.fixture
def admin_auth_headers(test_admin) -> dict:
    """Generate authentication headers for admin"""
    import jwt
    from datetime import datetime, timedelta

    token_data = {
        "sub": str(test_admin.id),
        "preferred_username": test_admin.username,
        "email": test_admin.email,
        "exp": datetime.utcnow() + timedelta(hours=1)
    }
    token = jwt.encode(token_data, os.environ["SECRET_KEY"], algorithm="HS256")
    return {"Cookie": f"access_token={token}"}


@pytest.fixture
def mock_redis():
    """Mock Redis client for testing"""
    with patch("app.core.redis_client.redis_client") as mock:
        mock.get.return_value = None
        mock.set.return_value = True
        mock.delete.return_value = True
        yield mock


@pytest.fixture
def mock_proxmox():
    """Mock Proxmox API for testing"""
    mock_pve = MagicMock()
    mock_pve.nodes.get.return_value = [{"node": "pve1", "status": "online"}]
    mock_pve.nodes.return_value.qemu.get.return_value = []
    mock_pve.nodes.return_value.lxc.get.return_value = []

    with patch("proxmoxer.ProxmoxAPI", return_value=mock_pve):
        yield mock_pve
