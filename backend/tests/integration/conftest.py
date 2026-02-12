"""
Integration test fixtures for NCR Platform

These fixtures connect to real PostgreSQL and Redis instances.
Requires docker-compose.test.yml services to be running.
"""

import os
import sys
import time
from typing import Generator, Optional
from contextlib import contextmanager

import pytest
import redis
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker, Session
from sqlalchemy.pool import NullPool
from fastapi.testclient import TestClient
from httpx import AsyncClient
import jwt
from datetime import datetime, timedelta

# Add backend to path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))

# =============================================================================
# Integration Test Environment Variables
# =============================================================================
# These can be overridden via environment or pytest.ini

INTEGRATION_TEST_CONFIG = {
    "DB_HOST": os.environ.get("TEST_DB_HOST", "localhost"),
    "DB_PORT": os.environ.get("TEST_DB_PORT", "5433"),  # Test port
    "DB_USER": os.environ.get("TEST_DB_USER", "ncr_test"),
    "DB_PASSWORD": os.environ.get("TEST_DB_PASSWORD", "ncr_test_password"),
    "DB_NAME": os.environ.get("TEST_DB_NAME", "ncr_test_db"),
    "REDIS_HOST": os.environ.get("TEST_REDIS_HOST", "localhost"),
    "REDIS_PORT": os.environ.get("TEST_REDIS_PORT", "6380"),  # Test port
    "SECRET_KEY": os.environ.get("TEST_SECRET_KEY", "test-secret-key-for-integration-testing-only-32chars"),
}

# Set environment variables for app imports
os.environ["ENVIRONMENT"] = "testing"
os.environ["DB_HOST"] = INTEGRATION_TEST_CONFIG["DB_HOST"]
os.environ["DB_PORT"] = INTEGRATION_TEST_CONFIG["DB_PORT"]
os.environ["DB_USER"] = INTEGRATION_TEST_CONFIG["DB_USER"]
os.environ["DB_PASSWORD"] = INTEGRATION_TEST_CONFIG["DB_PASSWORD"]
os.environ["DB_NAME"] = INTEGRATION_TEST_CONFIG["DB_NAME"]
os.environ["REDIS_HOST"] = INTEGRATION_TEST_CONFIG["REDIS_HOST"]
os.environ["REDIS_PORT"] = INTEGRATION_TEST_CONFIG["REDIS_PORT"]
os.environ["SECRET_KEY"] = INTEGRATION_TEST_CONFIG["SECRET_KEY"]
os.environ["KEYCLOAK_URL"] = "http://localhost:8080"
os.environ["KEYCLOAK_REALM"] = "test"
os.environ["KEYCLOAK_CLIENT_ID"] = "test-client"
os.environ["KEYCLOAK_CLIENT_SECRET"] = "test-secret"
os.environ["KEYCLOAK_REDIRECT_URI"] = "http://localhost:3000/callback"
os.environ["PVE_HOST"] = "localhost"
os.environ["PVE_USER"] = "test@pve"
os.environ["PVE_PASSWORD"] = "test"
os.environ["FRONTEND_URL"] = "http://localhost:3000"


# =============================================================================
# Database Connection
# =============================================================================

def get_database_url() -> str:
    """Build PostgreSQL connection URL for integration tests"""
    return (
        f"postgresql://{INTEGRATION_TEST_CONFIG['DB_USER']}:"
        f"{INTEGRATION_TEST_CONFIG['DB_PASSWORD']}@"
        f"{INTEGRATION_TEST_CONFIG['DB_HOST']}:"
        f"{INTEGRATION_TEST_CONFIG['DB_PORT']}/"
        f"{INTEGRATION_TEST_CONFIG['DB_NAME']}"
    )


def wait_for_postgres(max_retries: int = 30, delay: float = 1.0) -> bool:
    """Wait for PostgreSQL to be ready"""
    from sqlalchemy import create_engine

    engine = create_engine(get_database_url(), poolclass=NullPool)

    for i in range(max_retries):
        try:
            with engine.connect() as conn:
                conn.execute(text("SELECT 1"))
            engine.dispose()
            return True
        except Exception:
            if i < max_retries - 1:
                time.sleep(delay)

    engine.dispose()
    return False


