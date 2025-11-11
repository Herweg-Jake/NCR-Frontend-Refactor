"""
Development-only authentication endpoint
Uses simple database authentication instead of Keycloak
"""

from fastapi import APIRouter, HTTPException, status, Response, Request, Depends
from sqlalchemy.orm import Session
from datetime import datetime, timedelta
import jwt
from app.database import get_db
from app.database.models import User
from app.config import settings
from app.core.csrf import csrf_protection

router = APIRouter()

# Simple JWT encoding for dev mode (NOT FOR PRODUCTION!)
SECRET_KEY = settings.SECRET_KEY
ALGORITHM = "HS256"

@router.post("/login-dev")
async def login_dev(request: Request, response: Response, db: Session = Depends(get_db)):
    """
    Development login endpoint - bypasses Keycloak
    Only use this for testing/development!

    For production, use /login endpoint with Keycloak
    """
    try:
        user_data = await request.json()
        username = user_data.get("username")
        password = user_data.get("password")

        if not username or not password:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Username and password are required",
            )

        # Check user in database
        db_user = db.query(User).filter(User.username == username).first()

        if not db_user:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid username or password",
            )

        # For dev mode, check if password matches username (simple check)
        # In production, this would verify against Keycloak
        if password != db_user.password:  # Simple comparison for dev
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid username or password",
            )

        # Create JWT token
        exp = datetime.utcnow() + timedelta(days=7)
        token_data = {
            "sub": str(db_user.id),
            "preferred_username": db_user.username,
            "email": db_user.email,
            "name": f"{db_user.first_name} {db_user.last_name}",
            "exp": exp
        }

        access_token = jwt.encode(token_data, SECRET_KEY, algorithm=ALGORITHM)

        max_age = 7 * 24 * 60 * 60  # 7 days
        expires = exp.strftime("%a, %d %b %Y %H:%M:%S GMT")

        # Set HttpOnly cookie for secure session
        response.set_cookie(
            key="access_token",
            value=access_token,
            httponly=True,
            secure=False,  # HTTP for dev
            samesite="lax",
            max_age=max_age,
            expires=expires
        )

        # Set non-HttpOnly cookie for WebSocket
        response.set_cookie(
            key="ws_token",
            value=access_token,
            httponly=False,
            secure=False,
            samesite="lax",
            max_age=max_age,
            expires=expires
        )

        # Set CSRF tokens
        csrf_token = csrf_protection.generate_csrf_token()

        response.set_cookie(
            key="ncr-csrf-token-cookie",
            value=csrf_token,
            httponly=True,
            secure=False,
            samesite="lax",
            max_age=max_age
        )

        response.set_cookie(
            key="ncr-csrf-token",
            value=csrf_token,
            httponly=False,
            secure=False,
            samesite="lax",
            max_age=max_age
        )

        return {
            "message": "Login successful",
            "access_token": access_token,
            "refresh_token": access_token,  # For dev, use same token
            "user": {
                "username": db_user.username,
                "email": db_user.email,
                "name": f"{db_user.first_name} {db_user.last_name}",
                "role": db_user.role.value if hasattr(db_user.role, 'value') else str(db_user.role)
            }
        }

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Login failed: {str(e)}"
        )

@router.post("/refresh")
async def refresh_token(request: Request, response: Response, db: Session = Depends(get_db)):
    """Refresh access token"""
    # Get token from cookie or Authorization header
    token = request.cookies.get("access_token")
    if not token:
        auth_header = request.headers.get("authorization", "")
        if auth_header.startswith("Bearer "):
            token = auth_header[7:]

    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="No token provided"
        )

    try:
        # Decode token
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        username = payload.get("preferred_username")

        if not username:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid token"
            )

        # Get user from database
        db_user = db.query(User).filter(User.username == username).first()
        if not db_user:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="User not found"
            )

        # Create new token
        exp = datetime.utcnow() + timedelta(days=7)
        token_data = {
            "sub": str(db_user.id),
            "preferred_username": db_user.username,
            "email": db_user.email,
            "name": f"{db_user.first_name} {db_user.last_name}",
            "exp": exp
        }

        new_access_token = jwt.encode(token_data, SECRET_KEY, algorithm=ALGORITHM)

        max_age = 7 * 24 * 60 * 60  # 7 days
        expires = exp.strftime("%a, %d %b %Y %H:%M:%S GMT")

        # Update cookies
        response.set_cookie(
            key="access_token",
            value=new_access_token,
            httponly=True,
            secure=False,
            samesite="lax",
            max_age=max_age,
            expires=expires
        )

        response.set_cookie(
            key="ws_token",
            value=new_access_token,
            httponly=False,
            secure=False,
            samesite="lax",
            max_age=max_age,
            expires=expires
        )

        # Return tokens in response body for frontend
        return {
            "access_token": new_access_token,
            "refresh_token": new_access_token
        }

    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token expired"
        )
    except jwt.JWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token"
        )

@router.post("/logout")
async def logout(response: Response):
    """Logout endpoint - clears cookies"""
    response.delete_cookie("access_token")
    response.delete_cookie("ws_token")
    response.delete_cookie("ncr-csrf-token-cookie")
    response.delete_cookie("ncr-csrf-token")
    return {"message": "Logged out successfully"}

@router.get("/me")
async def get_current_user(request: Request, db: Session = Depends(get_db)):
    """Get current user info from token"""
    token = request.cookies.get("access_token")

    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated"
        )

    try:
        # Decode token
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        username = payload.get("preferred_username")

        if not username:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid token"
            )

        # Get user from database
        db_user = db.query(User).filter(User.username == username).first()

        if not db_user:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="User not found"
            )

        return {
            "username": db_user.username,
            "email": db_user.email,
            "name": f"{db_user.first_name} {db_user.last_name}",
            "role": db_user.role.value if hasattr(db_user.role, 'value') else str(db_user.role)
        }

    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token expired"
        )
    except jwt.JWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token"
        )
