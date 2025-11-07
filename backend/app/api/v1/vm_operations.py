from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.database import get_db
from app.database.models import User, Environment, EnvironmentStatus
from app.config import settings
from app.core.redis_client import RedisCache
from app.core.csrf import verify_csrf_token
from datetime import datetime
import jwt
from proxmoxer import ProxmoxAPI
import urllib3
import logging

import logging

urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)

logger = logging.getLogger(__name__)
router = APIRouter()

# Proxmox connection with better error handling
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
    
    def reconnect(self):
        """Force reconnection"""
        self._connection = None
        return self.api

proxmox_conn = ProxmoxConnection()

async def authenticate_user(request: Request, db: Session) -> User:
    """Authenticate user from request"""
    token = request.cookies.get("access_token")
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    try:
        decoded = jwt.decode(token, options={"verify_signature": False})
        username = decoded.get("preferred_username")
        if not username:
            raise HTTPException(status_code=401, detail="Username missing in token")
        
        user = db.query(User).filter(User.username == username).first()
        if not user:
            raise HTTPException(status_code=404, detail="User not found")
        return user
    except Exception as e:
        raise HTTPException(status_code=401, detail=f"Authentication error: {e}")

async def get_environment(env_id: int, user_id: int, db: Session) -> Environment:
    """Get environment for user"""
    env = db.query(Environment).filter(
        Environment.id == env_id,
        Environment.student_id == user_id
    ).first()
    if not env:
        raise HTTPException(status_code=404, detail="Environment not found")
    return env

def find_vm_node(vmid: int, vm_type: str) -> Optional[str]:
    """Find which node a VM is on if not stored in database"""
    try:
        for node in proxmox_conn.api.nodes.get():
            node_name = node['node']
            try:
                if vm_type == "lxc":
                    vms = proxmox_conn.api.nodes(node_name).lxc.get()
                else:
                    vms = proxmox_conn.api.nodes(node_name).qemu.get()
                
                for vm in vms:
                    if vm['vmid'] == vmid:
                        return node_name
            except:
                continue
    except Exception as e:
        logger.error(f"Error finding VM node: {e}")
    return None

@router.post("/start/{env_id}", dependencies=[Depends(verify_csrf_token)])
async def start_vm(env_id: int, request: Request, db: Session = Depends(get_db)):
    """Start a VM with optimized caching"""
    user = await authenticate_user(request, db)
    env = await get_environment(env_id, user.id, db)
    
    # Check cache first
    cache_key = f"vm:status:{env_id}"
    cached_status = RedisCache.get(cache_key)
    
    if cached_status and cached_status.get('status') == EnvironmentStatus.STARTED:
        return {"status": EnvironmentStatus.STARTED, "message": "VM already running"}
    
    try:
        # If node is not set, try to find it
        if not env.node:
            logger.info(f"Node not set for VM {env.vmid}, searching...")
            found_node = find_vm_node(env.vmid, env.vm_type)
            if found_node:
                env.node = found_node
                logger.info(f"Found VM {env.vmid} on node {found_node}")
            else:
                logger.error(f"VM {env.vmid} not found on any node")
                return {"status": EnvironmentStatus.ERROR, "message": f"VM {env.vmid} not found on any Proxmox node"}
        
        # Start the VM
        node = proxmox_conn.api.nodes(env.node)
        if env.vm_type == "lxc":
            node.lxc(env.vmid).status.start.post()
        else:
            node.qemu(env.vmid).status.start.post()
        
        # Update database
        env.status = EnvironmentStatus.STARTED
        env.last_accessed = func.now()
        db.commit()
        
        # Update cache and publish update
        RedisCache.set(cache_key, {
            'status': EnvironmentStatus.STARTED,
            'last_action': 'start',
            'timestamp': datetime.utcnow().isoformat()
        }, expire=60)
        
        # Publish status change for real-time updates
        RedisCache.publish(f"vm:updates:{user.id}", {
            'environment_id': env_id,
            'status': EnvironmentStatus.STARTED,
            'action': 'start'
        })
        
        return {"status": EnvironmentStatus.STARTED, "message": "VM started successfully"}
        
    except Exception as e:
        db.rollback()
        # Try to reconnect on error
        proxmox_conn.reconnect()
        return {"status": EnvironmentStatus.ERROR, "message": f"Failed to start VM: {e}"}

