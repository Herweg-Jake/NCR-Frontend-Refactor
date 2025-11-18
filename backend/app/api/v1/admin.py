from fastapi import APIRouter, Depends, HTTPException, Request, BackgroundTasks
from sqlalchemy.orm import Session
from sqlalchemy import func
from typing import List, Optional, Dict, Any
from app.database import get_db
from app.database.models import User, Environment, EnvironmentStatus, Course, Enrollment, UserRole
from app.core.csrf import verify_csrf_token
from app.config import settings
from proxmoxer import ProxmoxAPI
import logging
import yaml
import time
import asyncio
import re

router = APIRouter()
logger = logging.getLogger(__name__)

# Proxmox connection
class ProxmoxConnection:
    def __init__(self):
        self._connection = None
        self._connection_error = None

    @property
    def api(self):
        if not self._connection:
            try:
                # Validate configuration first
                if not settings.PVE_HOST or not settings.PVE_USER or not settings.PVE_PASSWORD:
                    error_msg = "Proxmox configuration is incomplete. Please set PVE_HOST, PVE_USER, and PVE_PASSWORD environment variables."
                    logger.error(error_msg)
                    self._connection_error = error_msg
                    raise HTTPException(status_code=503, detail=error_msg)

                logger.info(f"Connecting to Proxmox at {settings.PVE_HOST} as {settings.PVE_USER}")
                self._connection = ProxmoxAPI(
                    settings.PVE_HOST,
                    user=settings.PVE_USER,
                    password=settings.PVE_PASSWORD.get_secret_value(),
                    verify_ssl=False
                )
                logger.info("Proxmox connection established successfully")
                self._connection_error = None
            except HTTPException:
                raise
            except Exception as e:
                error_msg = f"Failed to connect to Proxmox: {str(e)}"
                logger.error(error_msg)
                self._connection_error = error_msg
                raise HTTPException(status_code=503, detail=error_msg)
        return self._connection

    def reconnect(self):
        """Force reconnection"""
        logger.info("Forcing Proxmox reconnection...")
        self._connection = None
        self._connection_error = None
        return self.api

    def is_configured(self) -> bool:
        """Check if Proxmox is properly configured"""
        return bool(settings.PVE_HOST and settings.PVE_USER and settings.PVE_PASSWORD)

    def get_connection_error(self) -> Optional[str]:
        """Get the last connection error if any"""
        return self._connection_error

proxmox_conn = ProxmoxConnection()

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
@router.get("/courses")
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
@router.post("/courses", dependencies=[Depends(verify_csrf_token)])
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
@router.delete("/courses/{course_id}", dependencies=[Depends(verify_csrf_token)])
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
@router.post("/courses/{course_id}/students", dependencies=[Depends(verify_csrf_token)])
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
@router.post("/courses/{course_id}/environments", dependencies=[Depends(verify_csrf_token)])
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

# Get all Proxmox nodes
@router.get("/nodes")
async def get_proxmox_nodes(
    request: Request,
    db: Session = Depends(get_db)
):
    admin = await authenticate_admin(request, db)

    # Check if Proxmox is configured
    if not proxmox_conn.is_configured():
        logger.warning("Proxmox is not configured - cannot fetch nodes")
        raise HTTPException(
            status_code=503,
            detail="Proxmox is not configured. Please set PVE_HOST, PVE_USER, and PVE_PASSWORD in your environment variables."
        )

    try:
        logger.info("Fetching Proxmox nodes...")
        nodes = proxmox_conn.api.nodes.get()
        result = []

        logger.info(f"Found {len(nodes)} Proxmox node(s)")
        for node in nodes:
            node_name = node['node']
            status = node.get('status', 'unknown')

            # Get node statistics if available
            try:
                node_status = proxmox_conn.api.nodes(node_name).status.get()
                result.append({
                    "name": node_name,
                    "status": status,
                    "online": status == 'online',
                    "cpu_usage": node.get('cpu', 0),
                    "memory_used": node.get('mem', 0),
                    "memory_total": node.get('maxmem', 0),
                    "uptime": node.get('uptime', 0)
                })
            except Exception as node_err:
                logger.warning(f"Could not get detailed stats for node {node_name}: {node_err}")
                result.append({
                    "name": node_name,
                    "status": status,
                    "online": status == 'online'
                })

        return {"nodes": result}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error fetching Proxmox nodes: {str(e)}", exc_info=True)

        # Provide helpful error messages
        error_msg = str(e)
        if "connection" in error_msg.lower() or "timeout" in error_msg.lower():
            detail = f"Cannot connect to Proxmox server at {settings.PVE_HOST}. Please check network connectivity and ensure Proxmox is running."
        elif "authentication" in error_msg.lower() or "auth" in error_msg.lower():
            detail = f"Proxmox authentication failed. Please check PVE_USER and PVE_PASSWORD credentials."
        else:
            detail = f"Failed to fetch Proxmox nodes: {error_msg}"

        raise HTTPException(status_code=500, detail=detail)

