# NCR API Authentication Guide

Complete guide to authenticating with the NCR Platform API.

---

## Overview

The NCR API uses session-based authentication with HTTP-only cookies. This approach provides:
- Protection against XSS attacks (cookies not accessible via JavaScript)
- Automatic CSRF protection
- Seamless integration with browser-based clients

---

## Authentication Flows

### Production Authentication (Keycloak)

In production, authentication is handled via Keycloak SSO:

```
┌─────────┐     ┌─────────┐     ┌──────────┐     ┌─────────┐
│ Browser │────▶│ NCR API │────▶│ Keycloak │────▶│ NCR API │
│         │     │         │     │          │     │         │
│ 1. Login│     │ 2. Redirect   │ 3. Auth  │     │ 4. Session
│         │◀────│         │◀────│          │◀────│         │
└─────────┘     └─────────┘     └──────────┘     └─────────┘
```

**Flow:**
1. User submits credentials to `/api/v1/auth/login`
2. Backend validates with Keycloak
3. Keycloak returns user info and tokens
4. Backend creates session, sets HTTP-only cookie
5. Subsequent requests include cookie automatically

### Development Authentication

In development mode (`ENVIRONMENT=development`), a simplified flow is available:

```bash
# Quick login without Keycloak
curl -X POST http://localhost:8000/api/v1/auth/login-dev \
  -H "Content-Type: application/json" \
  -d '{"username": "admin", "role": "admin"}' \
  -c cookies.txt
```

---

## API Endpoints

### Login

**POST** `/api/v1/auth/login`

Authenticate user and establish session.

**Request:**
```json
{
  "username": "student@example.edu",
  "password": "securepassword"
}
```

**Response (200 OK):**
```json
{
  "user": {
    "id": 123,
    "username": "student@example.edu",
    "email": "student@example.edu",
    "role": "student",
    "first_name": "John",
    "last_name": "Doe"
  },
  "message": "Login successful"
}
```

**Response Headers:**
```
Set-Cookie: session=...; HttpOnly; Secure; SameSite=Lax; Path=/
```

**Error Responses:**
- `401 Unauthorized` - Invalid credentials
- `423 Locked` - Account locked (too many failed attempts)
- `429 Too Many Requests` - Rate limited

---

### Logout

**POST** `/api/v1/auth/logout`

End current session and clear cookies.

**Request:**
```bash
curl -X POST http://localhost:8000/api/v1/auth/logout \
  -b cookies.txt
```

**Response (200 OK):**
```json
{
  "message": "Logged out successfully"
}
```

---

### Get Current User

**GET** `/api/v1/auth/me`

Retrieve authenticated user's information.

**Request:**
```bash
curl http://localhost:8000/api/v1/auth/me \
  -b cookies.txt
```

**Response (200 OK):**
```json
{
  "id": 123,
  "username": "student@example.edu",
  "email": "student@example.edu",
  "role": "student",
  "first_name": "John",
  "last_name": "Doe",
  "enrollments": [
    {
      "course_id": 1,
      "course_name": "Introduction to Cybersecurity",
      "role": "student"
    }
  ]
}
```

---

## Code Examples

### Python (requests)

```python
import requests

BASE_URL = "https://ncr.example.edu/api/v1"

# Create session to persist cookies
session = requests.Session()

# Login
response = session.post(f"{BASE_URL}/auth/login", json={
    "username": "student@example.edu",
    "password": "password123"
})

if response.status_code == 200:
    user = response.json()["user"]
    print(f"Logged in as {user['username']}")
else:
    print(f"Login failed: {response.json()['detail']}")

# Make authenticated requests
vms = session.get(f"{BASE_URL}/vms").json()
print(f"Found {len(vms)} VMs")

# Logout
session.post(f"{BASE_URL}/auth/logout")
```

### JavaScript (fetch)

```javascript
const BASE_URL = 'https://ncr.example.edu/api/v1';

// Login
async function login(username, password) {
  const response = await fetch(`${BASE_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include', // Important: include cookies
    body: JSON.stringify({ username, password })
  });

  if (!response.ok) {
    throw new Error('Login failed');
  }

  return response.json();
}

