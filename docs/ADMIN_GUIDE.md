# Administrator Guide - Nevada Cyber Range

This guide covers system administration, user management, infrastructure setup, and troubleshooting.

## Admin Responsibilities

As a platform administrator, you handle:

- User account creation and role assignment
- Course setup and student enrollment
- VM template creation and management
- System monitoring and maintenance
- Infrastructure configuration
- Troubleshooting and support

## System Architecture

### Components

**Frontend (React/Next.js)**:
- User interface running in the browser
- Handles authentication, VM display, console embedding
- Communicates with backend API

**Backend (FastAPI)**:
- Python API server handling all business logic
- Manages authentication, permissions, VM control
- Coordinates real-time updates via WebSocket

**Database (PostgreSQL)**:
- Stores users, courses, enrollments, VM assignments
- Assignment data and submissions
- Audit logs and metrics

**Cache (Redis)**:
- High-speed caching for VM status and user sessions
- Message distribution for real-time updates
- Rate limiting and performance optimization

**Virtualization (Proxmox)**:
- Actual VM infrastructure
- Backend communicates via Proxmox API
- Multiple Proxmox nodes supported

### Architecture Flow

1. User logs in via frontend
2. Frontend requests authentication from backend
3. Backend validates credentials, issues JWT token
4. User requests VM start
5. Backend checks permissions, calls Proxmox API
6. Proxmox starts VM, backend updates database
7. Status change published to Redis
8. WebSocket pushes update to frontend
9. User sees VM running, clicks console
10. Frontend embeds noVNC connecting to VM

## Initial Setup

### Prerequisites

- Linux server (Ubuntu 20.04+ recommended)
- Docker and Docker Compose installed
- Proxmox cluster accessible from server
- Domain name and SSL certificate
- At least 4GB RAM, 2 CPU cores

### Installation

1. **Clone the Repository**:
```bash
git clone <repository-url>
cd NCR-Frontend-Refactor
```

2. **Configure Environment**:
```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

Edit backend/.env:
- Set database credentials
- Configure Proxmox connection details
- Set JWT secret key
- Configure Redis connection

Edit frontend/.env:
- Set API URL
- Configure WebSocket URL

3. **Start Services**:
```bash
# Start database and cache
docker-compose up -d postgres redis

# Initialize database
./setup_database.sh

# Start all services
./start_all.sh
```

4. **Verify Installation**:
```bash
# Check all containers are running
docker-compose ps

# Check backend health
curl http://localhost:8000/api/health

# Check frontend
curl http://localhost:3000
```

See `SETUP_PREREQUISITES.md` and `PROXMOX_SETUP.md` for detailed instructions.

## User Management

### Creating Users

**Via Database Script**:
```bash
./setup_database.sh
# Follow prompts to add users
```

**Via API** (if enabled):
```bash
curl -X POST http://localhost:8000/api/v1/admin/users \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "username": "jsmith",
    "email": "jsmith@university.edu",
    "full_name": "John Smith",
    "role": "student",
    "password": "temporary_password"
  }'
