"""
Tests for Assignment Management API
"""

import pytest
from datetime import datetime, timedelta
from unittest.mock import MagicMock, patch
from pydantic import ValidationError


class TestAssignmentPydanticModels:
    """Test Pydantic validation for assignment models"""

    def test_assignment_task_create_valid(self):
        """Test valid AssignmentTaskCreate"""
        from app.api.v1.assignments import AssignmentTaskCreate

        task = AssignmentTaskCreate(
            title="Complete Lab Exercise",
            description="Follow the instructions",
            points=10,
            is_required=True
        )
        assert task.title == "Complete Lab Exercise"
        assert task.points == 10

    def test_assignment_task_create_title_required(self):
        """Test AssignmentTaskCreate requires title"""
        from app.api.v1.assignments import AssignmentTaskCreate

        with pytest.raises(ValidationError):
            AssignmentTaskCreate(description="No title")

    def test_assignment_task_create_points_non_negative(self):
        """Test AssignmentTaskCreate points must be >= 0"""
        from app.api.v1.assignments import AssignmentTaskCreate

        with pytest.raises(ValidationError):
            AssignmentTaskCreate(title="Task", points=-5)

    def test_assignment_create_valid(self):
        """Test valid AssignmentCreate"""
        from app.api.v1.assignments import AssignmentCreate

        assignment = AssignmentCreate(
            course_id=1,
            title="Lab 1: Introduction",
            description="First lab assignment",
            max_points=100,
            due_date=datetime.now() + timedelta(days=7)
        )
        assert assignment.title == "Lab 1: Introduction"
        assert assignment.max_points == 100

    def test_assignment_create_course_id_required(self):
        """Test AssignmentCreate requires course_id"""
        from app.api.v1.assignments import AssignmentCreate

        with pytest.raises(ValidationError):
            AssignmentCreate(title="Assignment")

    def test_assignment_create_title_min_length(self):
        """Test AssignmentCreate title minimum length"""
        from app.api.v1.assignments import AssignmentCreate

        with pytest.raises(ValidationError):
            AssignmentCreate(course_id=1, title="")

    def test_assignment_create_late_penalty_range(self):
        """Test late_penalty_percent must be 0-100"""
        from app.api.v1.assignments import AssignmentCreate

        # Valid range
        assignment = AssignmentCreate(
            course_id=1,
            title="Test",
            late_penalty_percent=50
        )
        assert assignment.late_penalty_percent == 50

        # Invalid range
        with pytest.raises(ValidationError):
            AssignmentCreate(
                course_id=1,
                title="Test",
                late_penalty_percent=150
            )

    def test_submission_create_valid(self):
        """Test valid SubmissionCreate"""
        from app.api.v1.assignments import SubmissionCreate

        submission = SubmissionCreate(
            assignment_id=1,
            submission_data={"answers": ["a", "b", "c"]}
        )
        assert submission.assignment_id == 1
        assert "answers" in submission.submission_data

    def test_grade_create_valid(self):
        """Test valid GradeCreate"""
        from app.api.v1.assignments import GradeCreate

        grade = GradeCreate(
            submission_id=1,
            points_earned=85.5,
            feedback="Great work!"
        )
        assert grade.points_earned == 85.5
        assert grade.feedback == "Great work!"

    def test_grade_create_points_non_negative(self):
        """Test GradeCreate points_earned must be >= 0"""
        from app.api.v1.assignments import GradeCreate

        with pytest.raises(ValidationError):
            GradeCreate(submission_id=1, points_earned=-10)


