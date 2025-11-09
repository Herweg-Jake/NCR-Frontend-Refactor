# NCR Proxy Integration Documentation

## Overview

The NCR platform now includes integrated proxy functionality that allows students to connect to their class machines (VMs/containers) through a WebSocket proxy, with the console displayed directly in the web application.

## Architecture

### Components

1. **Main Backend (`/backend/app/`)** - FastAPI application handling authentication, VM management, and API endpoints
2. **Proxy Service (`/backend/proxy_code/`)** - Separate FastAPI service for proxy management (optional for systemd-based proxying)
3. **Frontend (`/frontend/`)** - React application with noVNC integration for VM console access

### Flow

```
Student Browser
    ↓ (HTTPS/WSS)
Main Backend API (/api/v1/vm/vnc/{env_id})
    ↓ (WebSocket Proxy)
Proxmox VNC Server
    ↓ (VNC Protocol)
Student's VM/Container
```

## Key Changes

### Backend Changes

#### 1. Configuration (`/backend/app/config.py`)

Added proxy and VNC configuration settings:

```python
# Proxy settings
PROXY_HOST: str = "proxy"
PROXY_PORT: int = 8001
PROXY_BASE_URL: str = None  # Auto-constructed from HOST:PORT

# VNC/Console settings
VNC_BASE_PORT: int = 5900  # Base port for VNC connections
```

#### 2. VM Operations API (`/backend/app/api/v1/vm_operations.py`)

**New Endpoints:**

- `GET /api/v1/vm/console/{env_id}` - Returns console configuration including WebSocket URL and VNC ticket
- `WS /api/v1/vm/vnc/{env_id}` - WebSocket proxy endpoint that bidirectionally forwards VNC traffic between client and Proxmox

**Key Features:**
- Authenticates users via JWT cookies
- Retrieves VNC tickets from Proxmox API
- Dynamically generates WebSocket URLs
- Proxies binary WebSocket data between noVNC client and Proxmox VNC server
- Supports both QEMU VMs and LXC containers

#### 3. VM Endpoints (`/backend/app/api/v1/vm.py`)

Updated to return console URLs:
- `/api/v1/vm/user-vm` - Now includes `console_url` and `env_id`
- `/api/v1/vm/user-environments` - Each environment includes `console_url`

### Frontend Changes

#### 1. Type Definitions (`/frontend/src/types/vm.ts`)

Updated `VM` interface to include:
```typescript
env_id?: number;          // Environment ID for console access
console_url?: string;     // Console URL path
ip_address?: string;      // VM IP address
```

#### 2. VM Console Component (`/frontend/src/components/vm/VMConsole/VMConsole.tsx`)

- Updated to use environment ID instead of VM ID
- Uses backend-provided WebSocket URL from console config
- Fallback URL construction: `ws(s)://{host}/api/v1/vm/vnc/{env_id}`

### Docker Compose Changes

Added proxy service container:

```yaml
proxy:
  build:
    context: ./backend/proxy_code
  ports:
    - "8001:8001"
  environment:
    PROXY_SERVICE_NAME: ncr-proxy
  networks:
    - ncr-network
```

## How It Works

### Console Connection Flow

1. **Student clicks on VM console**
   - Frontend calls `vmService.getConsoleConfig(env_id)`
   - Backend endpoint: `GET /api/v1/vm/console/{env_id}`

2. **Backend retrieves VNC ticket**
   - Authenticates user from JWT cookie
   - Verifies user owns the environment
   - Calls Proxmox API to get VNC ticket and port
   - Returns config with WebSocket URL: `/api/v1/vm/vnc/{env_id}`

3. **Frontend establishes WebSocket connection**
   - noVNC library connects to backend WebSocket endpoint
   - URL format: `ws://backend:8000/api/v1/vm/vnc/{env_id}?token={jwt}`

4. **Backend proxies VNC traffic**
   - WebSocket endpoint connects to Proxmox VNC server
   - Bidirectionally forwards all binary data
   - Handles connection lifecycle and errors

5. **Student interacts with VM**
   - All keyboard/mouse input flows through the proxy
   - Screen updates are streamed back through WebSocket
   - noVNC renders VM display in browser canvas

## Environment Variables

### Main Backend

