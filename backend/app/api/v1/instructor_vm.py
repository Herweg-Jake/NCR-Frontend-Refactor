from fastapi import APIRouter, Depends, HTTPException, Request, Query
from sqlalchemy.orm import Session
from sqlalchemy import func
from typing import List, Optional
from app.database import get_db
from app.database.models import User, Environment, EnvironmentStatus, Course, Enrollment, UserRole
from app.config import settings
from app.core.csrf import verify_csrf_token
from app.core.redis_client import RedisCache
import jwt
from datetime import datetime, timedelta
from proxmoxer import ProxmoxAPI

router = APIRouter()

# Reuse ProxmoxConnection from vm_operations
class ProxmoxConnection:
    def __init__(self):
        self._connection = None
    
    @property
    def api(self):
        if not self._connection:
            self._connection = ProxmoxAPI(
                settings.PVE_HOST,
                user=settings.PVE_USER,
                password=settings.PVE_PASSWORD.get_secret_value(),
                verify_ssl=False
            )
        return self._connection

proxmox_conn = ProxmoxConnection()

async def authenticate_instructor(request: Request, db: Session) -> User:
    # Get token from cookie instead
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
            raise HTTPException(status_code=404, detail=f"User '{username}' not found in database")
        
        return user
    except Exception as e:
        raise HTTPException(status_code=401, detail=f"Authentication error: {str(e)}")

# Get courses for instructor
@router.get("/instructor/courses")
async def get_instructor_courses(
    request: Request, 
    db: Session = Depends(get_db)
):
    instructor = await authenticate_instructor(request, db)
    
    # Get all courses taught by instructor
    courses = db.query(Course).filter(
        Course.instructor_id == instructor.id,
        Course.is_active == True
    ).all()
    
    result = []
    for course in courses:
        # Count enrolled students
        student_count = db.query(func.count(Enrollment.id)).filter(
            Enrollment.course_id == course.id,
            Enrollment.is_active == True
        ).scalar()
        
        # Count running VMs
        running_vm_count = db.query(func.count(Environment.id)).filter(
            Environment.course_id == course.id,
            Environment.status == EnvironmentStatus.STARTED
        ).scalar()
        
        result.append({
            "id": course.id,
            "name": course.course_name,
            "semester": course.semester,
            "year": course.year,
            "student_count": student_count,
            "running_vm_count": running_vm_count
        })
    
    return {"courses": result}

# Get students for a specific course
@router.get("/instructor/course/{course_id}/students")
async def get_course_students(
    course_id: int,
    request: Request,
    db: Session = Depends(get_db)
):
    instructor = await authenticate_instructor(request, db)
    
    # Verify course belongs to instructor
    course = db.query(Course).filter(
        Course.id == course_id,
        Course.instructor_id == instructor.id
    ).first()
    
    if not course:
        raise HTTPException(
            status_code=404,
            detail=f"Course with ID {course_id} not found or you don't have permission to access it"
        )
    
    # Get enrolled students with their environments
    students = db.query(User).join(
        Enrollment, User.id == Enrollment.student_id
    ).filter(
        Enrollment.course_id == course_id,
        Enrollment.is_active == True
    ).all()
    
    result = []
    for student in students:
        # Get environments for this student in this course
        environments = db.query(Environment).filter(
            Environment.student_id == student.id,
            Environment.course_id == course_id
        ).all()
        
        student_environments = []
        for env in environments:
            # Calculate usage metrics
            usage_data = calculate_vm_usage_metrics(env)
            
            student_environments.append({
                "id": env.id,
                "name": env.instance_name,
                "status": env.status,
                "vm_type": env.vm_type,
                "ip_address": env.ip_address,
                "vmid": env.vmid,
                "created_date": env.created_date.isoformat(),
                "last_accessed": env.last_accessed.isoformat() if env.last_accessed else None,
                "uptime_metrics": usage_data
            })
        
        result.append({
            "id": student.id,
            "username": student.username,
            "name": f"{student.first_name} {student.last_name}",
            "email": student.email,
            "environments": student_environments
        })
    
    return {
        "course": {
            "id": course.id,
            "name": course.course_name,
            "semester": course.semester,
            "year": course.year
        },
        "students": result
    }

