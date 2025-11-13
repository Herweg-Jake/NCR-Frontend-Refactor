from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Request, WebSocket, WebSocketDisconnect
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
import asyncio
import websockets

import logging

urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)

logger = logging.getLogger(__name__)
router = APIRouter()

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

# Proxmox connection with better error handling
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
        return {"status": map_status_to_frontend(EnvironmentStatus.STARTED), "message": "VM already running"}
    
    try:
        # Check if Proxmox is configured
        if not proxmox_conn.is_configured():
            logger.error("Proxmox is not configured")
            return {
                "status": map_status_to_frontend(EnvironmentStatus.ERROR),
                "message": "Proxmox is not configured. Please contact your administrator."
            }

        # If node is not set, try to find it
        if not env.node:
            logger.info(f"Node not set for VM {env.vmid}, searching...")
            found_node = find_vm_node(env.vmid, env.vm_type)
            if found_node:
                env.node = found_node
                logger.info(f"Found VM {env.vmid} on node {found_node}")
                db.commit()
            else:
                logger.error(f"VM {env.vmid} not found on any node")
                return {
                    "status": map_status_to_frontend(EnvironmentStatus.ERROR),
                    "message": f"VM {env.vmid} not found on any Proxmox node. Please contact your administrator."
                }

        logger.info(f"Starting {env.vm_type} VM {env.vmid} on node {env.node}")

        # Start the VM
        node = proxmox_conn.api.nodes(env.node)
        if env.vm_type == "lxc":
            result = node.lxc(env.vmid).status.start.post()
        else:
            result = node.qemu(env.vmid).status.start.post()

        logger.info(f"VM {env.vmid} start command sent successfully")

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

        return {"status": map_status_to_frontend(EnvironmentStatus.STARTED), "message": "VM started successfully"}

    except HTTPException as e:
        db.rollback()
        logger.error(f"HTTP exception starting VM {env.vmid}: {e.detail}")
        return {"status": map_status_to_frontend(EnvironmentStatus.ERROR), "message": str(e.detail)}
    except Exception as e:
        db.rollback()
        logger.error(f"Error starting VM {env.vmid}: {str(e)}", exc_info=True)
        # Try to reconnect on error
        try:
            proxmox_conn.reconnect()
        except:
            pass

        # Provide more helpful error messages
        error_msg = str(e)
        if "connection" in error_msg.lower() or "timeout" in error_msg.lower():
            message = "Cannot connect to Proxmox server. Please contact your administrator."
        elif "authentication" in error_msg.lower() or "auth" in error_msg.lower():
            message = "Proxmox authentication failed. Please contact your administrator."
        elif "permission" in error_msg.lower():
            message = "Insufficient permissions to start VM. Please contact your administrator."
        elif "not found" in error_msg.lower() or "404" in error_msg:
            message = f"VM {env.vmid} not found on Proxmox. Please contact your administrator."
        else:
            message = f"Failed to start VM: {error_msg}"

        return {"status": map_status_to_frontend(EnvironmentStatus.ERROR), "message": message}

