# Phase 1 Deployment Checklist

**Nevada Cyber Range Platform - MVP Deployment**

This checklist ensures all Phase 1 features are properly deployed and configured.

---

## Pre-Deployment Checklist

### Infrastructure Requirements

- [ ] **Proxmox Server**
  - [ ] Proxmox VE 6.x or 7.x+ installed
  - [ ] Network connectivity from backend to Proxmox
  - [ ] API port 8006 accessible
  - [ ] Valid SSL certificate (or disable SSL verification for testing)

- [ ] **Database**
  - [ ] PostgreSQL 15+ installed
  - [ ] Database created: `ncr_db`
  - [ ] User created: `ncr_user` with password
  - [ ] Network connectivity from backend

- [ ] **Cache (Optional but Recommended)**
  - [ ] Redis 7+ installed
  - [ ] Port 6379 accessible
  - [ ] Network connectivity from backend

- [ ] **Keycloak (Optional)**
  - [ ] Keycloak server installed (if using production auth)
  - [ ] Realm created: `ncr`
  - [ ] Client configured: `ncr-backend`
  - [ ] Client secret obtained

### Environment Configuration

- [ ] **Backend Environment Variables**
  ```bash
  # Database
  DB_USER=ncr_user
  DB_PASSWORD=<secure-password>
  DB_HOST=localhost
  DB_PORT=5432
  DB_NAME=ncr_db

  # Proxmox
  PVE_HOST=<proxmox-ip-or-hostname>
  PVE_USER=ncr@pve
  PVE_PASSWORD=<proxmox-password>
  PVE_VERIFY_SSL=false  # or true with valid cert

  # Redis
  REDIS_HOST=localhost
  REDIS_PORT=6379

  # Security
  SECRET_KEY=<random-64-char-string>

  # Keycloak (if using)
  KEYCLOAK_URL=https://keycloak.example.com
  KEYCLOAK_REALM=ncr
  KEYCLOAK_CLIENT_ID=ncr-backend
  KEYCLOAK_CLIENT_SECRET=<client-secret>
  KEYCLOAK_REDIRECT_URI=http://localhost:8000/api/v1/auth/callback

  # Frontend
  FRONTEND_URL=http://localhost:3000

  # CORS
  CORS_ORIGINS=["http://localhost:3000", "http://localhost:5173"]
  ```

- [ ] **Frontend Environment Variables**
  ```bash
  VITE_API_URL=http://localhost:8000
  VITE_ENABLE_MOCK_DATA=false
  VITE_ENABLE_DEBUG_LOGS=false
  ```

- [ ] **File Permissions**
  - [ ] `chmod 600 backend/.env` (secure environment file)
  - [ ] `chmod +x *.sh` (executable scripts)

### Proxmox Setup

- [ ] **Create Dedicated User**
  ```bash
  pveum user add ncr@pve
  pveum passwd ncr@pve
  pveum aclmod / -user ncr@pve -role PVEVMAdmin
  ```

- [ ] **Verify Permissions**
  - [ ] VM.Monitor - View VM status
  - [ ] VM.PowerMgmt - Start/stop VMs
  - [ ] VM.Console - Access VM console
  - [ ] Datastore.Audit - View storage
  - [ ] Sys.Audit - View system info

- [ ] **Test Connection**
  ```bash
  cd backend
  python test_proxmox.py
  ```

---

## Deployment Steps

### Option A: Docker Deployment (Recommended)

- [ ] **1. Build and Start Services**
  ```bash
  # Build images
  docker compose build

  # Start all services
  docker compose up -d

  # Verify services are running
  docker compose ps
  ```

- [ ] **2. Initialize Database**
  ```bash
  # Run schema creation
  docker exec -i ncr-postgres psql -U ncr_user -d ncr_db < backend/schema.sql

  # Run setup script
  ./setup_database.sh
  ```

- [ ] **3. Verify Backend**
  ```bash
  # Check logs
  docker compose logs backend

  # Test health endpoint
  curl http://localhost:8000/health
  # Expected: {"status": "ok", "mode": "production"}
  ```

- [ ] **4. Start Frontend**
  ```bash
  cd frontend
  npm install
  npm run dev
  ```

- [ ] **5. Access Application**
  - Open: http://localhost:3000
  - Login: student / student (or configured credentials)

### Option B: Native Deployment

- [ ] **1. Install Dependencies**
  ```bash
  # Backend
  cd backend
  pip install -r requirements.txt

  # Frontend
  cd ../frontend
  npm install
  ```

- [ ] **2. Initialize Database**
  ```bash
  PGPASSWORD=ncr_password psql -h localhost -U ncr_user -d ncr_db < backend/schema.sql
  ./setup_database.sh
  ```