# Control student VM (start/stop/restart)
@router.post("/instructor/environment/{env_id}/control", dependencies=[Depends(verify_csrf_token)])
async def control_student_vm(
    env_id: int,
    request: Request,
    data: dict,
    db: Session = Depends(get_db)
):
    instructor = await authenticate_instructor(request, db)
    
    # Get environment with course verification
    environment = db.query(Environment).join(
        Course, Environment.course_id == Course.id
    ).filter(
        Environment.id == env_id,
        Course.instructor_id == instructor.id
    ).first()
    
    if not environment:
        raise HTTPException(
            status_code=404,
            detail=f"Environment not found or you don't have permission"
        )
    
    action = data.get("action")
    if action not in ["start", "stop", "restart"]:
        raise HTTPException(status_code=400, detail="Invalid action")
    
    try:
        if environment.node:
            node = proxmox_conn.api.nodes(environment.node)
            
            if action == "start":
                if environment.vm_type == "lxc":
                    node.lxc(environment.vmid).status.start.post()
                else:
                    node.qemu(environment.vmid).status.start.post()
                environment.status = EnvironmentStatus.STARTED
                
            elif action == "stop":
                if environment.vm_type == "lxc":
                    node.lxc(environment.vmid).status.shutdown.post()
                else:
                    node.qemu(environment.vmid).status.shutdown.post()
                environment.status = EnvironmentStatus.STOPPED
                
            elif action == "restart":
                if environment.vm_type == "lxc":
                    node.lxc(environment.vmid).status.reboot.post()
                else:
                    node.qemu(environment.vmid).status.reboot.post()
                environment.status = EnvironmentStatus.STARTED
        
        environment.last_accessed = func.now()
        db.commit()
        
        # Clear cache and notify via Redis
        cache_key = f"vm:status:{env_id}"
        RedisCache.delete(cache_key)
        
        # Notify student via WebSocket
        RedisCache.publish(f"vm:updates:{environment.student_id}", {
            'environment_id': env_id,
            'status': environment.status,
            'action': action,
            'instructor_action': True,
            'instructor_id': instructor.id
        })
        
        return {
            "status": environment.status,
            "message": f"VM {action} successful"
        }
        
    except Exception as e:
        db.rollback()
        return {
            "status": EnvironmentStatus.ERROR,
            "message": f"Failed to {action} VM: {str(e)}"
        }

# Get detailed information about a specific student VM
@router.get("/instructor/environment/{env_id}")
async def get_student_environment_details(
    env_id: int,
    request: Request,
    db: Session = Depends(get_db)
):
    instructor = await authenticate_instructor(request, db)
    
    # Get environment with course verification
    environment = db.query(Environment).join(
        Course, Environment.course_id == Course.id
    ).filter(
        Environment.id == env_id,
        Course.instructor_id == instructor.id
    ).first()
    
    if not environment:
        raise HTTPException(
            status_code=404,
            detail=f"Environment with ID {env_id} not found or you don't have permission to access it"
        )
    
    # Get student information
    student = db.query(User).filter(
        User.id == environment.student_id
    ).first()
    
    # Get course information
    course = db.query(Course).filter(
        Course.id == environment.course_id
    ).first()
    
    # Calculate usage metrics
    usage_data = calculate_vm_usage_metrics(environment)
    
    return {
        "environment": {
            "id": environment.id,
            "name": environment.instance_name,
            "status": environment.status,
            "vm_type": environment.vm_type,
            "ip_address": environment.ip_address,
            "vmid": environment.vmid,
            "created_date": environment.created_date.isoformat(),
            "last_accessed": environment.last_accessed.isoformat() if environment.last_accessed else None,
            "uptime_metrics": usage_data
        },
        "student": {
            "id": student.id,
            "username": student.username,
            "name": f"{student.first_name} {student.last_name}",
            "email": student.email
        },
        "course": {
            "id": course.id,
            "name": course.course_name,
            "semester": course.semester,
            "year": course.year
        }
    }

# Helper function to calculate VM usage metrics
def calculate_vm_usage_metrics(environment):
    # This is a placeholder. In a real implementation, you would:
    # 1. Query logs or monitoring data for actual uptime
    # 2. Calculate metrics based on VM history
    
    # For now, let's create some mock metrics
    now = datetime.now()
    days_since_creation = (now - environment.created_date).days or 1
    
    # Mock uptime calculation
    mock_uptime_hours = 0
    if environment.status == EnvironmentStatus.STARTED:
        # If running, add time since last access
        last_accessed = environment.last_accessed or environment.created_date
        mock_uptime_hours = (now - last_accessed).total_seconds() / 3600
    
    # Add some random previous uptime
    mock_uptime_hours += days_since_creation * 2  # Average 2 hours per day
    
    return {
        "uptime_hours": round(mock_uptime_hours, 1),
        "days_active": days_since_creation,
        "avg_usage_hours_per_day": round(mock_uptime_hours / days_since_creation, 1),
        "last_7_days_usage_hours": round(min(mock_uptime_hours, 24 * 7), 1)  # Cap at 7 days
    }