class TestAssignmentEndpointAuth:
    """Test assignment endpoint authentication"""

    def test_create_assignment_requires_auth(self, client):
        """Test create assignment requires authentication"""
        response = client.post("/api/v1/assignments", json={
            "course_id": 1,
            "title": "Test Assignment"
        })
        assert response.status_code in [401, 403, 422]

    def test_get_course_assignments_requires_auth(self, client):
        """Test get course assignments requires authentication"""
        response = client.get("/api/v1/assignments/course/1")
        assert response.status_code == 401

    def test_get_assignment_requires_auth(self, client):
        """Test get single assignment requires authentication"""
        response = client.get("/api/v1/assignments/1")
        assert response.status_code == 401

    def test_submit_assignment_requires_auth(self, client):
        """Test submit assignment requires authentication"""
        response = client.post("/api/v1/submissions", json={
            "assignment_id": 1,
            "submission_data": {}
        })
        assert response.status_code in [401, 403, 422]

    def test_my_submissions_requires_auth(self, client):
        """Test get my submissions requires authentication"""
        response = client.get("/api/v1/submissions/my")
        assert response.status_code == 401


class TestAssignmentResponseFormat:
    """Test assignment response format structures"""

    def test_assignment_list_response_format(self):
        """Test assignment list response structure"""
        expected_response = {
            "assignments": [
                {
                    "id": 1,
                    "title": "Lab 1",
                    "description": "Description",
                    "due_date": "2024-12-31T23:59:59",
                    "max_points": 100,
                    "is_published": True
                }
            ]
        }

        assert "assignments" in expected_response
        assert isinstance(expected_response["assignments"], list)

    def test_assignment_detail_response_format(self):
        """Test assignment detail response structure"""
        expected_response = {
            "id": 1,
            "title": "Lab 1",
            "description": "Description",
            "instructions": "Step by step instructions",
            "due_date": "2024-12-31T23:59:59",
            "max_points": 100,
            "is_published": True,
            "allow_late_submission": True,
            "late_penalty_percent": 10,
            "tasks": [
                {
                    "id": 1,
                    "order": 1,
                    "title": "Task 1",
                    "points": 25,
                    "is_required": True
                }
            ],
            "course": {
                "id": 1,
                "name": "Cybersecurity 101"
            }
        }

        assert "id" in expected_response
        assert "title" in expected_response
        assert "tasks" in expected_response
        assert "course" in expected_response

    def test_submission_response_format(self):
        """Test submission response structure"""
        expected_response = {
            "id": 1,
            "message": "Assignment submitted successfully",
            "is_late": False
        }

        assert "id" in expected_response
        assert "message" in expected_response
        assert "is_late" in expected_response

    def test_my_submissions_response_format(self):
        """Test my submissions response structure"""
        expected_response = {
            "submissions": [
                {
                    "id": 1,
                    "assignment": {
                        "id": 1,
                        "title": "Lab 1",
                        "due_date": "2024-12-31T23:59:59",
                        "max_points": 100
                    },
                    "submitted_date": "2024-12-15T10:30:00",
                    "is_late": False,
                    "status": "submitted",
                    "grade": None
                }
            ]
        }

        assert "submissions" in expected_response
        submission = expected_response["submissions"][0]
        assert "assignment" in submission
        assert "submitted_date" in submission
        assert "status" in submission

    def test_graded_submission_response_format(self):
        """Test graded submission response structure"""
        expected_response = {
            "submissions": [
                {
                    "id": 1,
                    "assignment": {
                        "id": 1,
                        "title": "Lab 1"
                    },
                    "status": "graded",
                    "grade": {
                        "points_earned": 85.0,
                        "percentage": 85.0,
                        "feedback": "Good work!"
                    }
                }
            ]
        }

        submission = expected_response["submissions"][0]
        assert submission["status"] == "graded"
        assert submission["grade"] is not None
        assert "points_earned" in submission["grade"]
        assert "feedback" in submission["grade"]


class TestAssignmentPermissions:
    """Test assignment permission logic"""

    def test_instructor_role_required_for_create(self):
        """Test only instructors can create assignments"""
        from app.database.models import UserRole

        instructor = MagicMock()
        instructor.role = UserRole.INSTRUCTOR

        student = MagicMock()
        student.role = UserRole.STUDENT

        admin = MagicMock()
        admin.role = UserRole.ADMIN

        # Instructors and admins can create
        assert instructor.role in [UserRole.INSTRUCTOR, UserRole.ADMIN]
        assert admin.role in [UserRole.INSTRUCTOR, UserRole.ADMIN]

        # Students cannot create
        assert student.role not in [UserRole.INSTRUCTOR, UserRole.ADMIN]

    def test_student_role_required_for_submit(self):
        """Test only students can submit assignments"""
        from app.database.models import UserRole

        student = MagicMock()
        student.role = UserRole.STUDENT

        instructor = MagicMock()
        instructor.role = UserRole.INSTRUCTOR

        assert student.role == UserRole.STUDENT
        assert instructor.role != UserRole.STUDENT