- [ ] **3. Start Backend**
  ```bash
  cd backend
  export PYTHONPATH="$PWD:$PYTHONPATH"
  python -m uvicorn app_main:app --host 0.0.0.0 --port 8000
  ```

- [ ] **4. Start Frontend** (new terminal)
  ```bash
  cd frontend
  npm run dev
  ```

- [ ] **5. Access Application**
  - Open: http://localhost:3000
  - Login: student / student

---

## Post-Deployment Verification

### Automated Testing

- [ ] **Run Verification Script**
  ```bash
  ./verify_phase1.sh
  ```

  Expected: All tests pass (100% pass rate)

### Manual Testing

- [ ] **Authentication**
  - [ ] Login page loads
  - [ ] Can login with test credentials
  - [ ] Redirects to appropriate dashboard based on role
  - [ ] Logout works correctly
  - [ ] Session persists on page refresh

- [ ] **Student Dashboard**
  - [ ] Dashboard loads without errors
  - [ ] VM list displays (if VMs exist in database)
  - [ ] Course selector works (if multiple courses)
  - [ ] VM status badges show correctly
  - [ ] No 404 errors in browser console
  - [ ] WebSocket connection established

- [ ] **VM Operations**
  - [ ] Start button triggers VM start
  - [ ] Stop button triggers VM stop
  - [ ] Status updates in real-time
  - [ ] Error messages display properly
  - [ ] Operations respect permissions

- [ ] **Console Access**
  - [ ] Console button opens modal
  - [ ] VNC console connects (if VM supports VNC)
  - [ ] SSH terminal connects (if VM supports SSH)
  - [ ] Console is responsive
  - [ ] Can interact with VM
  - [ ] Console disconnect works properly

- [ ] **Real-time Updates**
  - [ ] VM status changes reflect immediately
  - [ ] WebSocket reconnects on disconnect
  - [ ] Multiple browser tabs receive updates
  - [ ] Status badge colors update correctly

### API Testing

- [ ] **Health Check**
  ```bash
  curl http://localhost:8000/health
  ```
  Expected: `{"status": "ok", "mode": "production"}`

- [ ] **API Documentation**
  - Visit: http://localhost:8000/docs
  - [ ] Swagger UI loads
  - [ ] All endpoints documented
  - [ ] Can test endpoints interactively

- [ ] **Authentication API**
  ```bash
  # Login
  curl -X POST http://localhost:8000/api/v1/auth/login-dev \
    -H "Content-Type: application/json" \
    -d '{"username":"student","password":"student"}' \
    -c cookies.txt

  # Get current user
  curl -b cookies.txt http://localhost:8000/api/v1/auth/me

  # Logout
  curl -X POST -b cookies.txt http://localhost:8000/api/v1/auth/logout
  ```

- [ ] **VM API**
  ```bash
  # List environments
  curl -b cookies.txt http://localhost:8000/api/v1/vm/user-environments

  # Get VM status (replace 1 with actual env_id)
  curl -b cookies.txt http://localhost:8000/api/v1/vm/status/1

  # Get console config
  curl -b cookies.txt http://localhost:8000/api/v1/vm/console/1
  ```

### Database Verification

- [ ] **Check Data Integrity**
  ```bash
  PGPASSWORD=ncr_password psql -h localhost -U ncr_user -d ncr_db
  ```

  Run these queries:
  ```sql
  -- Check users
  SELECT id, username, role FROM users;

  -- Check courses
  SELECT id, course_name, semester, year FROM courses;

  -- Check enrollments
  SELECT u.username, c.course_name
  FROM enrollments e
  JOIN users u ON e.student_id = u.id
  JOIN courses c ON e.course_id = c.id;

  -- Check environments
  SELECT e.instance_name, e.status, e.vmid, e.node, c.course_name
  FROM environments e
  JOIN courses c ON e.course_id = c.id;
  ```

### Performance Testing

- [ ] **Response Times**
  - [ ] API responds in < 500ms (uncached)
  - [ ] API responds in < 100ms (cached)
  - [ ] Dashboard loads in < 2 seconds
  - [ ] Console connects in < 3 seconds

- [ ] **Load Testing** (Optional)
  ```bash
  # Install Apache Bench
  sudo apt-get install apache2-utils

  # Test API endpoint
  ab -n 100 -c 10 http://localhost:8000/health
  ```

### Security Verification

- [ ] **Cookie Security**
  - [ ] HttpOnly flag set on access_token
  - [ ] SameSite attribute configured
  - [ ] Secure flag enabled (in production)

- [ ] **CORS Configuration**
  - [ ] Only allowed origins can access API
  - [ ] Credentials included in CORS policy

