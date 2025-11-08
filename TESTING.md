# 🔐 Testing & Login Information

## Test Credentials

The backend is running in **MOCK MODE** for development. You can login with **ANY credentials**.

### Quick Test Logins

```
Username: demo
Password: password

Username: student
Password: test123

Username: instructor
Password: test123
```

**Note**: The mock backend accepts any username/password combination. The login will always succeed and return a mock user based on what you enter.

## Mock API Behavior

### Login Endpoint (`/api/v1/auth/login`)
- **Accepts**: Any username/password
- **Returns**: Mock JWT token and user object
- **Default Role**: `student` (unless username contains "admin" or "instructor")

Example Response:
```json
{
  "access_token": "mock-token-12345",
  "token_type": "bearer",
  "user": {
    "id": "user-001",
    "username": "demo",
    "email": "demo@ncr.edu",
    "role": "student",
    "first_name": "Demo",
    "last_name": "User"
  }
}
```

### Special Usernames
- Use `admin` in username → Returns admin role
- Use `instructor` in username → Returns instructor role
- Any other username → Returns student role

## Available Mock Data

### Virtual Machines
The API returns 2 mock VMs:
1. **Kali Linux Lab** - Stopped
2. **Windows Server** - Stopped

### Environments
Available environments:
1. **Kali Linux** - Penetration testing
2. **Windows Server** - AD labs
3. **Ubuntu Desktop** - General purpose

## Testing the UI

### 1. Start the Application
```bash
npm start
```

### 2. Access the Frontend
Open: http://localhost:3000

### 3. Login
Enter any username/password (e.g., `demo` / `password`)

### 4. Test Features
- ✅ Theme toggle (sun/moon icon in header)
- ✅ VM list display
- ✅ Environment selector
- ✅ WebSocket real-time updates (mock)
- ✅ Dashboard tabs

## Backend Endpoints

All available at `http://localhost:8000/docs` (Interactive API Documentation)

### Auth
- `POST /api/v1/auth/login` - Login (accepts any credentials)
- `POST /api/v1/auth/logout` - Logout
- `GET /api/v1/auth/me` - Get current user

### VMs
- `GET /api/v1/vm/list` - List all VMs
- `GET /api/v1/vm/:id` - Get VM details
- `POST /api/v1/vm/:id/start` - Start VM
- `POST /api/v1/vm/:id/stop` - Stop VM
- `GET /api/v1/vm/environments` - List environments

### WebSocket
- `WS /api/v1/ws` - Real-time updates

## Troubleshooting

### "Login failed" Error
- **Check**: Is backend running? Visit http://localhost:8000/health
- **Should return**: `{"status":"ok"}`
- **If not**: Run `npm start` from project root

### No Styling / Plain HTML
1. **Hard refresh browser**: `Ctrl+Shift+R` (Windows/Linux) or `Cmd+Shift+R` (Mac)
2. **Clear cache**: DevTools → Application → Clear Storage
3. **Check console**: Look for CSS loading errors

### WebSocket Errors
- WebSocket errors are normal if backend isn't running
- Frontend works without WebSocket for UI testing
- Real-time features won't work, but everything else will

## Development Notes

### Mock Mode vs Production
- Current setup: **Mock Mode** - No real database, all data is in-memory
- Production setup: Requires PostgreSQL, Redis, and real Proxmox connection
- Mock mode is perfect for frontend development and UI testing

### Making Changes
- Frontend hot-reloads automatically
- Backend hot-reloads with `--reload` flag
- No need to restart for most changes

---

**Ready to test!** 🚀

Just run `npm start`, open http://localhost:3000, and login with `demo` / `password`