# Get templates from a specific node
@router.get("/nodes/{node}/templates")
async def get_node_templates(
    node: str,
    request: Request,
    db: Session = Depends(get_db)
):
    admin = await authenticate_admin(request, db)

    # Check if Proxmox is configured
    if not proxmox_conn.is_configured():
        logger.warning("Proxmox is not configured - cannot fetch templates")
        raise HTTPException(
            status_code=503,
            detail="Proxmox is not configured. Please set PVE_HOST, PVE_USER, and PVE_PASSWORD in your environment variables."
        )

    try:
        logger.info(f"Fetching templates from node: {node}")
        templates = []

        # Get QEMU templates
        try:
            qemu_vms = proxmox_conn.api.nodes(node).qemu.get()
            qemu_template_count = 0
            for vm in qemu_vms:
                if vm.get('template', 0) == 1:
                    templates.append({
                        "vmid": vm['vmid'],
                        "name": vm['name'],
                        "type": "qemu",
                        "description": vm.get('description', ''),
                    })
                    qemu_template_count += 1
            logger.info(f"Found {qemu_template_count} QEMU template(s) on node {node}")
        except Exception as e:
            logger.warning(f"Error fetching QEMU templates from node {node}: {e}")

        # Get LXC templates
        try:
            lxc_containers = proxmox_conn.api.nodes(node).lxc.get()
            lxc_template_count = 0
            for container in lxc_containers:
                if container.get('template', 0) == 1:
                    templates.append({
                        "vmid": container['vmid'],
                        "name": container['name'],
                        "type": "lxc",
                        "description": container.get('description', ''),
                    })
                    lxc_template_count += 1
            logger.info(f"Found {lxc_template_count} LXC template(s) on node {node}")
        except Exception as e:
            logger.warning(f"Error fetching LXC templates from node {node}: {e}")

        logger.info(f"Total templates found on node {node}: {len(templates)}")
        return {"templates": templates}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error fetching templates from node {node}: {str(e)}", exc_info=True)

        # Provide helpful error messages
        error_msg = str(e)
        if "connection" in error_msg.lower() or "timeout" in error_msg.lower():
            detail = f"Cannot connect to Proxmox node '{node}'. Please check network connectivity."
        elif "not found" in error_msg.lower() or "404" in error_msg:
            detail = f"Node '{node}' not found in Proxmox cluster."
        else:
            detail = f"Failed to fetch templates from node {node}: {error_msg}"

        raise HTTPException(status_code=500, detail=detail)

# Get all users
@router.get("/users")
async def get_all_users(
    request: Request,
    db: Session = Depends(get_db),
    role: Optional[str] = None
):
    admin = await authenticate_admin(request, db)

    query = db.query(User)

    # Filter by role if specified
    if role:
        try:
            user_role = UserRole[role.upper()]
            query = query.filter(User.role == user_role)
        except KeyError:
            raise HTTPException(status_code=400, detail=f"Invalid role: {role}")

    users = query.all()

    result = []
    for user in users:
        # Count courses for instructors
        course_count = 0
        if user.role == UserRole.INSTRUCTOR:
            course_count = db.query(func.count(Course.id)).filter(
                Course.instructor_id == user.id,
                Course.is_active == True
            ).scalar()

        # Count enrollments for students
        enrollment_count = 0
        if user.role == UserRole.STUDENT:
            enrollment_count = db.query(func.count(Enrollment.id)).filter(
                Enrollment.student_id == user.id,
                Enrollment.is_active == True
            ).scalar()

        result.append({
            "id": user.id,
            "username": user.username,
            "email": user.email,
            "first_name": user.first_name,
            "last_name": user.last_name,
            "role": user.role.value,
            "is_active": user.is_active,
            "course_count": course_count if user.role == UserRole.INSTRUCTOR else None,
            "enrollment_count": enrollment_count if user.role == UserRole.STUDENT else None
        })

    return {"users": result}

