# NCR API Documentation

## Overview

The Nevada Cyber Range (NCR) API provides endpoints for managing virtual lab environments for cybersecurity education.

## Interactive Documentation

When the backend is running, access interactive API documentation at:

- **Swagger UI**: `http://localhost:8000/docs`
- **ReDoc**: `http://localhost:8000/redoc`

## OpenAPI Specification

Generate the OpenAPI specification files:

```bash
cd backend
python scripts/generate_openapi.py
```

This creates:
- `docs/api/openapi.json` - JSON format
- `docs/api/openapi.yaml` - YAML format

## Authentication

Most endpoints require authentication via HTTP-only cookies.

### Login Flow

1. POST to `/api/v1/auth/login` with credentials
2. Receive HTTP-only session cookies
3. Cookies are automatically included in subsequent requests

### Development Mode

In development mode (`ENVIRONMENT=development`), a simplified login endpoint is available:
- POST `/api/v1/auth/login-dev` - Quick login without Keycloak

## Rate Limiting

API requests are rate-limited to prevent abuse:
- 100 requests per minute per client
- 1000 requests per hour per client

Rate limit headers in responses:
- `X-RateLimit-Limit`: Maximum requests allowed
- `X-RateLimit-Remaining`: Requests remaining in window
- `X-RateLimit-Reset`: Seconds until rate limit resets

## Endpoints Overview

### Authentication (`/api/v1/auth`)
- `POST /login` - Authenticate user
- `POST /logout` - End session
- `GET /me` - Get current user info

### Virtual Machines (`/api/v1/vms`)
- `GET /` - List VMs for current user
- `GET /{vm_id}` - Get VM details
- `POST /{vm_id}/start` - Start VM
- `POST /{vm_id}/stop` - Stop VM
- `POST /{vm_id}/restart` - Restart VM
- `GET /{vm_id}/console` - Get console connection info

### Assignments (`/api/v1/assignments`)
- `GET /` - List assignments
- `GET /{id}` - Get assignment details
- `POST /` - Create assignment (instructor)
- `PUT /{id}` - Update assignment (instructor)
- `DELETE /{id}` - Delete assignment (instructor)
- `POST /{id}/submit` - Submit assignment (student)

### Monitoring (`/api/v1/monitoring`)
- `GET /metrics` - Get system metrics
- `GET /alerts` - Get active alerts
- `GET /health` - System health check

### Admin (`/api/v1/admin`)
- `GET /users` - List all users
- `POST /users` - Create user
- `PUT /users/{id}` - Update user
- `DELETE /users/{id}` - Delete user
- `GET /courses` - List all courses
- `POST /courses` - Create course
- `PUT /courses/{id}` - Update course

## Error Responses

All errors follow a consistent format:

```json
{
  "detail": "Error message describing what went wrong"
}
```

Common HTTP status codes:
- `400` - Bad request (invalid input)
- `401` - Unauthorized (not logged in)
- `403` - Forbidden (insufficient permissions)
- `404` - Not found
- `413` - Payload too large
- `429` - Too many requests (rate limited)
- `500` - Internal server error

## WebSocket Connections

### VNC Console
```
ws://localhost:8000/api/v1/ws/vnc/{vm_id}
```

### SSH Terminal
```
ws://localhost:8000/api/v1/ssh-ws/{vm_id}
```

## Security Headers

All responses include security headers:
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `X-XSS-Protection: 1; mode=block`
- `Referrer-Policy: strict-origin-when-cross-origin`

Production additionally includes:
- `Content-Security-Policy`
- `Strict-Transport-Security`
