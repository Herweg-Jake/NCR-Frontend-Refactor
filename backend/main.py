from contextlib import asynccontextmanager
from typing import AsyncGenerator, List, Dict, Any

from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel


@asynccontextmanager
async def lifespan(_application: FastAPI) -> AsyncGenerator:
    # Startup
    print("🚀 Starting NCR Backend (Mock Mode)...")
    yield
    # Shutdown
    print("🛑 Shutting down NCR Backend...")


# Create FastAPI app
app = FastAPI(
    title="Nevada Cyber Range API (Mock)",
    description="API for managing virtual machines - Mock Mode for Testing",
    version="1.0.0-mock",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

# Configure CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000", "*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Models
class VM(BaseModel):
    id: str
    name: str
    status: str
    environment: str
    cpu_cores: int
    memory_gb: int
    disk_gb: int
    vnc_port: int | None = None


class Environment(BaseModel):
    id: str
    name: str
    description: str


# Mock data
MOCK_VMS: List[Dict[str, Any]] = [
    {
        "id": "vm-001",
        "name": "Kali Linux Lab",
        "status": "stopped",
        "environment": "kali",
        "cpu_cores": 2,
        "memory_gb": 4,
        "disk_gb": 50,
        "vnc_port": None,
    },
    {
        "id": "vm-002",
        "name": "Windows Server",
        "status": "stopped",
        "environment": "windows",
        "cpu_cores": 4,
        "memory_gb": 8,
        "disk_gb": 100,
        "vnc_port": None,
    },
]

MOCK_ENVIRONMENTS: List[Dict[str, Any]] = [
    {
        "id": "kali",
        "name": "Kali Linux",
        "description": "Penetration testing and security auditing",
    },
    {
        "id": "windows",
        "name": "Windows Server",
        "description": "Windows Server environment for AD labs",
    },
    {
        "id": "ubuntu",
        "name": "Ubuntu Desktop",
        "description": "General purpose Ubuntu desktop environment",
    },
]


# Health check endpoint
@app.get("/health", tags=["Health"])
async def healthcheck() -> dict[str, str]:
    return {"status": "ok"}


# VM endpoints
@app.get("/api/v1/vm/list", tags=["Virtual Machines"])
async def list_vms() -> Dict[str, Any]:
    """List all VMs (mock data)"""
    return {
        "vms": MOCK_VMS,
        "total": len(MOCK_VMS),
    }


@app.get("/api/v1/vm/{vm_id}", tags=["Virtual Machines"])
async def get_vm(vm_id: str) -> Dict[str, Any]:
    """Get VM details (mock data)"""
    vm = next((v for v in MOCK_VMS if v["id"] == vm_id), None)
    if not vm:
        raise HTTPException(status_code=404, detail="VM not found")
    return vm


@app.post("/api/v1/vm/{vm_id}/start", tags=["Virtual Machines"])
async def start_vm(vm_id: str) -> Dict[str, str]:
    """Start a VM (mock)"""
    vm = next((v for v in MOCK_VMS if v["id"] == vm_id), None)
    if not vm:
        raise HTTPException(status_code=404, detail="VM not found")
    
    vm["status"] = "starting"
    return {"message": f"VM {vm_id} is starting", "status": "starting"}


@app.post("/api/v1/vm/{vm_id}/stop", tags=["Virtual Machines"])
async def stop_vm(vm_id: str) -> Dict[str, str]:
    """Stop a VM (mock)"""
    vm = next((v for v in MOCK_VMS if v["id"] == vm_id), None)
    if not vm:
        raise HTTPException(status_code=404, detail="VM not found")
    
    vm["status"] = "stopping"
    return {"message": f"VM {vm_id} is stopping", "status": "stopping"}


@app.get("/api/v1/vm/environments", tags=["Virtual Machines"])
async def list_environments() -> Dict[str, Any]:
    """List available VM environments (mock data)"""
    return {
        "environments": MOCK_ENVIRONMENTS,
        "total": len(MOCK_ENVIRONMENTS),
    }


# Auth endpoints (mock)
@app.post("/api/v1/auth/login", tags=["Authentication"])
async def login(credentials: Dict[str, str]) -> Dict[str, Any]:
    """Mock login endpoint"""
    return {
        "access_token": "mock-token-12345",
        "token_type": "bearer",
        "user": {
            "id": "user-001",
            "username": credentials.get("username", "demo"),
            "email": "demo@ncr.edu",
            "role": "student",
            "first_name": "Demo",
            "last_name": "User",
        },
    }


@app.post("/api/v1/auth/logout", tags=["Authentication"])
async def logout() -> Dict[str, str]:
    """Mock logout endpoint"""
    return {"message": "Logged out successfully"}


@app.get("/api/v1/auth/me", tags=["Authentication"])
async def get_current_user() -> Dict[str, Any]:
    """Mock current user endpoint"""
    return {
        "id": "user-001",
        "username": "demo",
        "email": "demo@ncr.edu",
        "role": "student",
        "first_name": "Demo",
        "last_name": "User",
    }


# WebSocket endpoint
class ConnectionManager:
    def __init__(self):
        self.active_connections: List[WebSocket] = []

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)
        print(f"✅ WebSocket client connected. Total: {len(self.active_connections)}")

    def disconnect(self, websocket: WebSocket):
        self.active_connections.remove(websocket)
        print(f"❌ WebSocket client disconnected. Total: {len(self.active_connections)}")

    async def broadcast(self, message: dict):
        for connection in self.active_connections:
            try:
                await connection.send_json(message)
            except Exception as e:
                print(f"Error broadcasting to client: {e}")


manager = ConnectionManager()


@app.websocket("/api/v1/ws")
async def websocket_endpoint(websocket: WebSocket):
    """WebSocket endpoint for real-time updates"""
    await manager.connect(websocket)
    
    # Send welcome message
    await websocket.send_json({
        "type": "connection",
        "message": "Connected to NCR WebSocket (Mock Mode)",
    })
    
    try:
        while True:
            # Wait for messages from client
            data = await websocket.receive_text()
            print(f"📨 Received from client: {data}")
            
            # Echo back
            await websocket.send_json({
                "type": "echo",
                "message": f"Server received: {data}",
            })
    except WebSocketDisconnect:
        manager.disconnect(websocket)
    except Exception as e:
        print(f"WebSocket error: {e}")
        manager.disconnect(websocket)


# Root endpoint
@app.get("/", tags=["Root"])
async def root():
    return {
        "message": "Nevada Cyber Range API - Mock Mode",
        "version": "1.0.0-mock",
        "docs": "/docs",
        "note": "This is a mock API for testing the frontend. Real endpoints need to be implemented.",
    }


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=8000,
        reload=True,
    )