from sqlalchemy.orm import Session
from app.database import SessionLocal
from app.database.models import User, Course, Enrollment, Environment, UserRole, EnvironmentStatus
from datetime import datetime, timedelta

def create_test_users(db: Session):
    existing_user = db.query(User).filter(User.username == "testuser").first()
    if existing_user:
        db.delete(existing_user)
        db.commit()
        
    test_user = User(
        username="testuser",
        password="testuser",
        first_name="Test",
        last_name="User",
        email="testuser@example.com",
        role=UserRole.STUDENT,
        is_active=True
    )
    db.add(test_user)
    db.flush()
    
    existing_instructor = db.query(User).filter(User.username == "testinstructor").first()
    if existing_instructor:
        db.delete(existing_instructor)
        db.commit()
        
    test_instructor = User(
        username="testinstructor",
        password="testinstructor",
        first_name="Test",
        last_name="Instructor",
        email="instructor@example.com",
        role=UserRole.INSTRUCTOR,
        is_active=True
    )
    db.add(test_instructor)
    db.flush()
    
    # Create one course for the instructor
    course = Course(
        course_name="CS453",
        instructor_id=test_instructor.id,
        semester="Spring",
        year=2025,
        is_active=True
    )
    db.add(course)
    db.flush()
    
    # Enroll the student in the course
    enrollment = Enrollment(
        student_id=test_user.id,
        course_id=course.id,
        enrollment_date=datetime.now(),
        is_active=True
    )
    db.add(enrollment)
    db.flush()
    
    # Create an environment for the student
    env = Environment(
        student_id=test_user.id,
        course_id=course.id,
        instance_name="testNoVNC",
        status=EnvironmentStatus.STOPPED,
        vm_type="lxc",
        vmid=666,
        node="pve5",
        ip_address="10.10.0.150",
        created_date=datetime.now() - timedelta(days=10),
        last_accessed=datetime.now() - timedelta(days=2)
    )
    db.add(env)
    
    db.commit()
    
    return {
        "student": test_user,
        "instructor": test_instructor, 
        "course": course
    }

if __name__ == "__main__":
    db = SessionLocal()
    try:
        result = create_test_users(db)
        print("Test users created successfully!")
    except Exception as e:
        print(f"Error creating test users: {e}")
    finally:
        db.close()