"""
Tests for database models
"""

import pytest
from datetime import datetime

from app.database.models import User, UserRole, Course, Enrollment, Environment


class TestUserModel:
    """Test User model"""

    def test_create_user(self, db_session):
        """Test creating a user"""
        user = User(
            username="newuser",
            email="new@example.com",
            password="password123",
            first_name="New",
            last_name="User",
            role=UserRole.STUDENT
        )
        db_session.add(user)
        db_session.commit()

        assert user.id is not None
        assert user.username == "newuser"
        assert user.role == UserRole.STUDENT
        assert user.created_at is not None

    def test_user_roles(self, db_session):
        """Test different user roles"""
        for role in [UserRole.STUDENT, UserRole.INSTRUCTOR, UserRole.ADMIN]:
            user = User(
                username=f"user_{role.value}",
                email=f"{role.value}@example.com",
                password="password",
                first_name="Test",
                last_name=role.value.capitalize(),
                role=role
            )
            db_session.add(user)

        db_session.commit()

        student = db_session.query(User).filter(User.username == "user_student").first()
        assert student.role == UserRole.STUDENT

        instructor = db_session.query(User).filter(User.username == "user_instructor").first()
        assert instructor.role == UserRole.INSTRUCTOR

        admin = db_session.query(User).filter(User.username == "user_admin").first()
        assert admin.role == UserRole.ADMIN

    def test_user_unique_username(self, db_session, test_user):
        """Test that username must be unique"""
        duplicate_user = User(
            username="testuser",  # Same as test_user
            email="different@example.com",
            password="password",
            first_name="Another",
            last_name="User",
            role=UserRole.STUDENT
        )
        db_session.add(duplicate_user)

        with pytest.raises(Exception):  # Should raise integrity error
            db_session.commit()


class TestCourseModel:
    """Test Course model"""

    def test_create_course(self, db_session, test_instructor):
        """Test creating a course"""
        course = Course(
            name="New Course",
            description="A new test course",
            instructor_id=test_instructor.id
        )
        db_session.add(course)
        db_session.commit()

        assert course.id is not None
        assert course.name == "New Course"
        assert course.instructor_id == test_instructor.id

    def test_course_instructor_relationship(self, db_session, test_course, test_instructor):
        """Test course-instructor relationship"""
        course = db_session.query(Course).filter(Course.id == test_course.id).first()
        assert course.instructor_id == test_instructor.id


class TestEnrollmentModel:
    """Test Enrollment model"""

    def test_create_enrollment(self, db_session, test_user, test_course):
        """Test creating an enrollment"""
        enrollment = Enrollment(
            user_id=test_user.id,
            course_id=test_course.id
        )
        db_session.add(enrollment)
        db_session.commit()

        assert enrollment.id is not None
        assert enrollment.enrolled_at is not None

    def test_enrollment_unique_constraint(self, db_session, test_user, test_course):
        """Test that a user can only enroll once in a course"""
        enrollment1 = Enrollment(user_id=test_user.id, course_id=test_course.id)
        db_session.add(enrollment1)
        db_session.commit()

        # Try to create duplicate enrollment
        enrollment2 = Enrollment(user_id=test_user.id, course_id=test_course.id)
        db_session.add(enrollment2)

        with pytest.raises(Exception):  # Should raise integrity error
            db_session.commit()


class TestEnvironmentModel:
    """Test Environment model"""

    def test_create_environment(self, db_session, test_user):
        """Test creating an environment/VM"""
        env = Environment(
            name="Test VM",
            user_id=test_user.id,
            vm_type="qemu",
            vmid=100,
            node="pve1"
        )
        db_session.add(env)
        db_session.commit()

        assert env.id is not None
        assert env.name == "Test VM"
        assert env.vm_type == "qemu"

    def test_environment_user_relationship(self, db_session, test_user):
        """Test environment-user relationship"""
        env = Environment(
            name="User VM",
            user_id=test_user.id,
            vm_type="lxc",
            vmid=101,
            node="pve1"
        )
        db_session.add(env)
        db_session.commit()

        assert env.user_id == test_user.id

    def test_environment_console_fields(self, db_session, test_user):
        """Test environment console connection fields"""
        env = Environment(
            name="Console VM",
            user_id=test_user.id,
            vm_type="qemu",
            vmid=102,
            node="pve1",
            console_type="vnc",
            console_host="192.168.1.100",
            console_port=5900,
            console_password="secret"
        )
        db_session.add(env)
        db_session.commit()

        assert env.console_type == "vnc"
        assert env.console_host == "192.168.1.100"
        assert env.console_port == 5900


class TestModelDefaults:
    """Test model default values"""

    def test_user_default_role(self, db_session):
        """Test that user defaults to STUDENT role if not specified"""
        user = User(
            username="defaultrole",
            email="default@example.com",
            password="password",
            first_name="Default",
            last_name="User"
            # role not specified
        )
        db_session.add(user)
        db_session.commit()

        # Refresh to get defaults
        db_session.refresh(user)
        assert user.role == UserRole.STUDENT

    def test_timestamps_auto_set(self, db_session):
        """Test that created_at is automatically set"""
        user = User(
            username="timestamp_test",
            email="timestamp@example.com",
            password="password",
            first_name="Time",
            last_name="Stamp",
            role=UserRole.STUDENT
        )
        db_session.add(user)
        db_session.commit()

        assert user.created_at is not None
        assert isinstance(user.created_at, datetime)
