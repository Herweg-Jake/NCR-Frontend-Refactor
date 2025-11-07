import redis
import json
from app.config import settings

# Initialize Redis client with connection pooling
redis_pool = redis.ConnectionPool(
    host=settings.REDIS_HOST,
    port=settings.REDIS_PORT,
    db=0,
    decode_responses=True,
    max_connections=50
)

redis_client = redis.Redis(connection_pool=redis_pool)

class RedisCache:
    """Simple Redis cache wrapper with JSON serialization"""
    
    @staticmethod
    def get(key: str):
        """Get value from cache, returns None if not found"""
        value = redis_client.get(key)
        if value:
            try:
                return json.loads(value)
            except:
                return value
        return None
    
    @staticmethod
    def set(key: str, value, expire: int = 300):
        """Set value in cache with optional expiration (default 5 minutes)"""
        if isinstance(value, (dict, list)):
            value = json.dumps(value)
        redis_client.setex(key, expire, value)
    
    @staticmethod
    def delete(key: str):
        """Delete key from cache"""
        redis_client.delete(key)
    
    @staticmethod
    def publish(channel: str, message: dict):
        """Publish message to Redis channel"""
        redis_client.publish(channel, json.dumps(message))