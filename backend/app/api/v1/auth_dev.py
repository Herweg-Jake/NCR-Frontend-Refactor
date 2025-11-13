"""
Development-only authentication endpoint
Uses simple database authentication instead of Keycloak
"""

from fastapi import APIRouter, HTTPException, status, Response, Request, Depends
from sqlalchemy.orm import Session
from datetime import datetime, timedelta
import jwt
import logging
import traceback
from app.database import get_db
from app.database.models import User
from app.config import settings
from app.core.csrf import csrf_protection

# Configure logging
logging.basicConfig(level=logging.DEBUG)
logger = logging.getLogger(__name__)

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
        logger.info("=== Login attempt started ===")
        user_data = await request.json()
        username = user_data.get("username")
        password = user_data.get("password")
        logger.info(f"Login attempt for username: {username}")

        if not username or not password:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Username and password are required",
            )

        # Check user in database
        logger.debug("Querying database for user...")
        db_user = db.query(User).filter(User.username == username).first()
        logger.debug(f"User found: {db_user is not None}")

        if not db_user:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid username or password",
            )

        # For dev mode, check if password matches username (simple check)
        # In production, this would verify against Keycloak
        logger.debug("Checking password...")
        if password != db_user.password:  # Simple comparison for dev
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid username or password",
            )
        logger.debug("Password check passed")

        # Log user role information for debugging
        logger.debug(f"User role type: {type(db_user.role)}")
        logger.debug(f"User role value: {db_user.role}")
        logger.debug(f"User role repr: {repr(db_user.role)}")

        # Create JWT token
        logger.debug("Creating JWT token...")
        exp = datetime.utcnow() + timedelta(days=7)
        token_data = {
            "sub": str(db_user.id),
            "preferred_username": db_user.username,
            "email": db_user.email,
            "name": f"{db_user.first_name} {db_user.last_name}",
            "exp": exp
        }

        access_token = jwt.encode(token_data, SECRET_KEY, algorithm=ALGORITHM)
        logger.debug("JWT token created successfully")

        max_age = 7 * 24 * 60 * 60  # 7 days
        expires = exp.strftime("%a, %d %b %Y %H:%M:%S GMT")

        # Set HttpOnly cookie for secure session
        logger.debug("Setting cookies...")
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

        # Set CSRF tokens using standard csrf_protection names
        logger.debug("Generating CSRF token...")
        csrf_cookie_value, csrf_header_value = csrf_protection.generate_token()
        logger.debug(f"CSRF tokens generated - cookie: {csrf_cookie_value[:20]}..., header: {csrf_header_value[:20]}...")

        # HttpOnly cookie with full token data (for backend validation)
        response.set_cookie(
            key=csrf_protection.cookie_name,  # "csrf_cookie"
            value=csrf_cookie_value,
            httponly=True,
            secure=False,
            samesite="lax",
            max_age=max_age
        )

        # Readable cookie with just the token for JS (to send in X-CSRF-Token header)
        response.set_cookie(
            key=csrf_protection.token_name,  # "csrf_token"
            value=csrf_header_value,
            httponly=False,
            secure=False,
            samesite="lax",
            max_age=max_age
        )

        # Prepare response data
        logger.debug("Preparing response...")

        # Handle role serialization carefully
        try:
            if hasattr(db_user.role, 'value'):
                role_value = db_user.role.value.lower()  # Convert to lowercase for frontend
                logger.debug(f"Role has .value attribute: {role_value}")
            else:
                role_value = str(db_user.role).lower()
                logger.debug(f"Role converted to string: {role_value}")
        except Exception as role_err:
            logger.error(f"Error processing role: {role_err}")
            logger.error(traceback.format_exc())
            role_value = "student"  # fallback

        response_data = {
            "message": "Login successful",
            "access_token": access_token,
            "refresh_token": access_token,  # For dev, use same token
            "user": {
                "username": db_user.username,
                "email": db_user.email,
                "name": f"{db_user.first_name} {db_user.last_name}",
                "role": role_value
            }
        }

        logger.info(f"Login successful for user: {username}")
        logger.debug(f"Response data: {response_data}")
        return response_data

    except HTTPException as http_exc:
        logger.warning(f"HTTP Exception during login: {http_exc.detail}")
        raise
    except Exception as e:
        logger.error(f"UNEXPECTED ERROR during login: {str(e)}")
        logger.error(f"Error type: {type(e).__name__}")
        logger.error(f"Full traceback:\n{traceback.format_exc()}")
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
    response.delete_cookie(csrf_protection.cookie_name)  # "csrf_cookie"
    response.delete_cookie(csrf_protection.token_name)  # "csrf_token"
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

        # Convert role to lowercase for frontend consistency
        role_value = db_user.role.value.lower() if hasattr(db_user.role, 'value') else str(db_user.role).lower()

        return {
            "username": db_user.username,
            "email": db_user.email,
            "name": f"{db_user.first_name} {db_user.last_name}",
            "role": role_value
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