# Create a new user
@router.post("/users", dependencies=[Depends(verify_csrf_token)])
async def create_user(
    request: Request,
    data: dict,
    db: Session = Depends(get_db)
):
    admin = await authenticate_admin(request, db)

    username = data.get("username")
    email = data.get("email")
    first_name = data.get("first_name")
    last_name = data.get("last_name")
    role = data.get("role", "student")
    password = data.get("password", "changeme123")  # Default password

    if not username or not email or not first_name or not last_name:
        raise HTTPException(
            status_code=400,
            detail="Missing required fields: username, email, first_name, last_name"
        )

    # Check if username already exists
    existing_user = db.query(User).filter(User.username == username).first()
    if existing_user:
        raise HTTPException(status_code=400, detail=f"Username '{username}' already exists")

    # Check if email already exists
    existing_email = db.query(User).filter(User.email == email).first()
    if existing_email:
        raise HTTPException(status_code=400, detail=f"Email '{email}' already exists")

    # Convert role string to UserRole enum
    try:
        user_role = UserRole[role.upper()]
    except KeyError:
        raise HTTPException(status_code=400, detail=f"Invalid role: {role}")

    # Create new user
    new_user = User(
        username=username,
        email=email,
        first_name=first_name,
        last_name=last_name,
        role=user_role,
        is_active=True
    )

    # Note: In production, you would hash the password
    # For now, we're using Keycloak for authentication

    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    return {
        "id": new_user.id,
        "username": new_user.username,
        "email": new_user.email,
        "role": new_user.role.value,
        "message": f"User '{username}' created successfully"
    }

# Update user
@router.put("/users/{user_id}", dependencies=[Depends(verify_csrf_token)])
async def update_user(
    user_id: int,
    request: Request,
    data: dict,
    db: Session = Depends(get_db)
):
    admin = await authenticate_admin(request, db)

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    # Update fields if provided
    if "email" in data:
        # Check if email is taken by another user
        existing = db.query(User).filter(
            User.email == data["email"],
            User.id != user_id
        ).first()
        if existing:
            raise HTTPException(status_code=400, detail="Email already in use")
        user.email = data["email"]

    if "first_name" in data:
        user.first_name = data["first_name"]

    if "last_name" in data:
        user.last_name = data["last_name"]

    if "role" in data:
        try:
            user.role = UserRole[data["role"].upper()]
        except KeyError:
            raise HTTPException(status_code=400, detail=f"Invalid role: {data['role']}")

    if "is_active" in data:
        user.is_active = data["is_active"]

    db.commit()
    db.refresh(user)

    return {
        "id": user.id,
        "username": user.username,
        "email": user.email,
        "role": user.role.value,
        "is_active": user.is_active,
        "message": f"User '{user.username}' updated successfully"
    }

# Delete user
@router.delete("/users/{user_id}", dependencies=[Depends(verify_csrf_token)])
async def delete_user(
    user_id: int,
    request: Request,
    db: Session = Depends(get_db)
):
    admin = await authenticate_admin(request, db)

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    # Soft delete by setting is_active to False
    user.is_active = False
    db.commit()

    return {"message": f"User '{user.username}' deleted successfully"}

