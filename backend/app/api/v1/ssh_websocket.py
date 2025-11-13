"""
SSH WebSocket proxy for connecting to VMs/containers via SSH
Uses paramiko for SSH connections and WebSocket for browser communication
"""

from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.database.models import Environment
import paramiko
import asyncio
import logging
import struct
import json

router = APIRouter()
logger = logging.getLogger(__name__)

class SSHWebSocketProxy:
    """Handles SSH connection through WebSocket"""

    def __init__(self, websocket: WebSocket, env: Environment):
        self.websocket = websocket
        self.env = env
        self.ssh_client = None
        self.ssh_channel = None
        self.running = False

    async def connect_ssh(self):
        """Establish SSH connection to the target"""
        try:
            self.ssh_client = paramiko.SSHClient()
            self.ssh_client.set_missing_host_key_policy(paramiko.AutoAddPolicy())

            # Connect to SSH
            logger.info(f"Connecting to SSH: {self.env.ip_address}:{self.env.ssh_port}")

            self.ssh_client.connect(
                hostname=self.env.ip_address,
                port=self.env.ssh_port or 22,
                username=self.env.ssh_username or 'root',
                password=self.env.ssh_password,
                timeout=10,
                allow_agent=False,
                look_for_keys=False
            )

            # Open interactive shell channel
            self.ssh_channel = self.ssh_client.invoke_shell(
                term='xterm-256color',
                width=80,
                height=24
            )

            # Set channel to non-blocking
            self.ssh_channel.settimeout(0.1)

            logger.info("SSH connection established successfully")
            return True

        except paramiko.AuthenticationException:
            logger.error("SSH authentication failed")
            await self.websocket.send_text(json.dumps({
                'type': 'error',
                'message': 'Authentication failed. Check SSH credentials.'
            }))
            return False
        except paramiko.SSHException as e:
            logger.error(f"SSH connection error: {e}")
            await self.websocket.send_text(json.dumps({
                'type': 'error',
                'message': f'SSH connection failed: {str(e)}'
            }))
            return False
        except Exception as e:
            logger.error(f"Unexpected error connecting to SSH: {e}")
            await self.websocket.send_text(json.dumps({
                'type': 'error',
                'message': f'Connection failed: {str(e)}'
            }))
            return False

    async def ssh_to_websocket(self):
        """Forward data from SSH to WebSocket"""
        try:
            while self.running and self.ssh_channel:
                if self.ssh_channel.recv_ready():
                    data = self.ssh_channel.recv(4096)
                    if data:
                        # Send data to WebSocket as text
                        await self.websocket.send_text(json.dumps({
                            'type': 'data',
                            'data': data.decode('utf-8', errors='replace')
                        }))
                else:
                    await asyncio.sleep(0.01)
        except Exception as e:
            logger.error(f"Error in SSH->WebSocket forwarding: {e}")
            self.running = False

    async def websocket_to_ssh(self):
        """Forward data from WebSocket to SSH"""
        try:
            while self.running:
                data = await self.websocket.receive_text()

                # Parse message
                try:
                    message = json.loads(data)
                    msg_type = message.get('type')

                    if msg_type == 'data':
                        # Send input to SSH
                        input_data = message.get('data', '')
                        if self.ssh_channel:
                            self.ssh_channel.send(input_data)

                    elif msg_type == 'resize':
                        # Resize terminal
                        cols = message.get('cols', 80)
                        rows = message.get('rows', 24)
                        if self.ssh_channel:
                            self.ssh_channel.resize_pty(width=cols, height=rows)
                            logger.debug(f"Resized terminal to {cols}x{rows}")

                except json.JSONDecodeError:
                    logger.warning(f"Received invalid JSON: {data}")
                except Exception as e:
                    logger.error(f"Error handling WebSocket message: {e}")

        except WebSocketDisconnect:
            logger.info("WebSocket disconnected")
            self.running = False
        except Exception as e:
            logger.error(f"Error in WebSocket->SSH forwarding: {e}")
            self.running = False

    async def start(self):
        """Start the SSH WebSocket proxy"""
        self.running = True

        # Connect to SSH
        if not await self.connect_ssh():
            return

        # Send connection success message
        await self.websocket.send_text(json.dumps({
            'type': 'connected',
            'message': f'Connected to {self.env.instance_name}'
        }))

        # Start bidirectional forwarding
        try:
            await asyncio.gather(
                self.ssh_to_websocket(),
                self.websocket_to_ssh()
            )
        finally:
            self.cleanup()

    def cleanup(self):
        """Clean up SSH connection"""
        self.running = False
        if self.ssh_channel:
            try:
                self.ssh_channel.close()
            except:
                pass
        if self.ssh_client:
            try:
                self.ssh_client.close()
            except:
                pass
        logger.info("SSH connection cleaned up")


@router.websocket("/vm/ssh/{env_id}")
async def ssh_websocket_endpoint(
    websocket: WebSocket,
    env_id: int,
    db: Session = Depends(get_db)
):
    """
    WebSocket endpoint for SSH connections to VMs/containers

    The client sends messages in JSON format:
    {
        "type": "data",
        "data": "command or input"
    }
    or
    {
        "type": "resize",
        "cols": 120,
        "rows": 30
    }

    The server sends messages in JSON format:
    {
        "type": "data",
        "data": "output from SSH"
    }
    or
    {
        "type": "error",
        "message": "error description"
    }
    """
    await websocket.accept()

    env = None
    try:
        # Get environment from database and immediately close the session
        # IMPORTANT: Don't hold the DB connection during long-running SSH session
        env = db.query(Environment).filter(Environment.id == env_id).first()

        if not env:
            await websocket.send_text(json.dumps({
                'type': 'error',
                'message': 'Environment not found'
            }))
            await websocket.close()
            db.close()  # Close DB connection before returning
            return

        # Check if environment has SSH configuration
        if not env.ip_address:
            await websocket.send_text(json.dumps({
                'type': 'error',
                'message': 'No IP address configured for this environment'
            }))
            await websocket.close()
            db.close()  # Close DB connection before returning
            return

        if not env.ssh_username:
            await websocket.send_text(json.dumps({
                'type': 'error',
                'message': 'No SSH username configured for this environment'
            }))
            await websocket.close()
            db.close()  # Close DB connection before returning
            return

        # Extract environment details we need (before closing DB session)
        # This ensures we don't access lazy-loaded relationships after closing
        env_data = Environment(
            id=env.id,
            instance_name=env.instance_name,
            ip_address=env.ip_address,
            ssh_port=env.ssh_port,
            ssh_username=env.ssh_username,
            ssh_password=env.ssh_password
        )

        # Close the database session immediately - don't hold it during SSH session
        db.close()
        logger.info(f"Database session closed for environment {env_id}")

        # Create and start SSH proxy with the extracted data
        proxy = SSHWebSocketProxy(websocket, env_data)
        await proxy.start()

    except WebSocketDisconnect:
        logger.info(f"WebSocket disconnected for environment {env_id}")
    except Exception as e:
        logger.error(f"Error in SSH WebSocket endpoint: {e}")
        try:
            await websocket.send_text(json.dumps({
                'type': 'error',
                'message': f'Internal server error: {str(e)}'
            }))
        except:
            pass
    finally:
        # Ensure database connection is always closed
        try:
            db.close()
        except:
            pass

        try:
            await websocket.close()
        except:
            pass