- [ ] **Authorization**
  - [ ] Students cannot access admin endpoints
  - [ ] Students cannot access other students' VMs
  - [ ] Instructors can only manage their courses

- [ ] **Input Validation**
  - [ ] SQL injection protected
  - [ ] XSS attacks mitigated
  - [ ] Invalid JSON rejected properly

---

## Production Hardening

### Before Going Live

- [ ] **Update Default Credentials**
  ```sql
  -- Change default passwords in database
  UPDATE users SET password = '<new-hashed-password>'
  WHERE username IN ('admin', 'student', 'instructor');
  ```

- [ ] **Enable SSL/TLS**
  - [ ] Valid SSL certificate installed
  - [ ] Set `PVE_VERIFY_SSL=true`
  - [ ] Backend served over HTTPS
  - [ ] Frontend served over HTTPS
  - [ ] Update cookie `Secure` flag to true

- [ ] **Secure Environment Files**
  - [ ] `.env` files not in git repository
  - [ ] File permissions: `chmod 600 .env`
  - [ ] Use secrets management (Docker secrets, Vault)

- [ ] **Configure Firewalls**
  - [ ] Only necessary ports open
  - [ ] Backend API not exposed publicly (use reverse proxy)
  - [ ] Proxmox API restricted to backend IP
  - [ ] Database only accessible from backend

- [ ] **Set Up Monitoring**
  - [ ] Application logs configured
  - [ ] Error tracking (e.g., Sentry)
  - [ ] Performance monitoring
  - [ ] Uptime monitoring
  - [ ] Disk space alerts

- [ ] **Backup Strategy**
  - [ ] Database backup schedule
  - [ ] VM snapshot schedule
  - [ ] Configuration backup
  - [ ] Restore procedure tested

- [ ] **Rate Limiting**
  - [ ] API rate limits configured
  - [ ] DDoS protection enabled
  - [ ] Failed login attempt limits

---

## Troubleshooting

### Common Issues

**Backend won't start:**
- Check database connection
- Verify all environment variables set
- Check port 8000 not in use: `netstat -tlnp | grep 8000`
- Review logs: `docker compose logs backend`

**Frontend can't connect to backend:**
- Verify CORS_ORIGINS includes frontend URL
- Check network connectivity
- Ensure backend is running
- Check browser console for errors

**Cannot login:**
- Verify database has users
- Check auth endpoint: `/api/v1/auth/login-dev`
- Ensure cookies are enabled in browser
- Check backend logs for errors

**VMs not showing:**
- Verify enrollments in database
- Check environments assigned to student
- Ensure Proxmox connection working
- Test: `curl -b cookies.txt http://localhost:8000/api/v1/vm/user-environments`

**Console won't connect:**
- Verify VM is running in Proxmox
- Check WebSocket connection in browser DevTools
- Ensure firewall allows WebSocket connections
- Verify Proxmox credentials

For detailed troubleshooting, see: `TROUBLESHOOTING.md`

---

## Documentation Reference

- **PHASE_1_COMPLETION.md** - Complete feature implementation report
- **SETUP_PREREQUISITES.md** - Installation requirements
- **PROXMOX_CONFIG.md** - Proxmox API configuration
- **PROXMOX_SETUP.md** - VM setup and integration
- **STATUS.md** - Current implementation status
- **TESTING_GUIDE.md** - Detailed testing procedures
- **verify_phase1.sh** - Automated verification script

---

## Success Criteria

Phase 1 deployment is successful when:

✅ Verification script passes with 100% (or >90% with acceptable warnings)
✅ Users can login with their credentials
✅ Student dashboard displays without errors
✅ VM list shows assigned virtual machines
✅ Start/Stop operations work correctly
✅ Console access (VNC/SSH) connects successfully
✅ Real-time status updates function properly
✅ No critical errors in logs
✅ Documentation is complete and accessible

---

## Next Steps After Phase 1

Once Phase 1 is deployed and verified:

1. **User Acceptance Testing**
   - Invite test users (students, instructors, admins)
   - Gather feedback on usability
   - Document issues and feature requests

2. **Performance Optimization**
   - Monitor response times
   - Optimize database queries
   - Tune caching strategies
   - Scale resources as needed

3. **Begin Phase 2 Planning**
   - Review Phase 2 requirements
   - Prioritize features
   - Create implementation timeline
   - Assign development tasks

4. **Production Rollout**
   - Create production environment
   - Migrate database
   - Configure production services
   - Update documentation
   - Train users
   - Announce availability

---

**Deployment Date:** _______________
**Deployed By:** _______________
**Verified By:** _______________
**Status:** ⬜ Ready for Deployment | ⬜ Deployed | ⬜ Verified | ⬜ In Production

---

*This checklist ensures all Phase 1 MVP features are properly configured and ready for use.*
