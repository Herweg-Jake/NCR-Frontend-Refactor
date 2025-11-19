"""
Assignment Management API
Handles creation, distribution, submission, and grading of lab assignments
"""

from fastapi import APIRouter, Depends, HTTPException, Request, Query, UploadFile, File
from sqlalchemy.orm import Session
from sqlalchemy import func, and_, or_
from typing import List, Optional
from datetime import datetime, timedelta
from pydantic import BaseModel, Field
import json

from app.database import get_db
from app.database.models import User, UserRole
from app.core.csrf import verify_csrf_token
from app.core.redis_client import RedisCache
import jwt

router = APIRouter()

# ============================================================================
# Pydantic Models for Request/Response
# ============================================================================

class AssignmentTaskCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    description: Optional[str] = None
    points: int = Field(default=0, ge=0)
    is_required: bool = True
    validation_script: Optional[str] = None

class AssignmentCreate(BaseModel):
    course_id: int
    title: str = Field(..., min_length=1, max_length=255)
    description: Optional[str] = None
    instructions: Optional[str] = None
    due_date: Optional[datetime] = None
    max_points: int = Field(default=100, ge=0)
    allow_late_submission: bool = False
    late_penalty_percent: int = Field(default=0, ge=0, le=100)
    tasks: List[AssignmentTaskCreate] = []

class AssignmentUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=255)
    description: Optional[str] = None
    instructions: Optional[str] = None
    due_date: Optional[datetime] = None
    max_points: Optional[int] = Field(None, ge=0)
    allow_late_submission: Optional[bool] = None
    late_penalty_percent: Optional[int] = Field(None, ge=0, le=100)

class SubmissionCreate(BaseModel):
    assignment_id: int
    submission_data: dict = {}

class GradeCreate(BaseModel):
    submission_id: int
    points_earned: float = Field(..., ge=0)
    feedback: Optional[str] = None

# ============================================================================
# Authentication Helpers
# ============================================================================

async def get_current_user(request: Request, db: Session) -> User:
    """Get current authenticated user from token"""
    token = request.cookies.get("access_token")
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")

    try:
        decoded_token = jwt.decode(token, options={"verify_signature": False})
        username = decoded_token.get("preferred_username")

        if not username:
            raise HTTPException(status_code=401, detail="Username not found in token")

        user = db.query(User).filter(User.username == username).first()
        if not user:
            raise HTTPException(status_code=404, detail="User not found")

        return user
    except Exception as e:
        raise HTTPException(status_code=401, detail=f"Authentication error: {str(e)}")

# ============================================================================
# Assignment CRUD Operations
# ============================================================================

@router.post("/assignments", dependencies=[Depends(verify_csrf_token)])
async def create_assignment(
    assignment: AssignmentCreate,
    request: Request,
    db: Session = Depends(get_db)
):
    """Create a new assignment (Instructor only)"""
    user = await get_current_user(request, db)

    if user.role not in [UserRole.INSTRUCTOR, UserRole.ADMIN]:
        raise HTTPException(status_code=403, detail="Only instructors can create assignments")

    # Verify instructor owns the course
    from app.database.models import Course
    course = db.query(Course).filter(
        Course.id == assignment.course_id,
        or_(Course.instructor_id == user.id, user.role == UserRole.ADMIN)
    ).first()

    if not course:
        raise HTTPException(status_code=404, detail="Course not found or unauthorized")

    # Create assignment
    from app.database.models import Assignment
    db_assignment = Assignment(
        course_id=assignment.course_id,
        title=assignment.title,
        description=assignment.description,
        instructions=assignment.instructions,
        due_date=assignment.due_date,
        max_points=assignment.max_points,
        created_by=user.id,
        allow_late_submission=assignment.allow_late_submission,
        late_penalty_percent=assignment.late_penalty_percent
    )
    db.add(db_assignment)
    db.flush()  # Get assignment ID

    # Create tasks
    from app.database.models import AssignmentTask
    for idx, task in enumerate(assignment.tasks):
        db_task = AssignmentTask(
            assignment_id=db_assignment.id,
            task_order=idx + 1,
            title=task.title,
            description=task.description,
            points=task.points,
            is_required=task.is_required,
            validation_script=task.validation_script
        )
        db.add(db_task)

    db.commit()
    db.refresh(db_assignment)

    # Audit log
    from app.core.audit import log_action
    await log_action(
        db, user.id, "assignment_create",
        resource_type="assignment", resource_id=db_assignment.id,
        details={"title": assignment.title, "course_id": assignment.course_id}
    )

    return {
        "id": db_assignment.id,
        "message": "Assignment created successfully",
        "assignment": format_assignment(db_assignment, db)
    }