```bash
# Database
DB_USER=ncr_user
DB_PASSWORD=ncr_password
DB_HOST=postgres
DB_NAME=ncr_db

# Redis
REDIS_HOST=redis
REDIS_PORT=6379

# Proxmox
PVE_HOST=10.10.0.1
PVE_USER=root@pam
PVE_PASSWORD=your-proxmox-password

# Proxy Settings
PROXY_HOST=proxy
PROXY_PORT=8001

# VNC Settings
VNC_BASE_PORT=5900
```

### Proxy Service (Optional)

```bash
PROXY_SERVICE_NAME=ncr-proxy
ENVIRONMENT=development
```

## Deployment

### Local Development

1. Start all services:
   ```bash
   docker-compose up -d
   ```

2. Services will be available at:
   - Backend API: http://localhost:8000
   - Proxy Service: http://localhost:8001 (optional)
   - Frontend: http://localhost:3000

### Production Deployment

1. Update environment variables in `.env` file
2. Ensure Proxmox cluster is accessible from backend
3. Configure proper SSL/TLS certificates for WebSocket connections
4. Use WSS (WebSocket Secure) protocol in production

## Security Considerations

### Authentication

- All console access requires valid JWT authentication
- Users can only access their own environments
- WebSocket connections validate tokens before proxying

### Network Security

- VNC traffic is encapsulated in WebSocket protocol
- All traffic flows through authenticated backend proxy
- Direct Proxmox VNC ports are not exposed to students
- Environment isolation enforced at database level

### Best Practices

1. **Use HTTPS/WSS in production** - Encrypt all WebSocket traffic
2. **Firewall Proxmox nodes** - Only allow connections from backend containers
3. **Rotate JWT secrets regularly** - Update SECRET_KEY in backend config
4. **Monitor proxy logs** - Track connection attempts and errors
5. **Rate limit console connections** - Prevent abuse of WebSocket endpoints

## Troubleshooting

### Console Won't Connect

1. **Check environment ID** - Ensure VM has valid `env_id` field
2. **Verify Proxmox connectivity** - Backend must reach Proxmox API
3. **Check VNC ticket** - May expire after timeout
4. **Review WebSocket logs** - Check backend logs for connection errors

### Connection Drops

1. **Timeout settings** - Adjust WebSocket timeout in proxy
2. **Network stability** - Check connectivity to Proxmox nodes
3. **Resource limits** - Ensure backend has sufficient resources

### Permission Errors

1. **User authentication** - Verify JWT token is valid
2. **Environment ownership** - Check student_id matches user
3. **VM status** - Ensure VM is running (started state)

## API Reference

### Get Console Configuration

```http
GET /api/v1/vm/console/{env_id}
Authorization: Cookie (access_token)

Response:
{
  "ticket": "PVE:ticket:...",
  "wsUrl": "ws://localhost:8000/api/v1/vm/vnc/123",
  "port": 5900,
  "vmid": 100,
  "node": "pve-node1",
  "vm_type": "qemu",
  "ip_address": "192.168.1.100"
}
```

### WebSocket Console Proxy

```http
WS /api/v1/vm/vnc/{env_id}?token={jwt_token}

Binary WebSocket connection for VNC protocol
```

## Future Enhancements

### Planned Features

1. **Route Management** - Implement dynamic route configuration via proxy service
2. **Service Discovery** - Automatic detection of VM services and ports
3. **Multi-protocol Support** - SSH, RDP, and other protocols beyond VNC
4. **Connection Pooling** - Optimize WebSocket connections for multiple students
5. **Session Recording** - Optional recording of console sessions for review

### Proxy Service Integration

The proxy service (`/backend/proxy_code/`) provides endpoints for advanced routing:
- `GET /proxy/health` - Check proxy health
- `POST /proxy/restart` - Restart proxy service
- Route management endpoints (future implementation)

## Contributing

When making changes to the proxy integration:

1. Update both backend and frontend code
2. Test with multiple VM types (QEMU and LXC)
3. Verify WebSocket connection stability
4. Update this documentation
5. Add appropriate error handling

## Support

For issues related to proxy integration:
- Check backend logs: `docker logs ncr-backend`
- Check proxy logs: `docker logs ncr-proxy`
- Review browser console for noVNC errors
- Verify Proxmox API connectivity
