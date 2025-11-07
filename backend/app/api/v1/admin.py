from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.database import get_db
from app.database.models import User, Environment, EnvironmentStatus, Course, Enrollment, UserRole
from app.core.csrf import verify_csrf_token

router = APIRouter()

# bypass authentication for now
BYPASS_ADMIN_AUTH = True

async def authenticate_admin(request: Request, db: Session) -> User:
    # testing
    if BYPASS_ADMIN_AUTH:
        user = db.query(User).filter(User.role == UserRole.ADMIN).first()
        
        return user
    
    auth_header = request.headers.get("Authorization")
    
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Invalid or missing authorization header")
    
    token = auth_header.replace("Bearer ", "").strip()
    
    try:
        username = token.split(".")[1]
        
        user = db.query(User).filter(User.username == username).first()
        if not user:
            raise HTTPException(status_code=404, detail=f"User '{username}' not found in database")
        
        # check if user is an admin
        if user.role != UserRole.ADMIN:
            raise HTTPException(status_code=403, detail="Access denied. Admin role required.")
        
        return user
    except Exception as e:
        raise HTTPException(status_code=401, detail=f"Authentication error: {str(e)}")

# get all courses
@router.get("/admin/courses")
async def get_all_courses(
    request: Request, 
    db: Session = Depends(get_db)
):
    # Authenticate admin (or bypass for testing)
    admin = await authenticate_admin(request, db)
    
    # Get all active courses
    courses = db.query(Course).filter(
        Course.is_active == True
    ).all()
    
    result = []
    for course in courses:
        # num of enrolled students
        student_count = db.query(func.count(Enrollment.id)).filter(
            Enrollment.course_id == course.id,
            Enrollment.is_active == True
        ).scalar()
        
        # get instructor info if one is assigned
        instructor_users = []
        if course.instructor_id:
            instructor = db.query(User).filter(User.id == course.instructor_id).first()
            if instructor:
                instructor_users.append({
                    "id": instructor.id,
                    "username": instructor.username,
                    "name": f"{instructor.first_name} {instructor.last_name}",
                    "email": instructor.email
                })
        
        result.append({
            "id": course.id,
            "name": course.course_name,
            "semester": course.semester,
            "year": course.year,
            "student_count": student_count,
            "instructors": instructor_users
        })
    
    return {"courses": result}

# create new course
@router.post("/admin/courses", dependencies=[Depends(verify_csrf_token)])
async def create_course(
    request: Request,
    data: dict,
    db: Session = Depends(get_db)
):
    admin = await authenticate_admin(request, db)
    
    # extract course data
    course_name = data.get("course_name")
    semester = data.get("semester")
    year = data.get("year")
    
    if not course_name or not semester or not year:
        raise HTTPException(
            status_code=400,
            detail="Missing required fields: course_name, semester, year"
        )
    
    # create course
    new_course = Course(
        course_name=course_name,
        semester=semester,
        year=year,
        instructor_id=None,  # no instructor set yet
        is_active=True
    )
    
    db.add(new_course)
    db.commit()
    db.refresh(new_course)
    
    return {
        "id": new_course.id,
        "name": new_course.course_name,
        "semester": new_course.semester,
        "year": new_course.year,
        "message": f"Course '{course_name}' created successfully"
    }

# delete course
@router.delete("/admin/courses/{course_id}", dependencies=[Depends(verify_csrf_token)])
async def delete_course(
    course_id: int,
    request: Request,
    db: Session = Depends(get_db)
):
    admin = await authenticate_admin(request, db)
    
    course = db.query(Course).filter(Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")
    
    # Soft delete by setting is_active to False
    course.is_active = False
    db.commit()
    
    return {"message": f"Course '{course.course_name}' deleted successfully"}

# Add students to course
@router.post("/admin/courses/{course_id}/students", dependencies=[Depends(verify_csrf_token)])
async def add_students_to_course(
    course_id: int,
    request: Request,
    data: dict,
    db: Session = Depends(get_db)
):
    admin = await authenticate_admin(request, db)
    
    course = db.query(Course).filter(Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")
    
    usernames = data.get("usernames", [])
    if not usernames:
        raise HTTPException(status_code=400, detail="No usernames provided")
    
    added_students = []
    errors = []
    
    for username in usernames:
        # Find user
        user = db.query(User).filter(User.username == username).first()
        if not user:
            errors.append(f"User '{username}' not found")
            continue
        
        # Check if already enrolled
        existing_enrollment = db.query(Enrollment).filter(
            Enrollment.student_id == user.id,
            Enrollment.course_id == course_id
        ).first()
        
        if existing_enrollment:
            errors.append(f"User '{username}' already enrolled")
            continue
        
        # Create enrollment
        enrollment = Enrollment(
            student_id=user.id,
            course_id=course_id,
            is_active=True
        )
        db.add(enrollment)
        added_students.append(username)
    
    db.commit()
    
    return {
        "message": f"Added {len(added_students)} students to course",
        "added": added_students,
        "errors": errors
    }

# Configure environments for course
@router.post("/admin/courses/{course_id}/environments", dependencies=[Depends(verify_csrf_token)])
async def configure_course_environments(
    course_id: int,
    request: Request,
    data: dict,
    db: Session = Depends(get_db)
):
    admin = await authenticate_admin(request, db)
    
    course = db.query(Course).filter(Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")
    
    node = data.get("node")
    environments = data.get("environments", [])
    
    if not node or not environments:
        raise HTTPException(status_code=400, detail="Node and environments are required")
    
    # Get all enrolled students
    enrollments = db.query(Enrollment).filter(
        Enrollment.course_id == course_id,
        Enrollment.is_active == True
    ).all()
    
    if not enrollments:
        raise HTTPException(status_code=400, detail="No students enrolled in this course")
    
    created_count = 0
    
    # For each environment configuration
    for env_config in environments:
        env_name = env_config.get("name")
        amount = env_config.get("amount", 1)
        template = env_config.get("template")
        vm_type = env_config.get("type", "qemu")
        
        if not env_name or not template:
            continue
        
        # Create environment for each student
        for enrollment in enrollments:
            for i in range(amount):
                # Generate unique name if multiple
                instance_name = f"{env_name}-{i+1}" if amount > 1 else env_name
                
                # Check if environment already exists
                existing = db.query(Environment).filter(
                    Environment.student_id == enrollment.student_id,
                    Environment.course_id == course_id,
                    Environment.instance_name == instance_name
                ).first()
                
                if existing:
                    continue
                
                # Create new environment
                # In prod this will trigger VM creation in Proxmox
                new_env = Environment(
                    student_id=enrollment.student_id,
                    course_id=course_id,
                    instance_name=instance_name,
                    status=EnvironmentStatus.STOPPED,
                    vm_type=vm_type,
                    vmid=9000 + created_count,  # This should come from Proxmox
                    node=node
                )
                db.add(new_env)
                created_count += 1
    
    db.commit()
    
    return {
        "message": f"Created {created_count} environments",
        "course_id": course_id,
        "student_count": len(enrollments)
    }