@router.get("/assignments/course/{course_id}")
async def get_course_assignments(
    course_id: int,
    include_unpublished: bool = Query(default=False),
    request: Request = None,
    db: Session = Depends(get_db)
):
    """Get all assignments for a course"""
    user = await get_current_user(request, db)

    # Check if user has access to course
    from app.database.models import Course, Enrollment, Assignment

    if user.role == UserRole.STUDENT:
        # Verify student is enrolled
        enrollment = db.query(Enrollment).filter(
            Enrollment.student_id == user.id,
            Enrollment.course_id == course_id,
            Enrollment.is_active == True
        ).first()
        if not enrollment:
            raise HTTPException(status_code=403, detail="Not enrolled in this course")
    elif user.role == UserRole.INSTRUCTOR:
        # Verify instructor teaches this course
        course = db.query(Course).filter(
            Course.id == course_id,
            Course.instructor_id == user.id
        ).first()
        if not course:
            raise HTTPException(status_code=403, detail="Not authorized for this course")

    # Build query
    query = db.query(Assignment).filter(Assignment.course_id == course_id)

    # Students only see published assignments
    if user.role == UserRole.STUDENT or not include_unpublished:
        query = query.filter(Assignment.is_published == True)

    assignments = query.order_by(Assignment.due_date.desc()).all()

    return {
        "assignments": [format_assignment(a, db, user) for a in assignments]
    }

@router.get("/assignments/{assignment_id}")
async def get_assignment(
    assignment_id: int,
    request: Request,
    db: Session = Depends(get_db)
):
    """Get detailed assignment information"""
    user = await get_current_user(request, db)

    from app.database.models import Assignment, Course, Enrollment
    assignment = db.query(Assignment).filter(Assignment.id == assignment_id).first()

    if not assignment:
        raise HTTPException(status_code=404, detail="Assignment not found")

    # Verify access
    if user.role == UserRole.STUDENT:
        if not assignment.is_published:
            raise HTTPException(status_code=404, detail="Assignment not found")

        enrollment = db.query(Enrollment).filter(
            Enrollment.student_id == user.id,
            Enrollment.course_id == assignment.course_id,
            Enrollment.is_active == True
        ).first()
        if not enrollment:
            raise HTTPException(status_code=403, detail="Not enrolled in this course")
    elif user.role == UserRole.INSTRUCTOR:
        course = db.query(Course).filter(
            Course.id == assignment.course_id,
            Course.instructor_id == user.id
        ).first()
        if not course:
            raise HTTPException(status_code=403, detail="Not authorized")

    return format_assignment(assignment, db, user, include_tasks=True)

@router.put("/assignments/{assignment_id}", dependencies=[Depends(verify_csrf_token)])
async def update_assignment(
    assignment_id: int,
    updates: AssignmentUpdate,
    request: Request,
    db: Session = Depends(get_db)
):
    """Update an assignment (Instructor only)"""
    user = await get_current_user(request, db)

    from app.database.models import Assignment, Course
    assignment = db.query(Assignment).filter(Assignment.id == assignment_id).first()

    if not assignment:
        raise HTTPException(status_code=404, detail="Assignment not found")

    # Verify permissions
    if user.role == UserRole.INSTRUCTOR:
        course = db.query(Course).filter(
            Course.id == assignment.course_id,
            Course.instructor_id == user.id
        ).first()
        if not course:
            raise HTTPException(status_code=403, detail="Not authorized")
    elif user.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Not authorized")

    # Update fields
    update_data = updates.dict(exclude_unset=True)
    for field, value in update_data.items():
        setattr(assignment, field, value)

    assignment.updated_date = datetime.now()
    db.commit()

    # Audit log
    from app.core.audit import log_action
    await log_action(
        db, user.id, "assignment_update",
        resource_type="assignment", resource_id=assignment.id,
        details=update_data
    )

    return {"message": "Assignment updated successfully"}