# Get aggregated statistics for a course
@router.get("/instructor/course/{course_id}/stats")
async def get_course_statistics(
    course_id: int,
    request: Request,
    db: Session = Depends(get_db)
):
    instructor = await authenticate_instructor(request, db)
    
    # Verify course belongs to instructor
    course = db.query(Course).filter(
        Course.id == course_id,
        Course.instructor_id == instructor.id
    ).first()
    
    if not course:
        raise HTTPException(
            status_code=404,
            detail=f"Course with ID {course_id} not found or you don't have permission to access it"
        )
    
    # Get count of environments by status
    status_counts = {}
    for status in EnvironmentStatus:
        count = db.query(func.count(Environment.id)).filter(
            Environment.course_id == course_id,
            Environment.status == status
        ).scalar()
        status_counts[status.value] = count
    
    # Get student count
    student_count = db.query(func.count(Enrollment.id)).filter(
        Enrollment.course_id == course_id,
        Enrollment.is_active == True
    ).scalar()
    
    # Get most recently accessed VMs
    recent_activity = db.query(Environment).join(
        User, Environment.student_id == User.id
    ).filter(
        Environment.course_id == course_id,
        Environment.last_accessed.isnot(None)
    ).order_by(
        Environment.last_accessed.desc()
    ).limit(5).all()
    
    recent_activity_data = []
    for env in recent_activity:
        student = db.query(User).filter(User.id == env.student_id).first()
        recent_activity_data.append({
            "environment_id": env.id,
            "environment_name": env.instance_name,
            "student_name": f"{student.first_name} {student.last_name}",
            "student_id": student.id,
            "last_accessed": env.last_accessed.isoformat(),
            "status": env.status
        })
    
    return {
        "course": {
            "id": course.id,
            "name": course.course_name,
            "semester": course.semester,
            "year": course.year
        },
        "stats": {
            "student_count": student_count,
            "environment_count": sum(status_counts.values()),
            "environment_status": status_counts,
            "recent_activity": recent_activity_data
        }
    }

# Batch control VMs (start/stop all in course)
@router.post("/instructor/course/{course_id}/batch-control", dependencies=[Depends(verify_csrf_token)])
async def batch_control_vms(
    course_id: int,
    request: Request,
    data: dict,
    db: Session = Depends(get_db)
):
    instructor = await authenticate_instructor(request, db)
    
    # Verify course belongs to instructor
    course = db.query(Course).filter(
        Course.id == course_id,
        Course.instructor_id == instructor.id
    ).first()
    
    if not course:
        raise HTTPException(
            status_code=404,
            detail=f"Course not found or you don't have permission"
        )
    
    action = data.get("action")
    if action not in ["start_all", "stop_all"]:
        raise HTTPException(status_code=400, detail="Invalid action")
    
    # Get all environments in the course
    environments = db.query(Environment).filter(
        Environment.course_id == course_id
    ).all()
    
    success_count = 0
    error_count = 0
    
    for env in environments:
        try:
            if env.node:
                node = proxmox_conn.api.nodes(env.node)
                
                if action == "start_all" and env.status == EnvironmentStatus.STOPPED:
                    if env.vm_type == "lxc":
                        node.lxc(env.vmid).status.start.post()
                    else:
                        node.qemu(env.vmid).status.start.post()
                    env.status = EnvironmentStatus.STARTED
                    success_count += 1
                    
                elif action == "stop_all" and env.status == EnvironmentStatus.STARTED:
                    if env.vm_type == "lxc":
                        node.lxc(env.vmid).status.shutdown.post()
                    else:
                        node.qemu(env.vmid).status.shutdown.post()
                    env.status = EnvironmentStatus.STOPPED
                    success_count += 1
                
                # Notify student
                RedisCache.publish(f"vm:updates:{env.student_id}", {
                    'environment_id': env.id,
                    'status': env.status,
                    'action': action,
                    'instructor_action': True
                })
                
        except Exception as e:
            error_count += 1
            continue
    
    db.commit()
    
    return {
        "message": f"Batch operation completed",
        "success_count": success_count,
        "error_count": error_count,
        "total_vms": len(environments)
    }