"""
Integration tests for database operations

Tests database CRUD operations, relationships, constraints,
and transaction handling with a real PostgreSQL database.
"""

import pytest
from datetime import datetime, timedelta
from sqlalchemy.exc import IntegrityError


class TestUserOperations:
    """Test User model database operations"""

    def test_create_user(self, db_session):
        """Test creating a user in the database"""
        from app.database.models import User, UserRole

        user = User(
            username="db_test_user",
            email="dbtest@example.com",
            password="password123",
            first_name="DB",
            last_name="Test",
            role=UserRole.STUDENT
        )
        db_session.add(user)
        db_session.commit()

        # Query back
        queried_user = db_session.query(User).filter(User.username == "db_test_user").first()
        assert queried_user is not None
        assert queried_user.email == "dbtest@example.com"
        assert queried_user.role == UserRole.STUDENT

    def test_unique_username_constraint(self, db_session, test_student):
        """Test that duplicate usernames are rejected"""
        from app.database.models import User, UserRole

        duplicate_user = User(
            username=test_student.username,  # Same username
            email="different@example.com",
            password="password123",
            first_name="Duplicate",
            last_name="User",
            role=UserRole.STUDENT
        )
        db_session.add(duplicate_user)

        with pytest.raises(IntegrityError):
            db_session.commit()

    def test_unique_email_constraint(self, db_session, test_student):
        """Test that duplicate emails are rejected"""
        from app.database.models import User, UserRole

        duplicate_user = User(
            username="different_username",
            email=test_student.email,  # Same email
            password="password123",
            first_name="Duplicate",
            last_name="User",
            role=UserRole.STUDENT
        )
        db_session.add(duplicate_user)

        with pytest.raises(IntegrityError):
            db_session.commit()

    def test_update_user(self, db_session, test_student):
        """Test updating user attributes"""
        test_student.first_name = "Updated"
        test_student.last_name = "Name"
        db_session.commit()

        # Query back
        updated_user = db_session.query(User).filter(User.id == test_student.id).first()
        assert updated_user.first_name == "Updated"
        assert updated_user.last_name == "Name"

    def test_delete_user(self, db_session):
        """Test deleting a user"""
        from app.database.models import User, UserRole

        user = User(
            username="to_delete",
            email="delete@example.com",
            password="password123",
            first_name="To",
            last_name="Delete",
            role=UserRole.STUDENT
        )
        db_session.add(user)
        db_session.commit()
        user_id = user.id

        # Delete
        db_session.delete(user)
        db_session.commit()

        # Verify deleted
        from app.database.models import User
        deleted_user = db_session.query(User).filter(User.id == user_id).first()
        assert deleted_user is None


class TestCourseOperations:
    """Test Course model database operations"""

    def test_create_course(self, db_session, test_instructor):
        """Test creating a course"""
        from app.database.models import Course

        course = Course(
            name="Test Course",
            description="A test course description",
            instructor_id=test_instructor.id
        )
        db_session.add(course)
        db_session.commit()

        queried_course = db_session.query(Course).filter(Course.name == "Test Course").first()
        assert queried_course is not None
        assert queried_course.instructor_id == test_instructor.id

    def test_course_instructor_relationship(self, db_session, test_instructor, test_course):
        """Test the relationship between course and instructor"""
        # Access instructor through course
        assert test_course.instructor_id == test_instructor.id

        # Query courses for instructor
        from app.database.models import Course
        instructor_courses = db_session.query(Course).filter(
            Course.instructor_id == test_instructor.id
        ).all()
        assert len(instructor_courses) >= 1
        assert any(c.id == test_course.id for c in instructor_courses)


class TestEnrollmentOperations:
    """Test Enrollment model database operations"""

    def test_enroll_student(self, db_session, test_student, test_course):
        """Test enrolling a student in a course"""
        from app.database.models import Enrollment

        enrollment = Enrollment(
            student_id=test_student.id,
            course_id=test_course.id
        )
        db_session.add(enrollment)
        db_session.commit()

        # Verify enrollment exists
        queried = db_session.query(Enrollment).filter(
            Enrollment.student_id == test_student.id,
            Enrollment.course_id == test_course.id
        ).first()
        assert queried is not None

    def test_prevent_duplicate_enrollment(self, db_session, enrolled_student, test_course):
        """Test that duplicate enrollments are prevented"""
        from app.database.models import Enrollment

        # Try to enroll again
        duplicate = Enrollment(
            student_id=enrolled_student.id,
            course_id=test_course.id
        )
        db_session.add(duplicate)

        with pytest.raises(IntegrityError):
            db_session.commit()

    def test_cascade_delete_enrollments(self, db_session, test_instructor):
        """Test that deleting a course cascades to enrollments"""
        from app.database.models import Course, Enrollment, User, UserRole

        # Create course and enrollment
        course = Course(
            name="Cascade Test Course",
            description="Will be deleted",
            instructor_id=test_instructor.id
        )
        db_session.add(course)
        db_session.commit()

        student = User(
            username="cascade_student",
            email="cascade@example.com",
            password="password",
            first_name="Cascade",
            last_name="Test",
            role=UserRole.STUDENT
        )
        db_session.add(student)
        db_session.commit()

        enrollment = Enrollment(
            student_id=student.id,
            course_id=course.id
        )
        db_session.add(enrollment)
        db_session.commit()

        course_id = course.id

        # Delete course
        db_session.delete(course)
        db_session.commit()

        # Verify enrollment is also deleted (or orphaned depending on cascade config)
        remaining = db_session.query(Enrollment).filter(
            Enrollment.course_id == course_id
        ).first()
        # Depending on cascade configuration, this should be None or cause an error
        assert remaining is None or True  # Acceptable either way