@router.post("/assignments/{assignment_id}/publish", dependencies=[Depends(verify_csrf_token)])
async def publish_assignment(
    assignment_id: int,
    request: Request,
    db: Session = Depends(get_db)
):
    """Publish an assignment to make it visible to students"""
    user = await get_current_user(request, db)

    from app.database.models import Assignment, Course
    assignment = db.query(Assignment).filter(Assignment.id == assignment_id).first()

    if not assignment:
        raise HTTPException(status_code=404, detail="Assignment not found")

    # Verify permissions
    if user.role == UserRole.INSTRUCTOR:
        course = db.query(Course).filter(
            Course.id == assignment.course_id,
            Course.instructor_id == user.id
        ).first()
        if not course:
            raise HTTPException(status_code=403, detail="Not authorized")
    elif user.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Not authorized")

    assignment.is_published = True
    assignment.updated_date = datetime.now()
    db.commit()

    # Notify enrolled students
    from app.database.models import Enrollment
    enrollments = db.query(Enrollment).filter(
        Enrollment.course_id == assignment.course_id,
        Enrollment.is_active == True
    ).all()

    for enrollment in enrollments:
        # Create notification
        from app.core.notifications import create_notification
        await create_notification(
            db, enrollment.student_id,
            "assignment_published",
            f"New assignment: {assignment.title}",
            f"A new assignment has been published in your course.",
            related_type="assignment",
            related_id=assignment.id
        )

    return {"message": "Assignment published successfully"}

@router.delete("/assignments/{assignment_id}", dependencies=[Depends(verify_csrf_token)])
async def delete_assignment(
    assignment_id: int,
    request: Request,
    db: Session = Depends(get_db)
):
    """Delete an assignment (Instructor only)"""
    user = await get_current_user(request, db)

    from app.database.models import Assignment, Course
    assignment = db.query(Assignment).filter(Assignment.id == assignment_id).first()

    if not assignment:
        raise HTTPException(status_code=404, detail="Assignment not found")

    # Verify permissions
    if user.role == UserRole.INSTRUCTOR:
        course = db.query(Course).filter(
            Course.id == assignment.course_id,
            Course.instructor_id == user.id
        ).first()
        if not course:
            raise HTTPException(status_code=403, detail="Not authorized")
    elif user.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Not authorized")

    db.delete(assignment)
    db.commit()

    # Audit log
    from app.core.audit import log_action
    await log_action(
        db, user.id, "assignment_delete",
        resource_type="assignment", resource_id=assignment_id,
        details={"title": assignment.title}
    )

    return {"message": "Assignment deleted successfully"}

# ============================================================================
# Submission Operations
# ============================================================================

@router.post("/submissions", dependencies=[Depends(verify_csrf_token)])
async def submit_assignment(
    submission: SubmissionCreate,
    request: Request,
    db: Session = Depends(get_db)
):
    """Submit an assignment (Student only)"""
    user = await get_current_user(request, db)

    if user.role != UserRole.STUDENT:
        raise HTTPException(status_code=403, detail="Only students can submit assignments")

    from app.database.models import Assignment, Enrollment, Submission
    assignment = db.query(Assignment).filter(Assignment.id == submission.assignment_id).first()

    if not assignment or not assignment.is_published:
        raise HTTPException(status_code=404, detail="Assignment not found")

    # Verify student is enrolled
    enrollment = db.query(Enrollment).filter(
        Enrollment.student_id == user.id,
        Enrollment.course_id == assignment.course_id,
        Enrollment.is_active == True
    ).first()
    if not enrollment:
        raise HTTPException(status_code=403, detail="Not enrolled in this course")

    # Check if already submitted
    existing = db.query(Submission).filter(
        Submission.assignment_id == assignment.id,
        Submission.student_id == user.id
    ).first()

    # Check late submission
    is_late = False
    if assignment.due_date and datetime.now() > assignment.due_date:
        if not assignment.allow_late_submission:
            raise HTTPException(status_code=400, detail="Late submissions not allowed")
        is_late = True

    if existing:
        # Update existing submission
        existing.submission_data = submission.submission_data
        existing.submitted_date = datetime.now()
        existing.is_late = is_late
        existing.status = "submitted"
        db.commit()
        db.refresh(existing)
        db_submission = existing
        message = "Assignment resubmitted successfully"
    else:
        # Create new submission
        db_submission = Submission(
            assignment_id=assignment.id,
            student_id=user.id,
            submission_data=submission.submission_data,
            is_late=is_late
        )
        db.add(db_submission)
        db.commit()
        db.refresh(db_submission)
        message = "Assignment submitted successfully"

    # Audit log
    from app.core.audit import log_action
    await log_action(
        db, user.id, "assignment_submit",
        resource_type="submission", resource_id=db_submission.id,
        details={"assignment_id": assignment.id, "is_late": is_late}
    )

    return {
        "id": db_submission.id,
        "message": message,
        "is_late": is_late
    }

