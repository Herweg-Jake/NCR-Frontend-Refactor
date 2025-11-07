from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Depends, Cookie, Query
from sqlalchemy.orm import Session
from typing import Optional
import jwt
import logging
import json

from app.database import get_db
from app.database.models import User
from app.core.websocket_manager import manager
from app.core.csrf import csrf_protection

router = APIRouter()
logger = logging.getLogger(__name__)

async def get_user_from_token(token: str, db: Session) -> Optional[User]:
    """Extract user from JWT token"""
    try:
        decoded = jwt.decode(token, options={"verify_signature": False})
        username = decoded.get("preferred_username")
        if not username:
            return None
        
        return db.query(User).filter(User.username == username).first()
    except Exception as e:
        logger.error(f"Token decode error: {e}")
        return None

@router.websocket("/ws")
async def websocket_endpoint(
    websocket: WebSocket,
    db: Session = Depends(get_db),
    token: Optional[str] = Query(None)  # Allow token in query params for WebSocket
):
    """WebSocket endpoint for real-time VM status updates"""
    
    # For WebSocket, we can accept token in query params as alternative
    # since WebSocket doesn't support custom headers easily
    access_token = None
    
    if token:
        # Token provided in query params (for WebSocket clients that can't send cookies)
        access_token = token
    else:
        # Try to get token from cookie in the WebSocket headers
        cookie_header = websocket.headers.get("cookie", "")
        
        # Parse cookies to find access_token
        for cookie in cookie_header.split(";"):
            cookie = cookie.strip()
            if cookie.startswith("access_token="):
                access_token = cookie.split("=", 1)[1]
                break
    
    if not access_token:
        logger.warning("No access token found in WebSocket connection")
        await websocket.close(code=1008, reason="Authentication required")
        return
    
    user = await get_user_from_token(access_token, db)
    
    if not user:
        await websocket.close(code=1008, reason="Authentication failed")
        return
    
    # Initialize Redis if needed
    await manager.init_redis()
    
    # Accept connection and add to manager (manager will accept the connection)
    await manager.connect(websocket, user.id)
    
    try:
        # Keep connection alive and handle incoming messages
        while True:
            # Wait for any message from client (like ping/pong)
            data = await websocket.receive_json()
            
            # Handle different message types
            if data.get("type") == "ping":
                await websocket.send_json({"type": "pong"})
            elif data.get("type") == "refresh":
                # Client requests immediate status update
                # The background worker will handle this
                pass
            elif data.get("type") == "subscribe":
                # Handle subscription to specific resources
                resource = data.get("resource")
                if resource == "course" and user.role == "instructor":
                    # Subscribe to course updates for instructors
                    course_id = data.get("course_id")
                    if course_id:
                        # Additional subscription logic here
                        await websocket.send_json({
                            "type": "subscribed",
                            "resource": "course",
                            "id": course_id
                        })
                
    except WebSocketDisconnect:
        await manager.disconnect(websocket, user.id)
        logger.info(f"WebSocket disconnected for user {user.id}")
    except Exception as e:
        logger.error(f"WebSocket error for user {user.id}: {e}")
        await manager.disconnect(websocket, user.id)