```

**Via Admin Dashboard**:
- Navigate to Admin → Users
- Click "Create User"
- Fill in details and assign role
- System sends welcome email with credentials

### User Roles

**student**:
- View assigned VMs
- Start/stop own VMs
- Access console
- Submit assignments
- View own grades

**instructor**:
- All student permissions
- View all VMs for their courses
- Control student VMs
- Create and grade assignments
- View course statistics

**admin**:
- All instructor permissions
- Create courses and assign instructors
- Manage all users
- Configure VM templates
- Access system monitoring
- Modify platform settings

### Role Assignment

Change user roles via database:
```sql
UPDATE users SET role = 'instructor' WHERE username = 'jsmith';
```

Or via admin dashboard:
- Find user in user list
- Click edit
- Select new role
- Save changes

## Course Management

### Creating Courses

Courses define groups of students and their VMs.

**Database Method**:
```sql
INSERT INTO courses (name, code, description, instructor_id)
VALUES ('Cybersecurity Fundamentals', 'CS401', 'Intro to cybersecurity', 5);
```

**Admin Dashboard**:
- Navigate to Admin → Courses
- Click "Create Course"
- Enter course details
- Assign instructor
- Set semester dates

### Student Enrollment

Enroll students in courses:

```sql
INSERT INTO enrollments (user_id, course_id)
VALUES (10, 3);
```

Or bulk import via CSV:
```bash
# CSV format: username,course_code
./import_enrollments.sh enrollments.csv
```

## VM Template Management

### Creating Templates

VM templates define what students get access to.

1. **Build VM in Proxmox**:
   - Create new VM or container
   - Install OS and required software
   - Configure networking
   - Set up user accounts
   - Test everything works

2. **Convert to Template**:
   ```bash
   # In Proxmox
   qm template <vmid>
   ```

3. **Register in NCR**:
   ```sql
   INSERT INTO vm_templates (name, type, node, template_vmid, description)
   VALUES ('Kali Linux 2024', 'qemu', 'pve', 100, 'Security testing distro');
   ```

### Assigning VMs to Students

Each student needs VM assignments for their courses:

```sql
INSERT INTO vms (vmid, name, user_id, course_id, node, type, template_id)
VALUES (200, 'Kali - Student 1', 10, 3, 'pve', 'qemu', 1);
```

Or use bulk assignment:
```bash
./assign_vms.sh --course CS401 --template kali --students students.txt
```

### VM Lifecycle

**Provisioning**:
- Clone template in Proxmox
- Assign to student in database
- Configure network settings
- Set resource limits

**Monitoring**:
- Track VM status via Proxmox API
- Cache status in Redis
- Log usage metrics to database

**Cleanup**:
- Stop VMs at semester end
- Archive student data if needed
- Delete VMs from Proxmox
- Remove database entries

## System Monitoring

### Monitoring Dashboard

Access at `/monitoring` (instructor/admin only).

**Overview Tab**:
- System health (database, Redis, disk space)
- Current VM statistics
- Active users
- Recent alerts

**Metrics Tab**:
- CPU, memory, disk usage over time
- VM performance metrics
- User activity graphs
- Resource utilization trends

**Alerts Tab**:
- System warnings and errors
- Failed operations
- Resource threshold violations
- Security events

### Key Metrics to Watch

**Resource Usage**:
- CPU over 80% sustained = need more capacity
- Memory over 90% = potential crashes
- Disk over 85% = clean up or expand storage

**VM Health**:
- Failed start operations = Proxmox issues
- VMs running 24+ hours = students forgetting to stop
- Multiple restart attempts = corrupted VMs

**User Activity**:
- Sudden drop in usage = potential outage
- Spike in failed logins = possible attack
- No activity = check if service is down

### Logs and Debugging

**Application Logs**:
```bash
# Backend logs
docker-compose logs -f backend

# Frontend logs
docker-compose logs -f frontend

# All services
./start_all.sh  # Shows live logs
```

**Database Queries**:
```sql
-- Check VM status distribution
SELECT status, COUNT(*) FROM vms GROUP BY status;

-- Find VMs running longest
SELECT name, user_id, started_at
FROM vms
WHERE status = 'running'
ORDER BY started_at ASC
LIMIT 10;

-- User activity
SELECT username, last_login
FROM users
ORDER BY last_login DESC;
```

**Audit Logs**:
```sql
-- Recent actions
SELECT * FROM audit_log ORDER BY timestamp DESC LIMIT 50;

-- Failed operations
SELECT * FROM audit_log WHERE success = false;

