from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.database import get_db
from app.database.models import User, Environment, EnvironmentStatus, Course, Enrollment
from app.config import settings
from proxmoxer import ProxmoxAPI
import jwt
import logging

router = APIRouter()
logger = logging.getLogger(__name__)

# Proxmox connection helper
def get_proxmox_api():
    """Get Proxmox API connection if configured"""
    try:
        if settings.PVE_HOST and settings.PVE_USER and settings.PVE_PASSWORD:
            return ProxmoxAPI(
                settings.PVE_HOST,
                user=settings.PVE_USER,
                password=settings.PVE_PASSWORD.get_secret_value(),
                verify_ssl=False
            )
    except Exception as e:
        logger.warning(f"Could not connect to Proxmox: {e}")
    return None

def get_vm_specs_from_proxmox(proxmox, env):
    """Fetch VM specs and status from Proxmox"""
    try:
        if not proxmox or not env.node or not env.vmid:
            return {}

        node = proxmox.nodes(env.node)

        # Get VM config and status
        if env.vm_type == "lxc":
            config = node.lxc(env.vmid).config.get()
            status = node.lxc(env.vmid).status.current.get()
        else:
            config = node.qemu(env.vmid).config.get()
            status = node.qemu(env.vmid).status.current.get()

        # Get the actual status from Proxmox
        proxmox_status = status.get('status', 'unknown')

        # Extract specs
        specs = {
            "cpu_cores": config.get('cores', config.get('cpus', 1)),
            "memory_gb": round(config.get('memory', 0) / 1024, 1) if config.get('memory') else None,
            "proxmox_status": proxmox_status,  # Return the actual Proxmox status
        }

        # Add runtime stats if VM is running
        if proxmox_status == 'running':
            specs.update({
                "cpu": status.get('cpu', 0),  # CPU usage as fraction (0-1)
                "memory": status.get('mem', 0),  # Current memory in bytes
                "maxmem": status.get('maxmem', config.get('memory', 0) * 1024 * 1024),  # Max memory
                "uptime": status.get('uptime', 0),  # Uptime in seconds
            })

        return specs

    except Exception as e:
        logger.warning(f"Could not fetch VM specs for {env.vmid}: {e}")
        return {}

def map_status_to_frontend(status: EnvironmentStatus) -> str:
    """Map backend EnvironmentStatus to frontend VMStatus"""
    status_map = {
        EnvironmentStatus.STARTED: "running",
        EnvironmentStatus.STOPPED: "stopped",
        EnvironmentStatus.UNDEFINED: "stopped",
        EnvironmentStatus.DELETED: "stopped",
        EnvironmentStatus.ERROR: "error"
    }
    return status_map.get(status, "stopped")

@router.get("/user-vm")
async def get_user_vm(request: Request, db: Session = Depends(get_db)):
    # Get token from cookie
    token = request.cookies.get("access_token")
    
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    try:
        # Decode token to get username
        decoded_token = jwt.decode(token, options={"verify_signature": False})
        username = decoded_token.get("preferred_username")
        
        if not username:
            raise HTTPException(status_code=401, detail="Username not found in token")
        
        # Find user in database
        user = db.query(User).filter(User.username == username).first()
        if not user:
            return {
                "has_vm": False,
                "message": f"User '{username}' not found in database"
            }
        
        # Find users vm
        environment = (
            db.query(Environment)
            .filter(Environment.student_id == user.id)
            .first()
        )

        if not environment:
            return {
                "has_vm": False,
                "message": "No active VM found for your account"
            }

        # Generate console URL dynamically
        # Use the new console endpoint which handles proxy routing
        console_url = f"/api/v1/vm/console/{environment.id}"

        environment.last_accessed = func.now()
        db.commit()

        return {
            "has_vm": True,
            "vm_details": {
                "id": environment.vmid,
                "env_id": environment.id,
                "name": environment.instance_name,
                "status": map_status_to_frontend(environment.status),
                "console_url": console_url,
                "vm_type": environment.vm_type,
                "ip_address": environment.ip_address
            }
        }
        
    except jwt.exceptions.DecodeError as e:
        raise HTTPException(status_code=401, detail=f"Invalid token format: {str(e)}")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Server error: {str(e)}")

# route to get all envs
@router.get("/user-environments")
async def get_user_environments(request: Request, db: Session = Depends(get_db)):
    # Get token from cookie instead of Authorization header
    token = request.cookies.get("access_token")

    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")

    try:
        decoded_token = jwt.decode(token, options={"verify_signature": False})
        username = decoded_token.get("preferred_username")

        if not username:
            raise HTTPException(status_code=401, detail="Username not found in token")

        # match user in db
        user = db.query(User).filter(User.username == username).first()
        if not user:
            raise HTTPException(status_code=404, detail=f"User '{username}' not found in database")

        # get all courses enrolled in
        courses = (
            db.query(Course)
            .join(Enrollment, Course.id == Enrollment.course_id)
            .filter(Enrollment.student_id == user.id, Enrollment.is_active == True)
            .all()
        )

        # Try to get Proxmox connection for fetching VM specs
        proxmox = get_proxmox_api()
        if not proxmox:
            logger.warning("Proxmox not configured - VM specs will not be available")

        result = []

        for course in courses:
            # get all envs for user
            environments = (
                db.query(Environment)
                .filter(
                    Environment.student_id == user.id,
                    Environment.course_id == course.id
                )
                .all()
            )

            course_data = {
                "id": course.id,
                "name": course.course_name,
                "semester": course.semester,
                "year": course.year,
                "environments": []
            }

            for env in environments:
                # Generate console URL for each environment
                console_url = f"/api/v1/vm/console/{env.id}"

                # Start with database status
                vm_status = map_status_to_frontend(env.status)

                env_data = {
                    "id": env.id,
                    "name": env.instance_name,
                    "status": vm_status,
                    "vm_type": env.vm_type,
                    "ip_address": env.ip_address,
                    "vmid": env.vmid,
                    "console_url": console_url,
                    "last_accessed": env.last_accessed.isoformat() if env.last_accessed else None
                }

                # Add node information if available in the model
                if hasattr(env, 'node') and env.node:
                    env_data["node"] = env.node

                # Fetch VM specs from Proxmox if available
                if proxmox:
                    specs = get_vm_specs_from_proxmox(proxmox, env)
                    # Use Proxmox status if available (overrides database status)
                    if 'proxmox_status' in specs:
                        env_data["status"] = specs.pop('proxmox_status')
                    env_data.update(specs)

                course_data["environments"].append(env_data)

            result.append(course_data)

        return {"courses": result}

    except jwt.exceptions.DecodeError as e:
        raise HTTPException(status_code=401, detail=f"Invalid token format: {str(e)}")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Server error: {str(e)}")