@router.post("/stop/{env_id}", dependencies=[Depends(verify_csrf_token)])
async def stop_vm(env_id: int, request: Request, db: Session = Depends(get_db)):
    """Stop a VM with optimized caching"""
    user = await authenticate_user(request, db)
    env = await get_environment(env_id, user.id, db)
    
    # Check cache
    cache_key = f"vm:status:{env_id}"
    cached_status = RedisCache.get(cache_key)
    
    if cached_status and cached_status.get('status') == EnvironmentStatus.STOPPED:
        return {"status": map_status_to_frontend(EnvironmentStatus.STOPPED), "message": "VM already stopped"}
    
    try:
        # Check if Proxmox is configured
        if not proxmox_conn.is_configured():
            logger.error("Proxmox is not configured")
            return {
                "status": map_status_to_frontend(EnvironmentStatus.ERROR),
                "message": "Proxmox is not configured. Please contact your administrator."
            }

        # If node is not set, try to find it
        if not env.node:
            logger.info(f"Node not set for VM {env.vmid}, searching...")
            found_node = find_vm_node(env.vmid, env.vm_type)
            if found_node:
                env.node = found_node
                logger.info(f"Found VM {env.vmid} on node {found_node}")
                db.commit()
            else:
                logger.error(f"VM {env.vmid} not found on any node")
                return {
                    "status": map_status_to_frontend(EnvironmentStatus.ERROR),
                    "message": f"VM {env.vmid} not found on any Proxmox node. Please contact your administrator."
                }

        logger.info(f"Stopping {env.vm_type} VM {env.vmid} on node {env.node}")

        # Stop the VM
        node = proxmox_conn.api.nodes(env.node)
        if env.vm_type == "lxc":
            node.lxc(env.vmid).status.shutdown.post()
        else:
            node.qemu(env.vmid).status.shutdown.post()

        logger.info(f"VM {env.vmid} stop command sent successfully")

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

        return {"status": map_status_to_frontend(EnvironmentStatus.STOPPED), "message": "VM stopped successfully"}

    except HTTPException as e:
        db.rollback()
        logger.error(f"HTTP exception stopping VM {env.vmid}: {e.detail}")
        return {"status": map_status_to_frontend(EnvironmentStatus.ERROR), "message": str(e.detail)}
    except Exception as e:
        db.rollback()
        logger.error(f"Error stopping VM {env.vmid}: {str(e)}", exc_info=True)
        # Try to reconnect on error
        try:
            proxmox_conn.reconnect()
        except:
            pass

        # Provide more helpful error messages
        error_msg = str(e)
        if "connection" in error_msg.lower() or "timeout" in error_msg.lower():
            message = "Cannot connect to Proxmox server. Please contact your administrator."
        elif "authentication" in error_msg.lower() or "auth" in error_msg.lower():
            message = "Proxmox authentication failed. Please contact your administrator."
        elif "permission" in error_msg.lower():
            message = "Insufficient permissions to stop VM. Please contact your administrator."
        elif "not found" in error_msg.lower() or "404" in error_msg:
            message = f"VM {env.vmid} not found on Proxmox. Please contact your administrator."
        else:
            message = f"Failed to stop VM: {error_msg}"

        return {"status": map_status_to_frontend(EnvironmentStatus.ERROR), "message": message}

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
            # Map cached status if it's an EnvironmentStatus enum
            cached_status_value = cached_status['status']
            if isinstance(cached_status_value, EnvironmentStatus):
                cached_status_value = map_status_to_frontend(cached_status_value)
            return {
                "status": cached_status_value,
                "cached": True,
                "vm_info": cached_status.get('vm_info', {}),
                "message": f"VM status: {cached_status_value}"
            }

    # Cache miss or stale - return database status
    # The background worker will update it soon
    return {
        "status": map_status_to_frontend(env.status),
        "cached": False,
        "message": f"VM status: {map_status_to_frontend(env.status)}"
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
        
        return {"status": map_status_to_frontend(EnvironmentStatus.STARTED), "message": "VM restarting"}
        
    except Exception as e:
        db.rollback()
        proxmox_conn.reconnect()
        return {"status": map_status_to_frontend(EnvironmentStatus.ERROR), "message": f"Failed to restart VM: {e}"}

@router.get("/console/{env_id}")
async def get_console_config(env_id: int, request: Request, db: Session = Depends(get_db)):
    """Get console configuration for VM/Container with multi-protocol support

    Supports multiple connection types:
    1. SSH - For LXC containers and SSH-enabled VMs
    2. VNC - For QEMU VMs with graphical interface
    3. RDP - For Windows VMs (future)

    Returns connection configuration based on the environment's connection_type field
    """
    user = await authenticate_user(request, db)
    env = await get_environment(env_id, user.id, db)

    # Get connection type (default to vnc for backward compatibility)
    connection_type = getattr(env, 'connection_type', 'vnc') or 'vnc'

    # Handle SSH connections
    if connection_type == 'ssh':
        # Build SSH WebSocket URL
        ws_protocol = "wss" if request.url.scheme == "https" else "ws"
        ws_host = request.url.hostname
        ws_port = request.url.port or (443 if request.url.scheme == "https" else 80)

        if ws_port in [80, 443]:
            ws_url = f"{ws_protocol}://{ws_host}/api/v1/vm/ssh/{env_id}"
        else:
            ws_url = f"{ws_protocol}://{ws_host}:{ws_port}/api/v1/vm/ssh/{env_id}"

        # Update last accessed
        env.last_accessed = func.now()
        db.commit()

        return {
            "connection_type": "ssh",
            "wsUrl": ws_url,
            "ssh_username": env.ssh_username or 'root',
            "ssh_port": env.ssh_port or 22,
            "ip_address": env.ip_address,
            "instance_name": env.instance_name
        }

    # Handle RDP connections (future implementation)
    if connection_type == 'rdp':
        # RDP would use a different protocol/proxy
        # For now, return placeholder
        return {
            "connection_type": "rdp",
            "message": "RDP support coming soon",
            "rdp_port": env.rdp_port or 3389,
            "ip_address": env.ip_address
        }

    # Default to VNC for backward compatibility
    # (Original VNC code continues below)

    try:
        ticket = None
        port = settings.VNC_BASE_PORT
        is_standalone = False

        # Check if this is a standalone machine (not managed by Proxmox)
        if env.node and env.node.lower() in ['standalone', 'direct', 'none']:
            is_standalone = True
            logger.info(f"Using standalone/direct VNC mode for environment {env_id}")

        if not is_standalone:
            # Proxmox-managed VM/Container
            # Ensure we have a node
            if not env.node:
                env.node = find_vm_node(env.vmid, env.vm_type)
                if env.node:
                    db.commit()
                else:
                    logger.warning(f"Could not locate VM on Proxmox, falling back to standalone mode")
                    is_standalone = True

            if not is_standalone:
                # Get a VNC/Console ticket from Proxmox
                node = proxmox_conn.api.nodes(env.node)
                ticket_data = None

                try:
                    if env.vm_type == "lxc":
                        # For LXC containers, use vncproxy
                        ticket_data = node.lxc(env.vmid).vncproxy.post()
                    else:
                        # For QEMU VMs, use vncproxy
                        ticket_data = node.qemu(env.vmid).vncproxy.post()

                    ticket = ticket_data.get('ticket')
                    port = ticket_data.get('port')

                except Exception as ticket_error:
                    logger.warning(f"Could not get VNC ticket from Proxmox: {ticket_error}")
                    logger.info(f"Falling back to standalone/direct VNC mode")
                    is_standalone = True

        # For standalone machines or fallback mode
        if is_standalone:
            # Use default VNC port
            port = settings.VNC_BASE_PORT
            ticket = None  # No Proxmox ticket needed

        # Generate console URL through proxy
        # Option 1: If using the proxy service, route through it
        # The proxy would be configured to route based on VM IP or ID
        if env.ip_address:
            # Route to VM via its IP address through proxy
            # Format: ws://proxy:8001/vm/{vmid}/vnc
            ws_protocol = "wss" if request.url.scheme == "https" else "ws"
            ws_host = request.url.hostname
            ws_port = request.url.port or (443 if request.url.scheme == "https" else 80)

            # Build WebSocket URL that will be proxied
            if ws_port in [80, 443]:
                ws_url = f"{ws_protocol}://{ws_host}/api/v1/vm/vnc/{env_id}"
            else:
                ws_url = f"{ws_protocol}://{ws_host}:{ws_port}/api/v1/vm/vnc/{env_id}"
        else:
            # Fallback to direct Proxmox VNC if no IP is set
            # This connects directly to the Proxmox node
            vnc_host = settings.PVE_HOST
            vnc_port = port if port else (settings.VNC_BASE_PORT + env.vmid)
            ws_url = f"ws://{vnc_host}:{vnc_port}"

        # Update last accessed
        env.last_accessed = func.now()
        db.commit()

        return {
            "connection_type": "vnc",
            "ticket": ticket,
            "wsUrl": ws_url,
            "port": port,
            "vmid": env.vmid,
            "node": env.node,
            "vm_type": env.vm_type,
            "ip_address": env.ip_address
        }

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting console config: {e}")
        raise HTTPException(status_code=500, detail=f"Failed to get console configuration: {str(e)}")

@router.websocket("/vnc/{env_id}")
async def vnc_websocket_proxy(websocket: WebSocket, env_id: int, db: Session = Depends(get_db)):
    """WebSocket proxy endpoint for VNC connections to VMs"""
    await websocket.accept()

    proxmox_ws = None
    try:
        # Get token from query params or cookie
        token = websocket.query_params.get("token") or websocket.cookies.get("access_token")

        if not token:
            await websocket.close(code=1008, reason="Authentication required")
            db.close()  # Close DB connection
            return

        # Authenticate user
        try:
            decoded = jwt.decode(token, options={"verify_signature": False})
            username = decoded.get("preferred_username")
            if not username:
                await websocket.close(code=1008, reason="Invalid token")
                db.close()  # Close DB connection
                return

            user = db.query(User).filter(User.username == username).first()
            if not user:
                await websocket.close(code=1008, reason="User not found")
                db.close()  # Close DB connection
                return
        except Exception as e:
            logger.error(f"WebSocket auth error: {e}")
            await websocket.close(code=1008, reason="Authentication failed")
            db.close()  # Close DB connection
            return

        # Get environment
        env = db.query(Environment).filter(
            Environment.id == env_id,
            Environment.student_id == user.id
        ).first()

        if not env:
            await websocket.close(code=1008, reason="Environment not found")
            db.close()  # Close DB connection
            return

        # Extract all needed data before closing DB session
        env_node = env.node
        env_vmid = env.vmid
        env_vm_type = env.vm_type
        env_ip_address = env.ip_address

        # Close database session immediately - don't hold it during VNC session
        db.close()
        logger.info(f"Database session closed for VNC connection to environment {env_id}")

        # Determine if this is a standalone machine or Proxmox-managed
        is_standalone = env_node and env_node.lower() in ['standalone', 'direct', 'none']
        vnc_target_url = None
        ticket = None
        port = settings.VNC_BASE_PORT

        if is_standalone:
            # Standalone machine - connect directly to VNC server
            if not env_ip_address:
                await websocket.close(code=1011, reason="Standalone VM must have IP address configured")
                return

            vnc_target_url = f"ws://{env_ip_address}:{port}"
            logger.info(f"Connecting to standalone VNC: {vnc_target_url}")

        else:
            # Proxmox-managed VM/Container
            # Ensure we have node info
            if not env_node:
                env_node = find_vm_node(env_vmid, env_vm_type)
                if not env_node:
                    # Fallback to standalone mode if node not found
                    if env_ip_address:
                        logger.warning(f"VM node not found, falling back to direct VNC connection")
                        vnc_target_url = f"ws://{env_ip_address}:{settings.VNC_BASE_PORT}"
                        is_standalone = True
                    else:
                        await websocket.close(code=1011, reason="VM node not found and no IP address")
                        return

            if not is_standalone:
                # Get VNC ticket and port from Proxmox
                node = proxmox_conn.api.nodes(env_node)

                try:
                    if env_vm_type == "lxc":
                        ticket_data = node.lxc(env_vmid).vncproxy.post()
                    else:
                        ticket_data = node.qemu(env_vmid).vncproxy.post()

                    ticket = ticket_data.get('ticket')
                    port = ticket_data.get('port')

                    # Proxmox VNC websocket format: ws://proxmox_host:port/?vncticket=ticket
                    vnc_target_url = f"ws://{settings.PVE_HOST}:{port}/?vncticket={ticket}"
                    logger.info(f"Connecting to Proxmox VNC: {vnc_target_url}")

                except Exception as e:
                    logger.error(f"Failed to get VNC ticket from Proxmox: {e}")
                    # Try fallback to direct connection
                    if env_ip_address:
                        logger.warning(f"Falling back to direct VNC connection")
                        vnc_target_url = f"ws://{env_ip_address}:{settings.VNC_BASE_PORT}"
                        is_standalone = True
                    else:
                        await websocket.close(code=1011, reason="Failed to connect to VM console")
                        return

        try:
            # Connect to the VNC websocket (either Proxmox or standalone)
            proxmox_ws = await websockets.connect(vnc_target_url, ssl=None)

            # Create bidirectional proxy tasks
            async def forward_to_vnc():
                """Forward messages from client to VNC server"""
                try:
                    while True:
                        data = await websocket.receive_bytes()
                        await proxmox_ws.send(data)
                except WebSocketDisconnect:
                    logger.info("Client disconnected")
                except Exception as e:
                    logger.error(f"Error forwarding to VNC server: {e}")
                finally:
                    if proxmox_ws:
                        await proxmox_ws.close()

            async def forward_to_client():
                """Forward messages from VNC server to client"""
                try:
                    async for message in proxmox_ws:
                        if isinstance(message, bytes):
                            await websocket.send_bytes(message)
                        else:
                            await websocket.send_text(message)
                except Exception as e:
                    logger.error(f"Error forwarding to client: {e}")
                finally:
                    try:
                        await websocket.close()
                    except:
                        pass

            # Run both forwarding tasks concurrently
            await asyncio.gather(
                forward_to_vnc(),
                forward_to_client(),
                return_exceptions=True
            )

        except Exception as e:
            logger.error(f"WebSocket proxy error: {e}")
            await websocket.close(code=1011, reason=f"Proxy error: {str(e)}")

    except Exception as e:
        logger.error(f"VNC WebSocket error: {e}")
        try:
            await websocket.close(code=1011, reason="Internal error")
        except:
            pass
    finally:
        # Ensure database connection is always closed
        try:
            db.close()
        except:
            pass

        if proxmox_ws:
            try:
                await proxmox_ws.close()
            except:
                pass