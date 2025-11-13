# NCR Frontend Troubleshooting Guide

## Login Credentials

### Development Mode (Using `/login-dev` endpoint)

The system uses username/password authentication stored in the database. Users must exist in the database with a password field.

**Default Test Users (if seeded):**

| Username | Password | Role |
|----------|----------|------|
| admin | admin | Admin |
| instructor | instructor | Instructor |
| student | student | Student |

**Note**: If these users don't exist, you need to create them in the database.

### To Create Test Users Manually:

```python
# Run this in a Python shell or create a seed script
from app.database import SessionLocal
from app.database.models import User, UserRole

db = SessionLocal()

# Create Admin
admin = User(
    username="admin",
    password="admin",  # In dev mode, plain text
    email="admin@example.com",
    first_name="Admin",
    last_name="User",
    role=UserRole.ADMIN,
    is_active=True
)

# Create Instructor
instructor = User(
    username="instructor",
    password="instructor",
    email="instructor@example.com",
    first_name="Jane",
    last_name="Instructor",
    role=UserRole.INSTRUCTOR,
    is_active=True
)

# Create Student
student = User(
    username="student",
    password="student",
    email="student@example.com",
    first_name="John",
    last_name="Student",
    role=UserRole.STUDENT,
    is_active=True
)

db.add(admin)
db.add(instructor)
db.add(student)
db.commit()
db.close()
```

## Issue #1: CSRF 403 Error on VM Control

**Problem**: POST requests to `/vm/restart/{id}` return 403 Forbidden

**Root Cause**: CSRF token not being sent with requests

**Solution**: The CSRF tokens are set as cookies during login. Make sure:

1. You're logged in (cookies exist)
2. The frontend is reading and sending CSRF tokens

**Check if CSRF cookies exist:**
```javascript
// In browser console
document.cookie
// Should show: ncr-csrf-token and ncr-csrf-token-cookie
```

**Verify API client is sending CSRF headers** - Check `frontend/src/services/api/client.ts` includes CSRF in requests.

## Issue #2: VNC Connection Error

**Problem**: `Connection refused ('192.168.102.90', 5900)`

**Root Causes**:
1. VM is not running (status: stopped)
2. VNC is not enabled on the VM
3. Incorrect IP address or port
4. Firewall blocking VNC port

**Solutions**:

### A. Ensure VM is Running
```bash
# On Proxmox host
qm status <vmid>
# Should show "running"

# If stopped, start it
qm start <vmid>
```

### B. Enable VNC on VM
```bash
# For QEMU VMs, VNC is usually enabled by default
# Check VM config
qm config <vmid> | grep vnc

# If not present, add VNC
qm set <vmid> -vga std -vnc localhost:0
```

### C. Verify IP and Port
The backend tries to connect to the VM's `ip_address` field + port 5900.

**Update VM IP in database:**
```sql
-- Check current IP
SELECT id, instance_name, ip_address, vmid FROM environments;

-- Update if incorrect
UPDATE environments SET ip_address = '<correct-ip>' WHERE id = 1;
```

### D. Use Proxmox VNC Proxy Instead
The system supports Proxmox's built-in VNC proxy which is more reliable:

1. The backend should use Proxmox API to get VNC ticket
2. Connect through Proxmox's VNC websocket proxy
3. No direct VM connection needed

**The current implementation already supports this** - the issue is likely that the VM needs to be started first.

## Issue #3: addNotification Error

**Problem**: `addNotification is not a function`

**Root Cause**: Missing NotificationContext in component tree

**Solution**: Ensure NotificationProvider wraps your app:

```tsx
// In main App or index file
import { NotificationProvider } from '@/context/NotificationContext';

<NotificationProvider>
  <App />
</NotificationProvider>
```

## Quick Fixes Checklist

- [ ] Ensure you're logged in with valid credentials
- [ ] Check CSRF cookies exist in browser
- [ ] Verify VM is running (`qm status <vmid>`)
- [ ] Check VM has correct IP address in database
- [ ] Ensure VNC is enabled on the VM
- [ ] Verify NotificationProvider is in component tree
- [ ] Check browser console for detailed error messages

## Testing the Dashboards

### Student Dashboard
1. Login as student: `username: student, password: student`
2. Should see enrolled courses and environments
3. Can start/stop/restart VMs
4. Can access VM console (if VM is running with VNC)

### Instructor Dashboard
1. Login as instructor: `username: instructor, password: instructor`
2. Should see courses they're teaching
3. Can monitor student VMs
4. Can control student VMs (start/stop/restart)
5. Can view student activity and statistics

### Admin Dashboard
1. Login as admin: `username: admin, password: admin`
2. Can create/delete courses and users
3. Can provision VMs for courses
4. Can monitor Proxmox cluster status
5. Can enroll students in courses

## Common Errors and Solutions

### "Not authenticated" Error
- **Solution**: Login again, check cookies are set

### "Environment not found" Error
- **Solution**: Ensure environments exist in database for the user

### "VM not found on any node" Error
- **Solution**: Check VMID exists in Proxmox, update `node` field in database

### Proxmox API Connection Failed
- **Solution**: Verify `PVE_HOST`, `PVE_USER`, `PVE_PASSWORD` in environment variables

## Environment Variables Required

```bash
# Backend .env
DATABASE_URL=postgresql://user:pass@localhost/ncr_db
SECRET_KEY=your-secret-key-here
PVE_HOST=your-proxmox-host
PVE_USER=root@pam
PVE_PASSWORD=your-proxmox-password
REDIS_URL=redis://localhost:6379
VNC_BASE_PORT=5900
```

## Database Schema Check

Ensure your database has these tables properly set up:
- users (with password field for dev mode)
- courses
- enrollments
- environments (with ip_address, vmid, node, vm_type fields)

## Need More Help?

Check logs:
- Frontend: Browser console (F12)
- Backend: Terminal where FastAPI is running
- Proxmox: `/var/log/pve/tasks/`

Enable debug logging in backend:
```python
import logging
logging.basicConfig(level=logging.DEBUG)
```