@router.get("/assignments/{assignment_id}/submissions")
async def get_assignment_submissions(
    assignment_id: int,
    request: Request,
    db: Session = Depends(get_db)
):
    """Get all submissions for an assignment (Instructor only)"""
    user = await get_current_user(request, db)

    from app.database.models import Assignment, Course, Submission, Grade
    assignment = db.query(Assignment).filter(Assignment.id == assignment_id).first()

    if not assignment:
        raise HTTPException(status_code=404, detail="Assignment not found")

    # Verify permissions
    if user.role == UserRole.INSTRUCTOR:
        course = db.query(Course).filter(
            Course.id == assignment.course_id,
            Course.instructor_id == user.id
        ).first()
        if not course:
            raise HTTPException(status_code=403, detail="Not authorized")
    elif user.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Not authorized")

    submissions = db.query(Submission).filter(
        Submission.assignment_id == assignment_id
    ).all()

    result = []
    for sub in submissions:
        student = db.query(User).filter(User.id == sub.student_id).first()
        grade = db.query(Grade).filter(Grade.submission_id == sub.id).first()

        result.append({
            "id": sub.id,
            "student": {
                "id": student.id,
                "username": student.username,
                "name": f"{student.first_name} {student.last_name}"
            },
            "submitted_date": sub.submitted_date.isoformat(),
            "is_late": sub.is_late,
            "status": sub.status,
            "grade": {
                "points_earned": float(grade.points_earned),
                "percentage": float(grade.percentage),
                "feedback": grade.feedback,
                "graded_date": grade.graded_date.isoformat()
            } if grade else None
        })

    return {"submissions": result}

@router.get("/submissions/my")
async def get_my_submissions(
    course_id: Optional[int] = Query(None),
    request: Request = None,
    db: Session = Depends(get_db)
):
    """Get student's own submissions"""
    user = await get_current_user(request, db)

    from app.database.models import Submission, Assignment, Grade
    query = db.query(Submission).filter(Submission.student_id == user.id)

    if course_id:
        query = query.join(Assignment).filter(Assignment.course_id == course_id)

    submissions = query.all()

    result = []
    for sub in submissions:
        assignment = db.query(Assignment).filter(Assignment.id == sub.assignment_id).first()
        grade = db.query(Grade).filter(Grade.submission_id == sub.id).first()

        result.append({
            "id": sub.id,
            "assignment": {
                "id": assignment.id,
                "title": assignment.title,
                "due_date": assignment.due_date.isoformat() if assignment.due_date else None,
                "max_points": assignment.max_points
            },
            "submitted_date": sub.submitted_date.isoformat(),
            "is_late": sub.is_late,
            "status": sub.status,
            "grade": {
                "points_earned": float(grade.points_earned),
                "percentage": float(grade.percentage),
                "feedback": grade.feedback
            } if grade else None
        })

    return {"submissions": result}

# ============================================================================
# Grading Operations
# ============================================================================

