# FINAL FIX - Login and VM Display

## What Was Wrong

From the Chrome DevTools errors, I identified these issues:

1. **Backend in MOCK mode** - Still serving test data instead of real database
2. **Wrong API endpoints** - Frontend calling `/vm/list`, `/vm/environments` (mock) instead of `/vm/user-environments` (production)
3. **404 errors everywhere** - Mock endpoints don't exist in production backend
4. **No VMs showing** - Because wrong endpoints being called

## What I Fixed

### Backend
- ✅ Created `fix_and_start.sh` - Ensures production backend (`app_main.py`) runs, not mock (`main.py`)
- ✅ Verifies backend is in "production" mode
- ✅ Sets all environment variables properly

### Frontend
- ✅ Updated `frontend/src/services/api/vm.ts` to call correct endpoints:
  - `/vm/user-environments` instead of `/vm/environments`
  - `/vm/start/{env_id}` instead of `/vm/{vmid}/start`
  - `/vm/console/{env_id}` instead of `/vm/{vmid}/console`
  - `/vm/status/{env_id}` instead of `/vm/{vmid}/stats`

## How to Fix NOW

### Step 1: Stop Everything

```bash
cd /home/user/NCR-Frontend-Refactor

# Kill all processes
pkill -f uvicorn
pkill -f vite
pkill -f npm
```

### Step 2: Run the Fix Script

```bash
# This will start everything correctly
./fix_and_start.sh
```

The script will:
1. Kill any old processes
2. Start production backend (verifies it's not mock)
3. Start frontend
4. Show you logs and process IDs

### Step 3: Verify It's Working

```bash
# Check backend mode (should say "production")
curl http://localhost:8000/ | grep mode

# Should show: "mode":"production"
# If you see "mock", the old backend is still running
```

### Step 4: Initialize Database (First Time Only)

If you haven't already:

```bash
# Create schema
psql -h localhost -U ncr_user -d ncr_db < backend/schema.sql

# Add your Kali VM
./setup_database.sh
```

### Step 5: Test Login

1. Open http://localhost:3000
2. Login: `student` / `student`
3. You should see your dashboard with VMs!

## If It Still Doesn't Work

### Check Which Backend Is Running

```bash
# This should return {"status": "ok", "mode": "production"}
curl http://localhost:8000/health

# This should show production endpoints
curl http://localhost:8000/
```

If you see `"mode": "mock"`, the wrong backend is running:

```bash
# Find and kill it
ps aux | grep uvicorn
# Kill the PID
kill <PID>

# Then run the fix script again
./fix_and_start.sh
```

### Check Logs

```bash
# Backend logs
tail -f backend.log

# Frontend logs
tail -f frontend.log
```

### Verify Database Has Data

```bash
# Connect to database
psql -h localhost -U ncr_user -d ncr_db

# Check users
SELECT id, username, role FROM users;

# Check environments
SELECT id, instance_name, vmid, node FROM environments;

# Exit
\q
```

## Expected Behavior After Fix

### In Browser Console (No Errors)

You should see:
```
✓ [API] GET /auth/me - Success
✓ [API] GET /vm/user-environments - Success
✓ WebSocket connected
```

You should NOT see:
```
✗ 404 on /vm/environments
✗ 404 on /vm/list
✗ 404 on /vm/vm-001/stats
```

### On Dashboard

- ✅ Login works
- ✅ User name displays
- ✅ VMs appear in dashboard
- ✅ Can click on VMs
- ✅ Console opens (if VM configured)

## Common Issues

### "Cannot read properties of undefined (reading 'role')"

**Cause**: Backend returning wrong format
**Fix**: Make sure you're running production backend (`app_main.py`), not mock

### "Failed to load resource: 404"

**Cause**: Frontend calling wrong endpoints
**Fix**: Make sure you pulled latest code with fixed `frontend/src/services/api/vm.ts`

### "No VMs showing"

**Cause**: No data in database
**Fix**: Run `./setup_database.sh` to add your Kali VM

### "Login works but dashboard empty"

**Cause**: Student not enrolled in course with VMs
**Fix**: Check database enrollment:
```sql
SELECT u.username, c.course_name, COUNT(e.id) as vm_count
FROM users u
LEFT JOIN enrollments en ON u.id = en.student_id
LEFT JOIN courses c ON en.course_id = c.id
LEFT JOIN environments e ON e.student_id = u.id AND e.course_id = c.id
WHERE u.username = 'student'
GROUP BY u.username, c.course_name;
```

## Files Changed

- `fix_and_start.sh` - New comprehensive startup script ⭐
- `frontend/src/services/api/vm.ts` - Fixed all API endpoints ⭐
- `backend/app_main.py` - Production backend (already existed)
- `backend/app/api/v1/auth_dev.py` - Dev auth (already existed)

## Quick Commands

```bash
# Start everything (use this!)
./fix_and_start.sh

# Check backend mode
curl http://localhost:8000/ | grep mode

# View logs
tail -f backend.log
tail -f frontend.log

# Stop everything
pkill -f uvicorn; pkill -f vite

# Restart just backend
pkill -f uvicorn
cd backend && uvicorn app_main:app --reload &

# Restart just frontend
pkill -f vite
cd frontend && npm run dev &
```

## Success Criteria

After running `./fix_and_start.sh`, you should have:

1. ✅ Backend running in **production mode** (not mock)
2. ✅ Login works without errors
3. ✅ Dashboard shows VMs from database
4. ✅ No 404 errors in console
5. ✅ WebSocket connects successfully
6. ✅ Can view VM details

Try it now! Run:
```bash
./fix_and_start.sh
```

Then open http://localhost:3000 and login with `student`/`student`.