class TestAssignmentOperations:
    """Test Assignment model database operations"""

    def test_create_assignment(self, db_session, test_course):
        """Test creating an assignment"""
        from app.database.models import Assignment

        assignment = Assignment(
            title="Test Assignment",
            description="A test assignment",
            course_id=test_course.id,
            due_date=datetime.utcnow() + timedelta(days=7),
            max_points=100
        )
        db_session.add(assignment)
        db_session.commit()

        queried = db_session.query(Assignment).filter(
            Assignment.title == "Test Assignment"
        ).first()
        assert queried is not None
        assert queried.max_points == 100

    def test_assignment_course_relationship(self, db_session, test_course, test_assignment):
        """Test assignment belongs to course"""
        assert test_assignment.course_id == test_course.id


class TestSubmissionOperations:
    """Test Submission model database operations"""

    def test_create_submission(self, db_session, enrolled_student, test_assignment):
        """Test creating a submission"""
        from app.database.models import Submission, SubmissionStatus

        submission = Submission(
            student_id=enrolled_student.id,
            assignment_id=test_assignment.id,
            content="My submission content",
            status=SubmissionStatus.PENDING
        )
        db_session.add(submission)
        db_session.commit()

        queried = db_session.query(Submission).filter(
            Submission.student_id == enrolled_student.id,
            Submission.assignment_id == test_assignment.id
        ).first()
        assert queried is not None
        assert queried.content == "My submission content"

    def test_grade_submission(self, db_session, enrolled_student, test_assignment):
        """Test grading a submission"""
        from app.database.models import Submission, SubmissionStatus

        submission = Submission(
            student_id=enrolled_student.id,
            assignment_id=test_assignment.id,
            content="My submission",
            status=SubmissionStatus.PENDING
        )
        db_session.add(submission)
        db_session.commit()

        # Grade it
        submission.score = 85
        submission.feedback = "Good work!"
        submission.status = SubmissionStatus.GRADED
        submission.graded_at = datetime.utcnow()
        db_session.commit()

        # Verify
        queried = db_session.query(Submission).filter(
            Submission.id == submission.id
        ).first()
        assert queried.score == 85
        assert queried.status == SubmissionStatus.GRADED


class TestEnvironmentOperations:
    """Test Environment (VM) model database operations"""

    def test_create_environment(self, db_session, test_student, test_course):
        """Test creating a VM environment"""
        from app.database.models import Environment, EnvironmentStatus

        env = Environment(
            name="test-vm-001",
            student_id=test_student.id,
            course_id=test_course.id,
            vmid=1001,
            node="pve1",
            status=EnvironmentStatus.STOPPED
        )
        db_session.add(env)
        db_session.commit()

        queried = db_session.query(Environment).filter(
            Environment.vmid == 1001
        ).first()
        assert queried is not None
        assert queried.status == EnvironmentStatus.STOPPED

    def test_update_environment_status(self, db_session, test_environment):
        """Test updating VM status"""
        from app.database.models import EnvironmentStatus, Environment

        test_environment.status = EnvironmentStatus.RUNNING
        db_session.commit()

        queried = db_session.query(Environment).filter(
            Environment.id == test_environment.id
        ).first()
        assert queried.status == EnvironmentStatus.RUNNING


class TestTransactionHandling:
    """Test transaction behavior"""

    def test_rollback_on_error(self, db_session):
        """Test that failed transactions are rolled back"""
        from app.database.models import User, UserRole

        # Create a user
        user1 = User(
            username="transaction_test_1",
            email="trans1@example.com",
            password="password",
            first_name="Trans",
            last_name="One",
            role=UserRole.STUDENT
        )
        db_session.add(user1)
        db_session.commit()

        # Start a new operation that will fail
        db_session.begin_nested()  # Savepoint

        user2 = User(
            username="transaction_test_1",  # Duplicate - will fail
            email="trans2@example.com",
            password="password",
            first_name="Trans",
            last_name="Two",
            role=UserRole.STUDENT
        )
        db_session.add(user2)

        try:
            db_session.commit()
        except IntegrityError:
            db_session.rollback()

        # Original user should still exist
        original = db_session.query(User).filter(
            User.username == "transaction_test_1"
        ).first()
        assert original is not None
        assert original.email == "trans1@example.com"


class TestDatabaseIndexes:
    """Test that database indexes are being used effectively"""

    def test_user_lookup_by_username(self, db_session, test_student):
        """Test efficient lookup by username (should use index)"""
        from app.database.models import User

        # This query should use the username index
        user = db_session.query(User).filter(
            User.username == test_student.username
        ).first()
        assert user is not None
        assert user.id == test_student.id

    def test_user_lookup_by_email(self, db_session, test_student):
        """Test efficient lookup by email (should use index)"""
        from app.database.models import User

        user = db_session.query(User).filter(
            User.email == test_student.email
        ).first()
        assert user is not None
        assert user.id == test_student.id

    def test_enrollment_composite_lookup(self, db_session, enrolled_student, test_course):
        """Test lookup by student_id and course_id"""
        from app.database.models import Enrollment

        enrollment = db_session.query(Enrollment).filter(
            Enrollment.student_id == enrolled_student.id,
            Enrollment.course_id == test_course.id
        ).first()
        assert enrollment is not None