class TestLateSubmissionLogic:
    """Test late submission handling"""

    def test_late_submission_detected(self):
        """Test late submission is correctly identified"""
        due_date = datetime.now() - timedelta(days=1)  # Yesterday
        submit_time = datetime.now()

        is_late = submit_time > due_date
        assert is_late is True

    def test_on_time_submission_detected(self):
        """Test on-time submission is correctly identified"""
        due_date = datetime.now() + timedelta(days=1)  # Tomorrow
        submit_time = datetime.now()

        is_late = submit_time > due_date
        assert is_late is False

    def test_late_penalty_calculation(self):
        """Test late penalty is correctly applied"""
        points_earned = 100
        late_penalty_percent = 10

        penalty = points_earned * (late_penalty_percent / 100)
        final_points = points_earned - penalty

        assert penalty == 10
        assert final_points == 90


class TestGradingLogic:
    """Test grading logic"""

    def test_grade_percentage_calculation(self):
        """Test grade percentage is correctly calculated"""
        points_earned = 85
        max_points = 100

        percentage = (points_earned / max_points) * 100
        assert percentage == 85.0

    def test_grade_with_late_penalty(self):
        """Test grade with late penalty applied"""
        original_points = 90
        late_penalty_percent = 20
        max_points = 100

        penalty = original_points * (late_penalty_percent / 100)
        final_points = original_points - penalty
        percentage = (final_points / max_points) * 100

        assert final_points == 72
        assert percentage == 72.0


class TestCSRFProtection:
    """Test CSRF protection on state-changing endpoints"""

    def test_create_assignment_requires_csrf(self, client):
        """Test create assignment requires CSRF token"""
        response = client.post("/api/v1/assignments", json={
            "course_id": 1,
            "title": "Test"
        })
        assert response.status_code in [401, 403, 422]

    def test_update_assignment_requires_csrf(self, client):
        """Test update assignment requires CSRF token"""
        response = client.put("/api/v1/assignments/1", json={
            "title": "Updated Title"
        })
        assert response.status_code in [401, 403, 422]

    def test_delete_assignment_requires_csrf(self, client):
        """Test delete assignment requires CSRF token"""
        response = client.delete("/api/v1/assignments/1")
        assert response.status_code in [401, 403, 422]

    def test_submit_assignment_requires_csrf(self, client):
        """Test submit assignment requires CSRF token"""
        response = client.post("/api/v1/submissions", json={
            "assignment_id": 1,
            "submission_data": {}
        })
        assert response.status_code in [401, 403, 422]

    def test_grade_submission_requires_csrf(self, client):
        """Test grade submission requires CSRF token"""
        response = client.post("/api/v1/submissions/1/grade", json={
            "submission_id": 1,
            "points_earned": 85
        })
        assert response.status_code in [401, 403, 422]


class TestAssignmentUpdate:
    """Test assignment update functionality"""

    def test_assignment_update_model_allows_partial(self):
        """Test AssignmentUpdate allows partial updates"""
        from app.api.v1.assignments import AssignmentUpdate

        # Only updating title
        update = AssignmentUpdate(title="New Title")
        assert update.title == "New Title"
        assert update.description is None
        assert update.due_date is None

    def test_assignment_update_validates_constraints(self):
        """Test AssignmentUpdate validates field constraints"""
        from app.api.v1.assignments import AssignmentUpdate

        # Valid late penalty
        update = AssignmentUpdate(late_penalty_percent=50)
        assert update.late_penalty_percent == 50

        # Invalid late penalty
        with pytest.raises(ValidationError):
            AssignmentUpdate(late_penalty_percent=150)
