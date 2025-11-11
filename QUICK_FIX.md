# Quick Fix - Login and VM Display Issues

## What Was Wrong

1. **Backend was in MOCK mode** - Using test data instead of real database
2. **Keycloak not configured** - Login endpoint required Keycloak which isn't set up
3. **No startup script** - Services needed to be started in correct order
4. **Database not initialized** - Schema wasn't created

## What Was Fixed

✅ Created production backend (`app_main.py`) with full database integration
✅ Added development login (`/auth/login-dev`) that works without Keycloak
✅ Updated docker-compose to use production backend
✅ Created automated startup script that initializes everything
✅ Added debugging tools to identify issues

## How to Start Everything Now

### Option 1: Use the Startup Script (Recommended)

```bash
cd /home/user/NCR-Frontend-Refactor

# Stop everything first (if running)
./stop_all.sh

# Start all services
./start_all.sh
```

The script will:
1. ✅ Check Docker is running
2. ✅ Start PostgreSQL and Redis
3. ✅ Create database schema if missing
4. ✅ Verify users exist
5. ✅ Start backend and proxy
6. ✅ Start frontend
7. ✅ Run health checks on all services

### Option 2: Manual Steps

If you prefer to start manually:

```bash
# 1. Start Docker services
docker-compose up -d

# 2. Create database schema (first time only)
docker exec -i ncr-postgres psql -U ncr_user -d ncr_db < backend/schema.sql

# 3. Add your Kali VM (first time only)
./setup_database.sh

# 4. Start frontend
cd frontend
npm run dev
```

## Testing Login

1. Open http://localhost:3000
2. Login with:
   - Username: `student`
   - Password: `student`
3. You should see the dashboard with your Kali VM

## If You Still Have Issues

Run the diagnostic script:

```bash
./debug_issues.sh
```

This will show:
- Database contents (users, environments, courses)
- Backend status and logs
- Proxmox configuration
- API endpoint responses

### Common Issues

**Issue: "No environments shown"**
```bash
# Check if VM was added to database
docker exec -it ncr-postgres psql -U ncr_user -d ncr_db -c \
  "SELECT id, instance_name, vmid, node FROM environments;"

# If empty, run:
./setup_database.sh
```

**Issue: "Login fails"**
```bash
# Check backend logs
docker-compose logs backend | tail -50

# Restart backend
docker-compose restart backend
```

**Issue: "Backend not responding"**
```bash
# Check if backend is running on production mode
curl http://localhost:8000/health

# Should return: {"status": "ok", "mode": "production"}
# If you see "mock", the old backend is still running
docker-compose down
docker-compose up -d backend
```

**Issue: "Student sees no VMs"**

The student must be:
1. Enrolled in a course
2. Have an environment assigned to that course

Check enrollments:
```bash
docker exec -it ncr-postgres psql -U ncr_user -d ncr_db -c \
  "SELECT u.username, c.course_name, e.instance_name
   FROM users u
   JOIN enrollments en ON u.id = en.student_id
   JOIN courses c ON en.course_id = c.id
   LEFT JOIN environments e ON e.student_id = u.id AND e.course_id = c.id
   WHERE u.username = 'student';"
```

## Environment Variables Needed

Create a `.env` file in the project root:

```bash
# Proxmox Configuration
PVE_HOST=10.10.0.1              # Your Proxmox IP
PVE_USER=root@pam
PVE_PASSWORD=your-password

# Optional: Keycloak (for production)
KEYCLOAK_URL=http://localhost:8080
KEYCLOAK_REALM=ncr
KEYCLOAK_CLIENT_ID=ncr-client
KEYCLOAK_CLIENT_SECRET=secret
```

## Development vs Production Authentication

**Development Mode** (Current):
- Uses `/auth/login-dev` endpoint
- Authenticates against database directly
- Simple password check (password = username for test users)
- No Keycloak needed

**Production Mode** (When Keycloak is ready):
- Change frontend to use `/auth/login` endpoint
- Requires Keycloak server running
- Full OAuth2/OIDC authentication
- User management through Keycloak

To switch to production auth:
1. Set up Keycloak
2. Edit `frontend/src/services/api/auth.ts`
3. Change `'/auth/login-dev'` to `'/auth/login'`

## Quick Commands

```bash
# Start everything
./start_all.sh

# Stop everything
./stop_all.sh

# Check what's wrong
./debug_issues.sh

# View backend logs
docker-compose logs -f backend

# View frontend logs
tail -f frontend.log

# Restart backend only
docker-compose restart backend

# Check database
docker exec -it ncr-postgres psql -U ncr_user -d ncr_db
```

## Service URLs

- Frontend: http://localhost:3000
- Backend API: http://localhost:8000
- API Docs: http://localhost:8000/docs
- Proxy Service: http://localhost:8001
- PostgreSQL: localhost:5432
- Redis: localhost:6379

## Next Steps

After successful login:

1. ✅ Add your Proxmox details to `.env` file
2. ✅ Run `./setup_database.sh` to add your Kali VM
3. ✅ Update VMID and node name to match your Proxmox
4. ✅ Login as student and access your VM console
5. ✅ Test start/stop/restart VM operations
6. ✅ Add more VMs and students as needed

## Need Help?

Check these files:
- `README_SETUP.md` - Initial setup guide
- `PROXMOX_SETUP.md` - Proxmox integration details
- `TESTING_GUIDE.md` - Comprehensive testing guide
- Backend logs: `docker-compose logs backend`
- Frontend logs: `frontend.log` (created by start_all.sh)