# Assign instructor to course
@router.post("/courses/{course_id}/instructor", dependencies=[Depends(verify_csrf_token)])
async def assign_instructor_to_course(
    course_id: int,
    request: Request,
    data: dict,
    db: Session = Depends(get_db)
):
    admin = await authenticate_admin(request, db)

    course = db.query(Course).filter(Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")

    instructor_id = data.get("instructor_id")
    if not instructor_id:
        raise HTTPException(status_code=400, detail="instructor_id is required")

    # Verify instructor exists and has instructor role
    instructor = db.query(User).filter(
        User.id == instructor_id,
        User.role == UserRole.INSTRUCTOR
    ).first()

    if not instructor:
        raise HTTPException(
            status_code=404,
            detail="Instructor not found or user is not an instructor"
        )

    course.instructor_id = instructor_id
    db.commit()

    return {
        "message": f"Instructor '{instructor.username}' assigned to course '{course.course_name}'",
        "course_id": course.id,
        "instructor_id": instructor.id
    }

# Get system statistics
@router.get("/stats")
async def get_system_stats(
    request: Request,
    db: Session = Depends(get_db)
):
    admin = await authenticate_admin(request, db)

    # Count users by role
    total_students = db.query(func.count(User.id)).filter(
        User.role == UserRole.STUDENT,
        User.is_active == True
    ).scalar()

    total_instructors = db.query(func.count(User.id)).filter(
        User.role == UserRole.INSTRUCTOR,
        User.is_active == True
    ).scalar()

    total_admins = db.query(func.count(User.id)).filter(
        User.role == UserRole.ADMIN,
        User.is_active == True
    ).scalar()

    # Count courses
    total_courses = db.query(func.count(Course.id)).filter(
        Course.is_active == True
    ).scalar()

    # Count environments by status
    total_environments = db.query(func.count(Environment.id)).scalar()
    running_environments = db.query(func.count(Environment.id)).filter(
        Environment.status == EnvironmentStatus.STARTED
    ).scalar()
    stopped_environments = db.query(func.count(Environment.id)).filter(
        Environment.status == EnvironmentStatus.STOPPED
    ).scalar()

    # Get Proxmox cluster stats
    proxmox_stats = {}
    try:
        nodes = proxmox_conn.api.nodes.get()
        online_nodes = sum(1 for node in nodes if node.get('status') == 'online')
        total_nodes = len(nodes)

        proxmox_stats = {
            "total_nodes": total_nodes,
            "online_nodes": online_nodes,
            "offline_nodes": total_nodes - online_nodes
        }
    except Exception as e:
        logger.warning(f"Could not fetch Proxmox stats: {e}")
        proxmox_stats = {
            "total_nodes": 0,
            "online_nodes": 0,
            "offline_nodes": 0,
            "error": str(e)
        }

    return {
        "users": {
            "total_students": total_students,
            "total_instructors": total_instructors,
            "total_admins": total_admins,
            "total_users": total_students + total_instructors + total_admins
        },
        "courses": {
            "total_courses": total_courses
        },
        "environments": {
            "total": total_environments,
            "running": running_environments,
            "stopped": stopped_environments
        },
        "proxmox": proxmox_stats
    }

# Helper function to get next available VMID
def get_next_vmid(proxmox, node: str, start_vmid: int = 100, max_vmid: int = 999999) -> int:
    """Get the next available VMID on a Proxmox node"""
    try:
        # Get all VMs and containers
        vms = proxmox.nodes(node).qemu.get()
        lxcs = proxmox.nodes(node).lxc.get()

        # Get all VMIDs
        used_vmids = set()
        for vm in vms:
            used_vmids.add(vm['vmid'])
        for lxc in lxcs:
            used_vmids.add(lxc['vmid'])

        logger.info(f"Found {len(used_vmids)} existing VMs/containers on node {node}")
        logger.debug(f"Used VMIDs: {sorted(used_vmids)[:20]}...")  # Show first 20

        # Find next available VMID starting from start_vmid
        next_vmid = start_vmid
        while next_vmid in used_vmids:
            next_vmid += 1
            if next_vmid > max_vmid:
                raise ValueError(f"No available VMID found between {start_vmid} and {max_vmid}")

        logger.info(f"Selected next available VMID: {next_vmid}")
        return next_vmid
    except Exception as e:
        logger.error(f"Error getting next VMID: {e}")
        raise

# Helper function to sanitize hostname for DNS compliance
def sanitize_hostname(hostname: str) -> str:
    """
    Sanitize hostname to comply with DNS naming rules:
    - Only lowercase letters, numbers, and hyphens
    - Cannot start or end with hyphen
    - Max 63 characters per label
    """
    # Convert to lowercase
    hostname = hostname.lower()

    # Replace underscores and other invalid characters with hyphens
    hostname = re.sub(r'[^a-z0-9-]', '-', hostname)

    # Remove consecutive hyphens
    hostname = re.sub(r'-+', '-', hostname)

    # Remove leading/trailing hyphens
    hostname = hostname.strip('-')

    # Truncate to 63 characters
    if len(hostname) > 63:
        hostname = hostname[:63].rstrip('-')

    return hostname

# Helper function to clone a VM from template
def clone_vm_from_template(proxmox, node: str, template_vmid: int, new_vmid: int, new_name: str, vm_type: str = "qemu") -> bool:
    """Clone a VM or container from a template"""
    try:
        logger.info(f"Cloning {vm_type} template {template_vmid} to new VM {new_vmid} with name '{new_name}' on node {node}")

        if vm_type == "lxc":
            # Clone LXC container - hostname must be DNS-compliant
            sanitized_name = sanitize_hostname(new_name)
            logger.info(f"Sanitized hostname for LXC: '{new_name}' -> '{sanitized_name}'")
            proxmox.nodes(node).lxc(template_vmid).clone.post(
                newid=new_vmid,
                hostname=sanitized_name,
                full=1  # Full clone
            )
        else:
            # Clone QEMU VM - name can be more flexible
            proxmox.nodes(node).qemu(template_vmid).clone.post(
                newid=new_vmid,
                name=new_name,
                full=1  # Full clone
            )

        logger.info(f"Clone task started for VM {new_vmid}")
        return True
    except Exception as e:
        logger.error(f"Error cloning VM: {e}")
        raise

# Helper function to wait for VM clone to complete
def wait_for_clone_completion(proxmox, node: str, vmid: int, vm_type: str = "qemu", timeout: int = 300) -> bool:
    """Wait for a VM clone operation to complete"""
    try:
        start_time = time.time()
        logger.info(f"Waiting for clone completion of VM {vmid} (timeout: {timeout}s)")

        while time.time() - start_time < timeout:
            try:
                # Check if VM exists and is not locked
                if vm_type == "lxc":
                    status = proxmox.nodes(node).lxc(vmid).status.current.get()
                else:
                    status = proxmox.nodes(node).qemu(vmid).status.current.get()

                # If we can get status and there's no lock, clone is complete
                if 'lock' not in status or not status['lock']:
                    logger.info(f"Clone of VM {vmid} completed successfully")
                    return True

                logger.debug(f"VM {vmid} still locked: {status.get('lock', 'unknown')}")
            except Exception as e:
                logger.debug(f"VM {vmid} not ready yet: {e}")

            time.sleep(5)

        logger.error(f"Timeout waiting for VM {vmid} clone to complete")
        return False
    except Exception as e:
        logger.error(f"Error waiting for clone completion: {e}")
        return False

# Helper function to start a VM
def start_vm(proxmox, node: str, vmid: int, vm_type: str = "qemu") -> bool:
    """Start a VM or container"""
    try:
        logger.info(f"Starting {vm_type} VM {vmid} on node {node}")

        if vm_type == "lxc":
            proxmox.nodes(node).lxc(vmid).status.start.post()
        else:
            proxmox.nodes(node).qemu(vmid).status.start.post()

        logger.info(f"VM {vmid} start command sent")
        return True
    except Exception as e:
        logger.error(f"Error starting VM {vmid}: {e}")
        return False

# Helper function to get VM IP address
def get_vm_ip_address(proxmox, node: str, vmid: int, vm_type: str = "qemu", timeout: int = 120) -> Optional[str]:
    """Get the IP address of a VM using Proxmox guest agent"""
    try:
        start_time = time.time()
        logger.info(f"Waiting for IP address of VM {vmid} (timeout: {timeout}s)")

        while time.time() - start_time < timeout:
            try:
                if vm_type == "lxc":
                    # For LXC, get network interfaces
                    interfaces = proxmox.nodes(node).lxc(vmid).interfaces.get()
                    for interface in interfaces:
                        if interface['name'] != 'lo':
                            # Get first non-loopback IP
                            if 'inet' in interface:
                                ip = interface['inet'].split('/')[0]
                                logger.info(f"Found IP address for VM {vmid}: {ip}")
                                return ip
                else:
                    # For QEMU, try guest agent
                    try:
                        network_info = proxmox.nodes(node).qemu(vmid).agent.get('network-get-interfaces')
                        if network_info and 'result' in network_info:
                            for interface in network_info['result']:
                                if interface.get('name') != 'lo':
                                    for ip_info in interface.get('ip-addresses', []):
                                        if ip_info.get('ip-address-type') == 'ipv4':
                                            ip = ip_info.get('ip-address')
                                            if ip and not ip.startswith('127.'):
                                                logger.info(f"Found IP address for VM {vmid}: {ip}")
                                                return ip
                    except Exception as agent_err:
                        logger.debug(f"Guest agent not ready for VM {vmid}: {agent_err}")
            except Exception as e:
                logger.debug(f"Error getting IP for VM {vmid}: {e}")

            time.sleep(5)

        logger.warning(f"Timeout waiting for IP address of VM {vmid}")
        return None
    except Exception as e:
        logger.error(f"Error getting VM IP address: {e}")
        return None

# Bulk VM provisioning from YAML
@router.post("/provision-yaml", dependencies=[Depends(verify_csrf_token)])
async def provision_vms_from_yaml(
    request: Request,
    data: dict,
    db: Session = Depends(get_db)
):
    """
    Provision VMs from YAML specification

    Expected YAML format:
    ---
    names:
    - student1
    - student2
    environments:
      - env_name:
          amount: 1
          template: "template-name"
          type: "qemu"  # or "lxc"
          connection_type: "ssh"  # or "vnc"
          ssh_username: "ubuntu"  # if ssh
          ssh_password: "password"  # if ssh
    class: "CS301"
    node: "pve1"
    """
    admin = await authenticate_admin(request, db)

    # Check if Proxmox is configured
    if not proxmox_conn.is_configured():
        raise HTTPException(
            status_code=503,
            detail="Proxmox is not configured. Please set PVE_HOST, PVE_USER, and PVE_PASSWORD."
        )

    # Parse YAML
    yaml_content = data.get("yaml_content")
    if not yaml_content:
        raise HTTPException(status_code=400, detail="yaml_content is required")

    try:
        spec = yaml.safe_load(yaml_content)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid YAML: {str(e)}")

    # Validate required fields
    if not spec.get('names'):
        raise HTTPException(status_code=400, detail="'names' field is required in YAML")
    if not spec.get('environments'):
        raise HTTPException(status_code=400, detail="'environments' field is required in YAML")
    if not spec.get('class'):
        raise HTTPException(status_code=400, detail="'class' field is required in YAML")
    if not spec.get('node'):
        raise HTTPException(status_code=400, detail="'node' field is required in YAML")

    student_usernames = spec['names']
    environments_config = spec['environments']
    course_name = spec['class']
    node = spec['node']

    # Find course
    course = db.query(Course).filter(Course.course_name == course_name).first()
    if not course:
        raise HTTPException(status_code=404, detail=f"Course '{course_name}' not found")

    # Validate all students exist
    students = []
    for username in student_usernames:
        user = db.query(User).filter(User.username == username).first()
        if not user:
            raise HTTPException(status_code=404, detail=f"User '{username}' not found")
        students.append(user)

    # Get Proxmox API connection
    proxmox = proxmox_conn.api

    # Track provisioning results
    results = {
        "total_vms": 0,
        "successful": 0,
        "failed": 0,
        "errors": [],
        "created_environments": []
    }

    # Process each environment configuration
    for env_config in environments_config:
        # Each environment is a dict with one key (the environment name)
        for env_name, env_settings in env_config.items():
            template_name = env_settings.get('template')
            amount = env_settings.get('amount', 1)
            vm_type = env_settings.get('type', 'qemu')
            connection_type = env_settings.get('connection_type', 'vnc')
            ssh_username = env_settings.get('ssh_username')
            ssh_password = env_settings.get('ssh_password')

            if not template_name:
                results['errors'].append(f"No template specified for environment '{env_name}'")
                continue

            # Find template VMID
            template_vmid = None
            try:
                if vm_type == "lxc":
                    containers = proxmox.nodes(node).lxc.get()
                    for container in containers:
                        if container.get('name') == template_name and container.get('template') == 1:
                            template_vmid = container['vmid']
                            break
                else:
                    vms = proxmox.nodes(node).qemu.get()
                    for vm in vms:
                        if vm.get('name') == template_name and vm.get('template') == 1:
                            template_vmid = vm['vmid']
                            break

                if not template_vmid:
                    results['errors'].append(f"Template '{template_name}' not found on node '{node}'")
                    continue
            except Exception as e:
                results['errors'].append(f"Error finding template '{template_name}': {str(e)}")
                continue

            # Create VMs for each student
            for student in students:
                for i in range(amount):
                    results['total_vms'] += 1

                    # Generate VM name
                    instance_name = f"{env_name}"
                    if amount > 1:
                        instance_name = f"{env_name}-{i+1}"

                    vm_display_name = f"{student.username}-{instance_name}"

                    try:
                        # Get next available VMID
                        new_vmid = get_next_vmid(proxmox, node)
                        logger.info(f"Creating VM for student '{student.username}': {vm_display_name} (VMID: {new_vmid})")

                        # Clone template
                        clone_vm_from_template(proxmox, node, template_vmid, new_vmid, vm_display_name, vm_type)

                        # Wait for clone to complete
                        if not wait_for_clone_completion(proxmox, node, new_vmid, vm_type):
                            results['failed'] += 1
                            results['errors'].append(f"Clone timeout for {vm_display_name}")
                            continue

                        # Start the VM
                        if not start_vm(proxmox, node, new_vmid, vm_type):
                            results['failed'] += 1
                            results['errors'].append(f"Failed to start {vm_display_name}")
                            # Continue anyway to create DB entry

                        # Try to get IP address (with timeout)
                        ip_address = get_vm_ip_address(proxmox, node, new_vmid, vm_type, timeout=60)

                        # Create database entry
                        new_env = Environment(
                            student_id=student.id,
                            course_id=course.id,
                            instance_name=instance_name,
                            status=EnvironmentStatus.STARTED,
                            vm_type=vm_type,
                            vmid=new_vmid,
                            node=node,
                            ip_address=ip_address,
                            connection_type=connection_type,
                            ssh_username=ssh_username if connection_type == 'ssh' else None,
                            ssh_password=ssh_password if connection_type == 'ssh' else None,
                        )
                        db.add(new_env)
                        db.commit()
                        db.refresh(new_env)

                        results['successful'] += 1
                        results['created_environments'].append({
                            "student": student.username,
                            "environment": instance_name,
                            "vmid": new_vmid,
                            "ip_address": ip_address,
                            "node": node
                        })

                        logger.info(f"Successfully created VM {vm_display_name} (VMID: {new_vmid}, IP: {ip_address})")

                    except Exception as e:
                        results['failed'] += 1
                        error_msg = f"Error creating VM {vm_display_name}: {str(e)}"
                        results['errors'].append(error_msg)
                        logger.error(error_msg)

    return {
        "message": f"Provisioned {results['successful']} of {results['total_vms']} VMs",
        "results": results
    }

# Bulk user creation from list
@router.post("/users/bulk", dependencies=[Depends(verify_csrf_token)])
async def create_users_bulk(
    request: Request,
    data: dict,
    db: Session = Depends(get_db)
):
    """
    Create multiple users from a list

    Expected format:
    {
        "users": [
            {
                "username": "student1",
                "email": "student1@example.com",
                "first_name": "First",
                "last_name": "Last",
                "role": "student"
            },
            ...
        ]
    }
    """
    admin = await authenticate_admin(request, db)

    users_data = data.get("users", [])
    if not users_data:
        raise HTTPException(status_code=400, detail="'users' array is required")

    results = {
        "total": len(users_data),
        "successful": 0,
        "failed": 0,
        "errors": [],
        "created_users": []
    }

    for user_data in users_data:
        username = user_data.get("username")
        email = user_data.get("email")
        first_name = user_data.get("first_name")
        last_name = user_data.get("last_name")
        role = user_data.get("role", "student")

        if not username or not email or not first_name or not last_name:
            results['failed'] += 1
            results['errors'].append(f"Missing required fields for user entry: {user_data}")
            continue

        try:
            # Check if username already exists
            existing_user = db.query(User).filter(User.username == username).first()
            if existing_user:
                results['failed'] += 1
                results['errors'].append(f"Username '{username}' already exists")
                continue

            # Check if email already exists
            existing_email = db.query(User).filter(User.email == email).first()
            if existing_email:
                results['failed'] += 1
                results['errors'].append(f"Email '{email}' already in use")
                continue

            # Convert role string to UserRole enum
            try:
                user_role = UserRole[role.upper()]
            except KeyError:
                results['failed'] += 1
                results['errors'].append(f"Invalid role '{role}' for user '{username}'")
                continue

            # Create new user
            new_user = User(
                username=username,
                email=email,
                first_name=first_name,
                last_name=last_name,
                role=user_role,
                password="changeme123",  # Default password
                is_active=True
            )

            db.add(new_user)
            db.commit()
            db.refresh(new_user)

            results['successful'] += 1
            results['created_users'].append({
                "id": new_user.id,
                "username": new_user.username,
                "email": new_user.email,
                "role": new_user.role.value
            })

        except Exception as e:
            results['failed'] += 1
            results['errors'].append(f"Error creating user '{username}': {str(e)}")
            db.rollback()

    return {
        "message": f"Created {results['successful']} of {results['total']} users",
        "results": results
    }