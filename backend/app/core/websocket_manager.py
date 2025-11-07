import json
import asyncio
import logging
from typing import Dict, Set
from fastapi import WebSocket, WebSocketDisconnect
import redis.asyncio as aioredis

from app.config import settings

logger = logging.getLogger(__name__)

class ConnectionManager:
    """Manages WebSocket connections and Redis subscriptions"""
    
    def __init__(self):
        self.active_connections: Dict[int, Set[WebSocket]] = {}  # user_id -> set of connections
        self.redis_pool = None
        self.pubsub_tasks: Dict[int, asyncio.Task] = {}  # user_id -> subscription task
    
    async def init_redis(self):
        """Initialize async Redis connection pool"""
        if not self.redis_pool:
            self.redis_pool = aioredis.ConnectionPool.from_url(
                f"redis://{settings.REDIS_HOST}:{settings.REDIS_PORT}",
                max_connections=100
            )
    
    async def connect(self, websocket: WebSocket, user_id: int):
        """Accept new WebSocket connection"""
        await websocket.accept()
        
        # Add to active connections
        if user_id not in self.active_connections:
            self.active_connections[user_id] = set()
            # Start Redis subscription for this user
            await self._start_redis_subscription(user_id)
        
        self.active_connections[user_id].add(websocket)
        logger.info(f"User {user_id} connected. Total connections: {len(self.active_connections[user_id])}")
    
    async def disconnect(self, websocket: WebSocket, user_id: int):
        """Remove WebSocket connection"""
        if user_id in self.active_connections:
            self.active_connections[user_id].discard(websocket)
            
            # If no more connections for this user, clean up
            if not self.active_connections[user_id]:
                del self.active_connections[user_id]
                # Cancel Redis subscription
                await self._stop_redis_subscription(user_id)
                
        logger.info(f"User {user_id} disconnected")
    
    async def send_personal_message(self, message: dict, user_id: int):
        """Send message to all connections for a specific user"""
        if user_id in self.active_connections:
            # Send to all of user's connections (could be multiple tabs)
            disconnected = set()
            
            for connection in self.active_connections[user_id]:
                try:
                    await connection.send_json(message)
                except Exception as e:
                    logger.error(f"Error sending to user {user_id}: {e}")
                    disconnected.add(connection)
            
            # Clean up disconnected connections
            for conn in disconnected:
                self.active_connections[user_id].discard(conn)
    
    async def _start_redis_subscription(self, user_id: int):
        """Start listening to Redis channels for a user"""
        async def subscribe_to_updates():
            redis = aioredis.Redis(connection_pool=self.redis_pool)
            pubsub = redis.pubsub()
            
            try:
                # Subscribe to user-specific VM updates
                channel = f"vm:updates:{user_id}"
                await pubsub.subscribe(channel)
                logger.info(f"Subscribed to Redis channel: {channel}")
                
                # Listen for messages
                async for message in pubsub.listen():
                    if message['type'] == 'message':
                        try:
                            data = json.loads(message['data'])
                            # Send update to all user's WebSocket connections
                            await self.send_personal_message({
                                'type': 'vm_status_update',
                                'data': data
                            }, user_id)
                        except Exception as e:
                            logger.error(f"Error processing Redis message: {e}")
                            
            except asyncio.CancelledError:
                await pubsub.unsubscribe(channel)
                await pubsub.close()
                await redis.close()
                logger.info(f"Unsubscribed from Redis channel: {channel}")
                raise
            except Exception as e:
                logger.error(f"Redis subscription error for user {user_id}: {e}")
            finally:
                await redis.close()
        
        # Create and store the subscription task
        task = asyncio.create_task(subscribe_to_updates())
        self.pubsub_tasks[user_id] = task
    
    async def _stop_redis_subscription(self, user_id: int):
        """Stop Redis subscription for a user"""
        if user_id in self.pubsub_tasks:
            task = self.pubsub_tasks[user_id]
            task.cancel()
            try:
                await task
            except asyncio.CancelledError:
                pass
            del self.pubsub_tasks[user_id]
    
    async def broadcast_to_course(self, message: dict, course_id: int, student_ids: list[int]):
        """Broadcast message to all students in a course"""
        for student_id in student_ids:
            await self.send_personal_message(message, student_id)

# Global connection manager instance
manager = ConnectionManager()