// Authenticated request
async function getVMs() {
  const response = await fetch(`${BASE_URL}/vms`, {
    credentials: 'include'
  });

  if (response.status === 401) {
    // Redirect to login
    window.location.href = '/login';
    return;
  }

  return response.json();
}

// Logout
async function logout() {
  await fetch(`${BASE_URL}/auth/logout`, {
    method: 'POST',
    credentials: 'include'
  });
}
```

### cURL

```bash
# Store cookies in a file
COOKIES=cookies.txt
BASE_URL=https://ncr.example.edu/api/v1

# Login
curl -X POST "$BASE_URL/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"username":"student@example.edu","password":"password123"}' \
  -c $COOKIES \
  -b $COOKIES

# Make authenticated request
curl "$BASE_URL/vms" -b $COOKIES

# Logout
curl -X POST "$BASE_URL/auth/logout" -b $COOKIES

# Clean up
rm $COOKIES
```

---

## Security Features

### Account Lockout

After 5 failed login attempts within 5 minutes, the account is locked for 15 minutes.

**Locked Response (423):**
```json
{
  "detail": "Account locked. Try again in 15 minutes."
}
```

### Rate Limiting

Login endpoint is rate-limited to prevent brute force attacks:
- 10 login attempts per minute per IP
- 60 login attempts per hour per IP

**Rate Limited Response (429):**
```json
{
  "detail": "Too many requests. Please wait before retrying."
}
```

**Rate Limit Headers:**
```
X-RateLimit-Limit: 10
X-RateLimit-Remaining: 0
X-RateLimit-Reset: 45
```

### CSRF Protection

CSRF protection is enforced on state-changing operations:
- POST, PUT, DELETE requests require valid session
- Cookies use `SameSite=Lax` to prevent CSRF in most scenarios
- Additional CSRF token validation for sensitive operations

---

## Role-Based Access Control

The NCR API uses role-based access control (RBAC):

| Role | Description | Access Level |
|------|-------------|--------------|
| `student` | Enrolled students | Own VMs, submissions, grades |
| `instructor` | Course instructors | Course management, grading |
| `admin` | System administrators | Full platform access |

### Checking Permissions

```python
# Get current user info
user = session.get(f"{BASE_URL}/auth/me").json()

if user["role"] == "admin":
    # Admin-only operations
    users = session.get(f"{BASE_URL}/admin/users").json()
elif user["role"] == "instructor":
    # Instructor operations
    submissions = session.get(f"{BASE_URL}/assignments/1/submissions").json()
else:
    # Student operations
    my_vms = session.get(f"{BASE_URL}/vms").json()
```

---

## Session Management

### Session Duration

- Default session timeout: 24 hours of inactivity
- Maximum session lifetime: 7 days
- Sessions are invalidated on logout

### Handling Expired Sessions

```javascript
async function fetchWithAuth(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    credentials: 'include'
  });

  if (response.status === 401) {
    // Session expired - redirect to login
    window.location.href = '/login?expired=true';
    return null;
  }

  return response;
}
```

---

## Troubleshooting

### Common Issues

**1. "Unauthorized" on every request**
- Ensure `credentials: 'include'` is set (JavaScript)
- Ensure cookies are being stored and sent (cURL: use `-b` and `-c`)
- Check that CORS is configured correctly

**2. "Account locked" error**
- Wait 15 minutes for automatic unlock
- Contact admin for immediate unlock

**3. "Invalid CSRF token"**
- Ensure cookies are being sent with requests
- Check that `SameSite` cookie attribute is compatible with your setup

**4. Cookies not being set**
- Verify HTTPS is being used (required for `Secure` cookies in production)
- Check browser settings for third-party cookies if cross-origin

---

## Environment-Specific Notes

### Development
```bash
# Use dev login endpoint
curl -X POST http://localhost:8000/api/v1/auth/login-dev \
  -H "Content-Type: application/json" \
  -d '{"username": "testuser", "role": "admin"}'
```

### Production
- Always use HTTPS
- Keycloak SSO is required
- Cookies have `Secure` flag set
- Stricter CORS policies apply

---

*Documentation Version: 1.0*