@router.post("/stop/{env_id}", dependencies=[Depends(verify_csrf_token)])
async def stop_vm(env_id: int, request: Request, db: Session = Depends(get_db)):
    """Stop a VM with optimized caching"""
    user = await authenticate_user(request, db)
    env = await get_environment(env_id, user.id, db)
    
    # Check cache
    cache_key = f"vm:status:{env_id}"
    cached_status = RedisCache.get(cache_key)
    
    if cached_status and cached_status.get('status') == EnvironmentStatus.STOPPED:
        return {"status": EnvironmentStatus.STOPPED, "message": "VM already stopped"}
    
    try:
        # If node is not set, try to find it
        if not env.node:
            logger.info(f"Node not set for VM {env.vmid}, searching...")
            found_node = find_vm_node(env.vmid, env.vm_type)
            if found_node:
                env.node = found_node
                logger.info(f"Found VM {env.vmid} on node {found_node}")
            else:
                logger.error(f"VM {env.vmid} not found on any node")
                return {"status": EnvironmentStatus.ERROR, "message": f"VM {env.vmid} not found on any Proxmox node"}
        
        # Stop the VM
        node = proxmox_conn.api.nodes(env.node)
        if env.vm_type == "lxc":
            node.lxc(env.vmid).status.shutdown.post()
        else:
            node.qemu(env.vmid).status.shutdown.post()
        
        # Update database
        env.status = EnvironmentStatus.STOPPED
        env.last_accessed = func.now()
        db.commit()
        
        # Update cache and publish
        RedisCache.set(cache_key, {
            'status': EnvironmentStatus.STOPPED,
            'last_action': 'stop',
            'timestamp': datetime.utcnow().isoformat()
        }, expire=60)
        
        RedisCache.publish(f"vm:updates:{user.id}", {
            'environment_id': env_id,
            'status': EnvironmentStatus.STOPPED,
            'action': 'stop'
        })
        
        return {"status": EnvironmentStatus.STOPPED, "message": "VM stopped successfully"}
        
    except Exception as e:
        db.rollback()
        proxmox_conn.reconnect()
        return {"status": EnvironmentStatus.ERROR, "message": f"Failed to stop VM: {e}"}

@router.get("/status/{env_id}")
async def get_vm_status_endpoint(env_id: int, request: Request, db: Session = Depends(get_db)):
    """Get VM status from cache first, then fallback to Proxmox"""
    user = await authenticate_user(request, db)
    env = await get_environment(env_id, user.id, db)
    
    # Check cache first
    cache_key = f"vm:status:{env_id}"
    cached_status = RedisCache.get(cache_key)
    
    if cached_status and cached_status.get('last_check'):
        # If cache is less than 30 seconds old, return it
        last_check = datetime.fromisoformat(cached_status['last_check'])
        if (datetime.utcnow() - last_check).seconds < 30:
            return {
                "status": cached_status['status'],
                "cached": True,
                "vm_info": cached_status.get('vm_info', {}),
                "message": f"VM status: {cached_status['status']}"
            }
    
    # Cache miss or stale - return database status
    # The background worker will update it soon
    return {
        "status": env.status,
        "cached": False,
        "message": f"VM status: {env.status}"
    }

@router.post("/restart/{env_id}", dependencies=[Depends(verify_csrf_token)])
async def restart_vm(env_id: int, request: Request, db: Session = Depends(get_db)):
    """Restart VM with proper status handling"""
    user = await authenticate_user(request, db)
    env = await get_environment(env_id, user.id, db)
    
    try:
        if env.node:
            node = proxmox_conn.api.nodes(env.node)
            
            # For restart, use reboot command which is cleaner
            if env.vm_type == "lxc":
                node.lxc(env.vmid).status.reboot.post()
            else:
                node.qemu(env.vmid).status.reboot.post()
        
        # Update database
        env.status = EnvironmentStatus.STARTED  # Will be running after reboot
        env.last_accessed = func.now()
        db.commit()
        
        # Clear cache to force fresh status check
        cache_key = f"vm:status:{env_id}"
        RedisCache.delete(cache_key)
        
        # Publish update
        RedisCache.publish(f"vm:updates:{user.id}", {
            'environment_id': env_id,
            'status': EnvironmentStatus.STARTED,
            'action': 'restart'
        })
        
        return {"status": EnvironmentStatus.STARTED, "message": "VM restarting"}
        
    except Exception as e:
        db.rollback()
        proxmox_conn.reconnect()
        return {"status": EnvironmentStatus.ERROR, "message": f"Failed to restart VM: {e}"}