"""
NCR Platform - Production Backend
This is the real backend with database, Proxmox, and authentication integration
"""

from contextlib import asynccontextmanager
from typing import AsyncGenerator

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

# Import all API routers
from app.api.v1 import (
    auth, auth_dev, vm, vm_operations, instructor_vm, admin,
    websocket, ssh_websocket, assignments, monitoring, email, files, webhooks
)
from app.config import settings
from app.database import engine, Base
from app.core.rate_limiting import RateLimitMiddleware
from app.core.security_headers import SecurityHeadersMiddleware
from app.core.request_limits import RequestSizeLimitMiddleware

@asynccontextmanager
async def lifespan(_application: FastAPI) -> AsyncGenerator:
    # Startup
    print("🚀 Starting NCR Backend...")
    print(f"   Environment: {settings.ENVIRONMENT}")
    print(f"   Database: {settings.SQLALCHEMY_DATABASE_URI.split('@')[1] if '@' in settings.SQLALCHEMY_DATABASE_URI else 'configured'}")
    print(f"   Proxmox: {settings.PVE_HOST}")
    print(f"   Redis: {settings.REDIS_HOST}:{settings.REDIS_PORT}")

    # Create tables if they don't exist (optional, better to use alembic)
    # Base.metadata.create_all(bind=engine)

    yield

    # Shutdown
    print("🛑 Shutting down NCR Backend...")


# API Documentation metadata
API_DESCRIPTION = """
## Nevada Cyber Range (NCR) API

The NCR API provides endpoints for managing virtual lab environments for cybersecurity education.

### Features

* **Authentication** - Keycloak-based SSO with JWT tokens
* **Virtual Machines** - Start, stop, restart VMs and access consoles (VNC/SSH)
* **Assignments** - Create, submit, and grade lab assignments
* **Monitoring** - System metrics, alerts, and health checks
* **Admin** - User, course, and environment management

### Authentication

Most endpoints require authentication via HTTP-only cookies. Use the `/api/v1/auth/login` endpoint
to authenticate and receive session cookies.

### Rate Limiting

API requests are rate-limited to prevent abuse:
- 100 requests per minute per client
- 1000 requests per hour per client

Rate limit headers are included in responses:
- `X-RateLimit-Limit`: Maximum requests allowed
- `X-RateLimit-Remaining`: Requests remaining in window
- `X-RateLimit-Reset`: Seconds until rate limit resets
"""

# Create FastAPI app
app = FastAPI(
    title="Nevada Cyber Range API",
    description=API_DESCRIPTION,
    version="2.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_tags=[
        {"name": "Authentication", "description": "Login, logout, and session management"},
        {"name": "Virtual Machines", "description": "VM listing and information"},
        {"name": "VM Operations", "description": "Start, stop, restart VMs and console access"},
        {"name": "Assignments", "description": "Assignment CRUD and submissions"},
        {"name": "Monitoring", "description": "System metrics and alerts"},
        {"name": "Admin", "description": "Administrative operations (requires admin role)"},
        {"name": "Instructor", "description": "Instructor-specific VM management"},
        {"name": "WebSocket", "description": "Real-time WebSocket connections"},
        {"name": "SSH WebSocket", "description": "SSH terminal WebSocket connections"},
        {"name": "Email", "description": "Email notifications and preferences"},
        {"name": "Files", "description": "File upload, download, and management"},
        {"name": "Webhooks", "description": "Webhook endpoint management and delivery"},
    ],
    contact={
        "name": "NCR Platform",
        "url": "https://github.com/Herweg-Jake/NCR-Frontend-Refactor",
    },
    license_info={
        "name": "MIT",
    },
    lifespan=lifespan,
)

# Configure CORS - use settings.CORS_ORIGINS, add common dev URLs only in development
cors_origins = list(settings.CORS_ORIGINS) if isinstance(settings.CORS_ORIGINS, list) else [settings.CORS_ORIGINS]
if settings.FRONTEND_URL not in cors_origins:
    cors_origins.append(settings.FRONTEND_URL)

# In development mode, add common localhost URLs for convenience
if settings.ENVIRONMENT.lower() in ("development", "local"):
    dev_origins = ["http://localhost:3000", "http://localhost:5173"]
    for origin in dev_origins:
        if origin not in cors_origins:
            cors_origins.append(origin)

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Add request size limiting middleware (Phase 4 Security - runs first)
app.add_middleware(RequestSizeLimitMiddleware)

# Add security headers middleware (Phase 4 Security)
app.add_middleware(SecurityHeadersMiddleware)

# Add rate limiting middleware (Phase 2 Security)
app.add_middleware(RateLimitMiddleware, requests_per_minute=100, requests_per_hour=1000)


# Health check endpoint
@app.get("/health")
async def healthcheck():
    return {"status": "ok", "environment": settings.ENVIRONMENT}


# Include API routers
# Auth endpoints
app.include_router(auth.router, prefix="/api/v1/auth", tags=["Authentication"])

# Only include dev auth endpoint in development mode (security: bypasses Keycloak)
# Accept both "development" and "local" as valid development environments
if settings.ENVIRONMENT.lower() in ("development", "local"):
    app.include_router(auth_dev.router, prefix="/api/v1/auth", tags=["Authentication (Dev)"])

# VM endpoints
app.include_router(vm.router, prefix="/api/v1/vm", tags=["Virtual Machines"])
app.include_router(vm_operations.router, prefix="/api/v1/vm", tags=["VM Operations"])

# Instructor endpoints
app.include_router(instructor_vm.router, prefix="/api/v1/instructor", tags=["Instructor"])

# Admin endpoints
app.include_router(admin.router, prefix="/api/v1/admin", tags=["Admin"])

# WebSocket endpoints
app.include_router(websocket.router, prefix="/api/v1", tags=["WebSocket"])
app.include_router(ssh_websocket.router, prefix="/api/v1", tags=["SSH WebSocket"])

# Phase 2: Assignment Management
app.include_router(assignments.router, prefix="/api/v1", tags=["Assignments"])

# Phase 2: Monitoring and Metrics
app.include_router(monitoring.router, prefix="/api/v1/monitoring", tags=["Monitoring"])

# Email Notifications
app.include_router(email.router, prefix="/api/v1", tags=["Email"])

# File Storage
app.include_router(files.router, prefix="/api/v1", tags=["Files"])

# Webhooks
app.include_router(webhooks.router, prefix="/api/v1", tags=["Webhooks"])


# Root endpoint
@app.get("/")
async def root():
    return {
        "message": "Nevada Cyber Range API",
        "version": "2.0.0",
        "docs": "/docs",
        "environment": settings.ENVIRONMENT,
        "endpoints": {
            "health": "/health",
            "docs": "/docs",
            "auth": "/api/v1/auth",
            "vms": "/api/v1/vm",
            "assignments": "/api/v1/assignments",
            "monitoring": "/api/v1/monitoring",
            "email": "/api/v1/email",
            "files": "/api/v1/files",
            "webhooks": "/api/v1/webhooks",
            "websocket": "/api/v1/ws"
        },
        "phase": "2"
    }


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "app_main:app",
        host="0.0.0.0",
        port=8000,
        reload=True,
    )
