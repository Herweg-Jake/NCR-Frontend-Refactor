from fastapi import APIRouter, HTTPException, status, Response, Request
import httpx
import json
import jwt
from datetime import datetime, timedelta
from app.config import settings
from app.database import get_db
from app.database.models import User, UserRole
from sqlalchemy.orm import Session
from fastapi import Depends
from app.core.csrf import csrf_protection

router = APIRouter()

# keycloak configuration
KEYCLOAK_URL = settings.KEYCLOAK_URL
REALM = settings.KEYCLOAK_REALM
CLIENT_ID = settings.KEYCLOAK_CLIENT_ID
CLIENT_SECRET = settings.KEYCLOAK_CLIENT_SECRET

@router.post("/login")
async def login(request: Request, response: Response, db: Session = Depends(get_db)):
    try:
        user_data = await request.json()
        username = user_data.get("username")
        password = user_data.get("password")
        
        if not username or not password:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Username and password are required",
            )
        
        # keycloak token endpoint
        data = {
            "grant_type": "password",
            "client_id": CLIENT_ID,
            "client_secret": CLIENT_SECRET,
            "username": username,
            "password": password,
        }
        
        async with httpx.AsyncClient() as client:
            keycloak_response = await client.post(
                f"{KEYCLOAK_URL}/realms/{REALM}/protocol/openid-connect/token",
                data=data,
                headers={"Content-Type": "application/x-www-form-urlencoded"}
            )
            
            if keycloak_response.status_code != 200:
                error_detail = "Invalid credentials"
                try:
                    error_data = keycloak_response.json()
                    error_detail = f"{error_data.get('error_description')}"
                except:
                    pass
                
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail=error_detail,
                )
                
            token_data = keycloak_response.json()
            
            try:
                decoded_token = jwt.decode(token_data["access_token"], options={"verify_signature": False})
                user_info = {
                    "sub": decoded_token.get("sub"),
                    "preferred_username": decoded_token.get("preferred_username"),
                    "email": decoded_token.get("email", ""),
                    "name": decoded_token.get("name", decoded_token.get("preferred_username", "")),
                }
                
                # Check if user exists in our database to get role
                db_user = db.query(User).filter(User.username == user_info["preferred_username"]).first()
                user_role = None
                
                if db_user:
                    user_role = db_user.role
                
                max_age = 7 * 24 * 60 * 60
                expires = datetime.utcnow() + timedelta(seconds=max_age)
                
                # Set HttpOnly cookie for secure session
                response.set_cookie(
                    key="access_token",
                    value=token_data["access_token"],
                    httponly=True,
                    secure=False, # accept http for testing
                    samesite="lax",
                    max_age=max_age,
                    expires=expires.strftime("%a, %d %b %Y %H:%M:%S GMT")
                )
                
                # Set a separate non-HttpOnly cookie for WebSocket connections
                # This contains only the token needed for WebSocket auth
                response.set_cookie(
                    key="ws_token",
                    value=token_data["access_token"],
                    httponly=False,  # JavaScript readable for WebSocket
                    secure=False,    # Set to True in production
                    samesite="lax",
                    max_age=max_age,
                    expires=expires.strftime("%a, %d %b %Y %H:%M:%S GMT")
                )
                
                # Set CSRF cookies
                csrf_cookie, csrf_header = csrf_protection.generate_token()
                
                # HttpOnly cookie with full token data
                response.set_cookie(
                    key=csrf_protection.cookie_name,
                    value=csrf_cookie,
                    httponly=True,
                    secure=False,  # Set to True in production with HTTPS
                    samesite="lax",
                    max_age=max_age,
                    expires=expires.strftime("%a, %d %b %Y %H:%M:%S GMT")
                )
                
                # Readable cookie with just the token for JS
                response.set_cookie(
                    key=csrf_protection.token_name,
                    value=csrf_header,
                    httponly=False,  # JavaScript readable
                    secure=False,  # Set to True in production
                    samesite="lax",
                    max_age=max_age,
                    expires=expires.strftime("%a, %d %b %Y %H:%M:%S GMT")
                )
                
                return {
                    "success": True,
                    "user": {
                        "id": user_info["sub"],
                        "username": user_info["preferred_username"],
                        "email": user_info.get("email", ""),
                        "name": user_info.get("name", user_info.get("preferred_username", "")),
                        "role": user_role
                    }
                }
            except Exception as e:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail=f"Token processing error: {str(e)}",
                )
            
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Login error: {str(e)}",
        )

@router.get("/me")
async def get_current_user(request: Request, db: Session = Depends(get_db)):
    token = request.cookies.get("access_token")
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated"
        )
    
    try:
        decoded_token = jwt.decode(token, options={"verify_signature": False})
        username = decoded_token.get("preferred_username")
        
        if not username:
            raise HTTPException(status_code=401, detail="Username not found in token")
        
        db_user = db.query(User).filter(User.username == username).first()
        if not db_user:
            raise HTTPException(status_code=404, detail=f"User not found in database")
        
        return {
            "user": {
                "id": decoded_token.get("sub"),
                "username": username,
                "email": decoded_token.get("email", ""),
                "name": decoded_token.get("name", username),
                "role": db_user.role
            }
        }
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Authentication error: {str(e)}"
        )

@router.post("/logout")
async def logout(response: Response):
    response.delete_cookie(key="access_token")
    response.delete_cookie(key="ws_token")  # Also delete WebSocket token
    response.delete_cookie(key=csrf_protection.cookie_name)
    response.delete_cookie(key=csrf_protection.token_name)
    return {"success": True}