-- Specific user activity
SELECT * FROM audit_log WHERE user_id = 10;
```

## Security and Hardening

### Rate Limiting

The backend includes rate limiting to prevent abuse:

- Login attempts: 5 per minute per IP
- API calls: 100 per minute per user
- VM operations: 20 per minute per user

Configure in `backend/app/core/rate_limiting.py`.

### Authentication

**JWT Tokens**:
- Issued on successful login
- Stored in HttpOnly cookies
- Valid for 24 hours (configurable)
- Refresh mechanism available

**CSRF Protection**:
- Dual-cookie approach
- Required for state-changing operations
- Automatic validation on protected endpoints

### Audit Logging

All significant actions are logged:
- User logins/logouts
- VM start/stop/restart
- Assignment creation/grading
- User/course modifications
- Failed operations

Review audit logs regularly:
```sql
SELECT * FROM audit_log WHERE action = 'vm_start' AND success = false;
```

### Proxmox Security

**Dedicated User**:
Don't use root for NCR. Create dedicated user:

```bash
pveum user add ncr@pve
pveum passwd ncr@pve
pveum aclmod / -user ncr@pve -role PVEVMAdmin
```

**API Token** (Proxmox 7.0+):
```bash
pveum user token add ncr@pve ncr-token --privsep 0
```

Use token instead of password in backend config.

**Network Isolation**:
- Backend server on management network
- Student VMs on isolated network
- Firewall rules between networks

## Backups and Recovery

### Database Backups

**Automated Daily Backup**:
```bash
#!/bin/bash
# Add to crontab
docker-compose exec -T postgres pg_dump -U ncr ncr_db > backup-$(date +%Y%m%d).sql
```

**Restore**:
```bash
cat backup-20240101.sql | docker-compose exec -T postgres psql -U ncr ncr_db
```

### Configuration Backups

Backup these files regularly:
- `backend/.env`
- `frontend/.env`
- `docker-compose.yml`
- Database dump
- Proxmox VM templates

### Disaster Recovery

1. **Database Failure**:
   - Restore from latest backup
   - Restart backend service
   - Verify users can log in

2. **Backend Crash**:
   - Check logs for errors
   - Restart: `docker-compose restart backend`
   - Verify health endpoint

3. **Proxmox Issues**:
   - VMs may become unavailable
   - Backend handles connection errors gracefully
   - Users see error messages, not crashes

4. **Complete Outage**:
   - Restore from backups
   - Redeploy containers: `docker-compose up -d`
   - Run database migrations if needed
   - Test with admin account before notifying users

## Troubleshooting

### Students Can't Log In

Check:
- Is backend running? `docker-compose ps`
- Database accessible? `docker-compose exec postgres psql -U ncr`
- Correct credentials in database?
- Check backend logs for auth errors

### VMs Won't Start

Check:
- Proxmox node online and accessible?
- VM actually exists in Proxmox?
- Resource limits reached on Proxmox?
- Correct node name in database?
- Check backend logs for Proxmox API errors

### Console Won't Connect

Check:
- VM actually running in Proxmox?
- VNC port accessible from backend?
- Firewall blocking ports?
- Browser console for JavaScript errors?
- Try different browser

### Slow Performance

Check:
- Database query performance (slow queries?)
- Redis cache working? `docker-compose exec redis redis-cli PING`
- Proxmox node overloaded?
- Network latency between components?
- Too many VMs running simultaneously?

### High Resource Usage

Check:
- How many VMs are running? `SELECT COUNT(*) FROM vms WHERE status='running';`
- Proxmox node capacity?
- Database size: `SELECT pg_size_pretty(pg_database_size('ncr_db'));`
- Backend memory usage: `docker stats`

## Maintenance Tasks

### Daily
- Check monitoring dashboard for alerts
- Verify backups completed successfully
- Review error logs for issues

### Weekly
- Check disk space usage
- Review user activity patterns
- Stop VMs running 24+ hours
- Check for failed VM operations

### Monthly
- Review and archive old audit logs
- Update software packages
- Test backup restoration procedure
- Review user accounts (deactivate graduated students)

### Semester
- Enroll new students
- Create new courses
- Provision VMs for new students
- Clean up completed courses
- Archive or delete old VMs

## Updating the Platform

### Backend Updates

```bash
cd backend
git pull
pip install -r requirements.txt
alembic upgrade head  # Run database migrations
docker-compose restart backend
```

### Frontend Updates

```bash
cd frontend
git pull
npm install
npm run build
docker-compose restart frontend
```

### Database Migrations

```bash
# Create migration for schema changes
cd backend
alembic revision --autogenerate -m "Add new table"

# Review migration file
cat alembic/versions/<new_file>.py

# Apply migration
alembic upgrade head
```

## Advanced Configuration

### Multi-Node Proxmox

Configure multiple Proxmox nodes for load balancing:

```python
# backend/app/core/config.py
PROXMOX_NODES = [
    {"host": "pve1.example.com", "name": "pve1"},
    {"host": "pve2.example.com", "name": "pve2"},
]
```

Assign VMs to specific nodes in database.

### High Availability

For production:
- Run multiple backend instances behind load balancer
- Use external PostgreSQL cluster
- Use Redis cluster for cache
- Set up health checks and auto-restart

### Email Notifications

Configure SMTP for notifications:

```env
# backend/.env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=notifications@university.edu
SMTP_PASSWORD=<app_password>
SMTP_FROM=NCR Platform <ncr@university.edu>
```

### SSO Integration

Integrate with university SSO:
- Configure Keycloak or SAML provider
- Map user attributes to NCR roles
- Set up automatic provisioning

Contact developers for integration guide.

## API Documentation

API docs available at:
- Swagger UI: `http://localhost:8000/docs`
- ReDoc: `http://localhost:8000/redoc`

All endpoints require authentication except `/api/v1/auth/login`.

## Resources

- **Student Guide**: Give to students for self-service help
- **Instructor Guide**: Onboarding for new instructors
- **Troubleshooting Guide**: Common issues and solutions
- **Proxmox Setup**: Infrastructure configuration details
- **Testing Guide**: How to test components

## Support

For issues not covered here:
- Check GitHub issues
- Review application logs
- Contact development team
- Submit bug reports with logs and error messages

---

**Platform Version**: See `package.json` and `backend/pyproject.toml` for version info.