def wait_for_redis(max_retries: int = 30, delay: float = 1.0) -> bool:
    """Wait for Redis to be ready"""
    r = redis.Redis(
        host=INTEGRATION_TEST_CONFIG["REDIS_HOST"],
        port=int(INTEGRATION_TEST_CONFIG["REDIS_PORT"]),
        decode_responses=True
    )

    for i in range(max_retries):
        try:
            r.ping()
            r.close()
            return True
        except Exception:
            if i < max_retries - 1:
                time.sleep(delay)

    r.close()
    return False


# =============================================================================
# Fixtures
# =============================================================================

@pytest.fixture(scope="session")
def integration_engine():
    """Create SQLAlchemy engine for integration tests (session-scoped)"""
    # Wait for services
    if not wait_for_postgres():
        pytest.skip("PostgreSQL is not available. Run: docker compose -f docker-compose.test.yml up -d")

    if not wait_for_redis():
        pytest.skip("Redis is not available. Run: docker compose -f docker-compose.test.yml up -d")

    engine = create_engine(get_database_url(), poolclass=NullPool, echo=False)

    # Import and create all tables
    from app.database import Base
    Base.metadata.create_all(bind=engine)

    yield engine

    # Cleanup
    Base.metadata.drop_all(bind=engine)
    engine.dispose()


@pytest.fixture(scope="function")
def db_session(integration_engine) -> Generator[Session, None, None]:
    """Create a fresh database session for each test with transaction rollback"""
    connection = integration_engine.connect()
    transaction = connection.begin()

    SessionLocal = sessionmaker(bind=connection)
    session = SessionLocal()

    try:
        yield session
    finally:
        session.close()
        transaction.rollback()
        connection.close()


@pytest.fixture(scope="function")
def redis_client() -> Generator[redis.Redis, None, None]:
    """Create Redis client for integration tests"""
    r = redis.Redis(
        host=INTEGRATION_TEST_CONFIG["REDIS_HOST"],
        port=int(INTEGRATION_TEST_CONFIG["REDIS_PORT"]),
        decode_responses=True
    )

    yield r

    # Clean up test keys
    r.flushdb()
    r.close()


@pytest.fixture(scope="function")
def client(db_session) -> Generator[TestClient, None, None]:
    """Create test client with real database connection"""
    from app_main import app
    from app.database import get_db

    def override_get_db():
        try:
            yield db_session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db

    with TestClient(app, base_url="http://testserver") as test_client:
        yield test_client

    app.dependency_overrides.clear()


@pytest.fixture
def async_client(db_session) -> Generator:
    """Create async client for WebSocket testing"""
    from app_main import app
    from app.database import get_db

    def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db

    yield AsyncClient(app=app, base_url="http://testserver")

    app.dependency_overrides.clear()


# =============================================================================
# User Fixtures
# =============================================================================