@router.post("/submissions/{submission_id}/grade", dependencies=[Depends(verify_csrf_token)])
async def grade_submission(
    submission_id: int,
    grade_data: GradeCreate,
    request: Request,
    db: Session = Depends(get_db)
):
    """Grade a submission (Instructor only)"""
    user = await get_current_user(request, db)

    from app.database.models import Submission, Assignment, Course, Grade
    submission = db.query(Submission).filter(Submission.id == submission_id).first()

    if not submission:
        raise HTTPException(status_code=404, detail="Submission not found")

    assignment = db.query(Assignment).filter(Assignment.id == submission.assignment_id).first()

    # Verify permissions
    if user.role == UserRole.INSTRUCTOR:
        course = db.query(Course).filter(
            Course.id == assignment.course_id,
            Course.instructor_id == user.id
        ).first()
        if not course:
            raise HTTPException(status_code=403, detail="Not authorized")
    elif user.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Not authorized")

    # Apply late penalty if applicable
    points_earned = grade_data.points_earned
    if submission.is_late and assignment.late_penalty_percent > 0:
        penalty = points_earned * (assignment.late_penalty_percent / 100)
        points_earned -= penalty

    # Check for existing grade
    existing_grade = db.query(Grade).filter(Grade.submission_id == submission_id).first()

    if existing_grade:
        # Update existing grade
        existing_grade.points_earned = points_earned
        existing_grade.max_points = assignment.max_points
        existing_grade.feedback = grade_data.feedback
        existing_grade.graded_by = user.id
        existing_grade.graded_date = datetime.now()
        db.commit()
        message = "Grade updated successfully"
    else:
        # Create new grade
        db_grade = Grade(
            submission_id=submission_id,
            graded_by=user.id,
            points_earned=points_earned,
            max_points=assignment.max_points,
            feedback=grade_data.feedback
        )
        db.add(db_grade)
        db.commit()
        message = "Grade submitted successfully"

    # Update submission status
    submission.status = "graded"
    db.commit()

    # Notify student
    from app.core.notifications import create_notification
    await create_notification(
        db, submission.student_id,
        "grade_posted",
        f"Assignment graded: {assignment.title}",
        f"Your assignment has been graded. You earned {points_earned}/{assignment.max_points} points.",
        related_type="submission",
        related_id=submission.id
    )

    # Audit log
    from app.core.audit import log_action
    await log_action(
        db, user.id, "submission_grade",
        resource_type="submission", resource_id=submission_id,
        details={"points_earned": float(points_earned), "max_points": assignment.max_points}
    )

    return {"message": message}

# ============================================================================
# Helper Functions
# ============================================================================

def format_assignment(assignment, db: Session, user: User = None, include_tasks: bool = False):
    """Format assignment for API response"""
    from app.database.models import AssignmentTask, Submission, Course

    result = {
        "id": assignment.id,
        "title": assignment.title,
        "description": assignment.description,
        "instructions": assignment.instructions,
        "due_date": assignment.due_date.isoformat() if assignment.due_date else None,
        "max_points": assignment.max_points,
        "is_published": assignment.is_published,
        "allow_late_submission": assignment.allow_late_submission,
        "late_penalty_percent": assignment.late_penalty_percent,
        "created_date": assignment.created_date.isoformat()
    }

    # Add course info
    course = db.query(Course).filter(Course.id == assignment.course_id).first()
    if course:
        result["course"] = {
            "id": course.id,
            "name": course.course_name
        }

    if include_tasks:
        tasks = db.query(AssignmentTask).filter(
            AssignmentTask.assignment_id == assignment.id
        ).order_by(AssignmentTask.task_order).all()

        result["tasks"] = [{
            "id": task.id,
            "order": task.task_order,
            "title": task.title,
            "description": task.description,
            "points": task.points,
            "is_required": task.is_required
        } for task in tasks]

    # Add submission status for students
    if user and user.role == UserRole.STUDENT:
        from app.database.models import Grade
        submission = db.query(Submission).filter(
            Submission.assignment_id == assignment.id,
            Submission.student_id == user.id
        ).first()

        if submission:
            grade = db.query(Grade).filter(Grade.submission_id == submission.id).first()
            result["my_submission"] = {
                "id": submission.id,
                "submitted_date": submission.submitted_date.isoformat(),
                "is_late": submission.is_late,
                "status": submission.status,
                "grade": {
                    "points_earned": float(grade.points_earned),
                    "percentage": float(grade.percentage)
                } if grade else None
            }
        else:
            result["my_submission"] = None

    return result
