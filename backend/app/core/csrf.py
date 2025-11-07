from fastapi import Request, HTTPException, status
from fastapi.security import HTTPBearer
import secrets
import hashlib
import hmac
from datetime import datetime, timedelta
from typing import Optional

class CSRFProtection:
    """Implements secure double cookie pattern for CSRF protection"""
    
    def __init__(self, secret_key: str):
        self.secret_key = secret_key.encode()
        self.token_name = "csrf_token"
        self.header_name = "X-CSRF-Token"
        self.cookie_name = "csrf_cookie"
        
    def generate_token(self) -> tuple[str, str]:
        """Generate CSRF token pair (cookie_value, header_value)"""
        # Generate random token
        token = secrets.token_urlsafe(32)
        
        # Create timestamp
        timestamp = str(int(datetime.utcnow().timestamp()))
        
        # Create signature using HMAC
        message = f"{token}:{timestamp}".encode()
        signature = hmac.new(self.secret_key, message, hashlib.sha256).hexdigest()
        
        # Cookie value includes token, timestamp, and signature
        cookie_value = f"{token}:{timestamp}:{signature}"
        
        # Header value is just the token (readable by JS)
        header_value = token
        
        return cookie_value, header_value
    
    def validate_token(self, cookie_value: Optional[str], header_value: Optional[str]) -> bool:
        """Validate CSRF token pair"""
        if not cookie_value or not header_value:
            return False
            
        try:
            # Parse cookie value
            parts = cookie_value.split(":")
            if len(parts) != 3:
                return False
                
            token, timestamp, signature = parts
            
            # Check if header token matches cookie token
            if token != header_value:
                return False
            
            # Verify signature
            message = f"{token}:{timestamp}".encode()
            expected_signature = hmac.new(self.secret_key, message, hashlib.sha256).hexdigest()
            
            if not hmac.compare_digest(signature, expected_signature):
                return False
            
            # Check timestamp (24 hour validity)
            token_time = datetime.fromtimestamp(int(timestamp))
            if datetime.utcnow() - token_time > timedelta(hours=24):
                return False
                
            return True
            
        except Exception:
            return False

from app.config import settings

# Global instance
csrf_protection = CSRFProtection(secret_key=settings.SECRET_KEY)

def verify_csrf_token(request: Request):
    """Dependency to verify CSRF token"""
    # Skip CSRF for safe methods
    if request.method in ["GET", "HEAD", "OPTIONS"]:
        return
        
    # Get tokens
    cookie_token = request.cookies.get(csrf_protection.cookie_name)
    header_token = request.headers.get(csrf_protection.header_name)
    
    # Validate
    if not csrf_protection.validate_token(cookie_token, header_token):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="CSRF validation failed"
        )