@pytest.fixture
def test_student(db_session) -> "User":
    """Create a test student user in real database"""
    from app.database.models import User, UserRole

    user = User(
        username="integration_student",
        email="student@integration.test",
        password="studentpass123",
        first_name="Integration",
        last_name="Student",
        role=UserRole.STUDENT
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


@pytest.fixture
def test_instructor(db_session) -> "User":
    """Create a test instructor user in real database"""
    from app.database.models import User, UserRole

    user = User(
        username="integration_instructor",
        email="instructor@integration.test",
        password="instructorpass123",
        first_name="Integration",
        last_name="Instructor",
        role=UserRole.INSTRUCTOR
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


@pytest.fixture
def test_admin(db_session) -> "User":
    """Create a test admin user in real database"""
    from app.database.models import User, UserRole

    user = User(
        username="integration_admin",
        email="admin@integration.test",
        password="adminpass123",
        first_name="Integration",
        last_name="Admin",
        role=UserRole.ADMIN
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


# =============================================================================
# Authentication Fixtures
# =============================================================================

def create_auth_token(user, secret_key: str = None) -> str:
    """Create a JWT token for a user"""
    secret = secret_key or INTEGRATION_TEST_CONFIG["SECRET_KEY"]

    token_data = {
        "sub": str(user.id),
        "preferred_username": user.username,
        "email": user.email,
        "exp": datetime.utcnow() + timedelta(hours=1)
    }
    return jwt.encode(token_data, secret, algorithm="HS256")


@pytest.fixture
def student_auth_headers(test_student) -> dict:
    """Generate authentication headers for student"""
    token = create_auth_token(test_student)
    return {"Cookie": f"access_token={token}"}


@pytest.fixture
def instructor_auth_headers(test_instructor) -> dict:
    """Generate authentication headers for instructor"""
    token = create_auth_token(test_instructor)
    return {"Cookie": f"access_token={token}"}


@pytest.fixture
def admin_auth_headers(test_admin) -> dict:
    """Generate authentication headers for admin"""
    token = create_auth_token(test_admin)
    return {"Cookie": f"access_token={token}"}


@pytest.fixture
def authenticated_client(client, test_student) -> TestClient:
    """Return client that is already authenticated as student"""
    # Login via dev endpoint
    response = client.post(
        "/api/v1/auth/login-dev",
        json={"username": test_student.username, "password": "studentpass123"}
    )
    assert response.status_code == 200
    return client


# =============================================================================
# Course and Assignment Fixtures
# =============================================================================

@pytest.fixture
def test_course(db_session, test_instructor) -> "Course":
    """Create a test course in real database"""
    from app.database.models import Course

    course = Course(
        name="Integration Test Course",
        description="A course for integration testing",
        instructor_id=test_instructor.id
    )
    db_session.add(course)
    db_session.commit()
    db_session.refresh(course)
    return course


@pytest.fixture
def enrolled_student(db_session, test_student, test_course) -> "User":
    """Create a student enrolled in the test course"""
    from app.database.models import Enrollment

    enrollment = Enrollment(
        student_id=test_student.id,
        course_id=test_course.id
    )
    db_session.add(enrollment)
    db_session.commit()
    return test_student


@pytest.fixture
def test_assignment(db_session, test_course) -> "Assignment":
    """Create a test assignment in real database"""
    from app.database.models import Assignment
    from datetime import datetime, timedelta

    assignment = Assignment(
        title="Integration Test Assignment",
        description="An assignment for integration testing",
        course_id=test_course.id,
        due_date=datetime.utcnow() + timedelta(days=7),
        max_points=100
    )
    db_session.add(assignment)
    db_session.commit()
    db_session.refresh(assignment)
    return assignment


# =============================================================================
# VM/Environment Fixtures
# =============================================================================

@pytest.fixture
def test_environment(db_session, test_student, test_course) -> "Environment":
    """Create a test VM environment in real database"""
    from app.database.models import Environment, EnvironmentStatus

    env = Environment(
        name="integration-test-vm",
        student_id=test_student.id,
        course_id=test_course.id,
        vmid=9999,
        node="pve-test",
        status=EnvironmentStatus.STOPPED
    )
    db_session.add(env)
    db_session.commit()
    db_session.refresh(env)
    return env


# =============================================================================
# Cleanup Utilities
# =============================================================================

@pytest.fixture(autouse=True)
def cleanup_redis(redis_client):
    """Clean up Redis before and after each test"""
    redis_client.flushdb()
    yield
    redis_client.flushdb()


def pytest_configure(config):
    """Register custom markers"""
    config.addinivalue_line(
        "markers", "integration: mark test as integration test requiring Docker services"
    )


def pytest_collection_modifyitems(config, items):
    """Add integration marker to all tests in integration directory"""
    for item in items:
        if "integration" in str(item.fspath):
            item.add_marker(pytest.mark.integration)
