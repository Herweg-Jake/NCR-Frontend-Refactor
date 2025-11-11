# NCR Platform - Setup Prerequisites

## Overview

This document explains the prerequisites and setup options for the NCR platform. You have two deployment options:

1. **Docker Compose** (Recommended for development) - All services in containers
2. **Native Deployment** - Services run directly on host machine

---

## Option 1: Docker Compose (Recommended)

### Prerequisites

- Docker Engine (20.10+)
- Docker Compose (2.0+)
- Git

### Installation

#### Install Docker on Ubuntu/Debian

```bash
# Update package index
sudo apt-get update

# Install dependencies
sudo apt-get install -y \
    ca-certificates \
    curl \
    gnupg \
    lsb-release

# Add Docker's official GPG key
sudo mkdir -p /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg

# Set up repository
echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu \
  $(lsb_release -cs) stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

# Install Docker
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin

# Add your user to docker group (to avoid using sudo)
sudo usermod -aG docker $USER
newgrp docker

# Verify installation
docker --version
docker compose version
```

### Setup Steps

1. **Configure Environment Variables** (Optional - defaults work for dev)

```bash
# Create .env file (optional)
cat > .env << 'EOF'
# Proxmox Settings (REQUIRED - Add your actual values)
PVE_HOST=10.10.0.1
PVE_USER=root@pam
PVE_PASSWORD=your-proxmox-password

# Keycloak Settings (Optional - uses dev auth by default)
KEYCLOAK_URL=http://localhost:8080
KEYCLOAK_REALM=ncr
KEYCLOAK_CLIENT_ID=ncr-client
KEYCLOAK_CLIENT_SECRET=secret
EOF
```

2. **Start All Services**

```bash
cd /home/user/projects/NCR-Frontend-Refactor

# Start all services (PostgreSQL, Redis, backend, proxy)
docker compose up -d

# Check status
docker compose ps

# View logs
docker compose logs -f backend
```

3. **Initialize Database**

```bash
# Wait for PostgreSQL to be ready (about 10 seconds)
sleep 10

# Create database schema
docker compose exec postgres psql -U ncr_user -d ncr_db < backend/schema.sql

# Or run the setup script
./setup_database.sh
```

4. **Start Frontend** (Frontend runs natively, not in Docker)

```bash
cd frontend
npm install
npm run dev
```

5. **Access Application**

- Frontend: http://localhost:3000
- Backend API: http://localhost:8000
- API Docs: http://localhost:8000/docs

---

## Option 2: Native Deployment

### Prerequisites

- PostgreSQL 12+ (running on localhost:5432)
- Redis 6+ (optional but recommended, on localhost:6379)
- Python 3.9+
- Node.js 18+
- npm 9+

### Installation

#### Install PostgreSQL on Ubuntu/Debian

```bash
# Install PostgreSQL
sudo apt-get update
sudo apt-get install -y postgresql postgresql-contrib

# Start PostgreSQL
sudo systemctl start postgresql
sudo systemctl enable postgresql

# Create user and database
sudo -u postgres psql << 'EOF'
CREATE USER ncr_user WITH PASSWORD 'ncr_password';
CREATE DATABASE ncr_db OWNER ncr_user;
GRANT ALL PRIVILEGES ON DATABASE ncr_db TO ncr_user;
\q
EOF

# Configure PostgreSQL to allow local connections
# Edit /etc/postgresql/*/main/pg_hba.conf and ensure you have:
# local   all   all   md5
# host    all   all   127.0.0.1/32   md5

# Restart PostgreSQL
sudo systemctl restart postgresql

# Verify connection
PGPASSWORD=ncr_password psql -h localhost -U ncr_user -d ncr_db -c "SELECT version();"
```

#### Install Redis (Optional)

```bash
sudo apt-get install -y redis-server
sudo systemctl start redis-server
sudo systemctl enable redis-server
redis-cli ping  # Should return PONG
```

#### Install Python Dependencies

```bash
cd /home/user/projects/NCR-Frontend-Refactor/backend
pip install -r requirements.txt
```

#### Install Node.js Dependencies

```bash
cd /home/user/projects/NCR-Frontend-Refactor/frontend
npm install
```

### Setup Steps

1. **Initialize Database**

```bash
cd /home/user/projects/NCR-Frontend-Refactor

# Create schema
PGPASSWORD=ncr_password psql -h localhost -U ncr_user -d ncr_db < backend/schema.sql

# Add your Kali VM and test data
./setup_database.sh
```

2. **Configure Proxmox Credentials**

Edit `fix_and_start.sh` and update these lines (around line 82-84):

```bash
export PVE_HOST=10.10.0.1              # Your Proxmox server IP
export PVE_USER=root@pam               # Your Proxmox user
export PVE_PASSWORD=password           # Your Proxmox password
```

3. **Start All Services**

```bash
# This script will:
# - Start production backend (app_main.py)
# - Start frontend (npm run dev)
# - Verify everything is running correctly
./fix_and_start.sh
```

4. **Access Application**

- Frontend: http://localhost:3000
- Backend API: http://localhost:8000
- API Docs: http://localhost:8000/docs

---

## Current System Status

Based on the current environment:

```
✅ Python: Installed at /usr/local/bin/python
✅ npm: Installed at /opt/node22/bin/npm
✅ nc (netcat): Available for port checking
✅ psql: Installed at /usr/bin/psql
✅ fix_and_start.sh: Fixed and ready to use
❌ Docker: Not installed
❌ PostgreSQL: Not running on localhost:5432
❌ Redis: Not running on localhost:6379 (optional)
```

### Recommended Next Steps

**If you want to use Docker (Recommended):**

1. Install Docker and Docker Compose (see instructions above)
2. Run `docker compose up -d`
3. Initialize database with `./setup_database.sh`
4. Start frontend with `cd frontend && npm run dev`
5. Access http://localhost:3000

**If you want to run natively:**

1. Install and start PostgreSQL (see instructions above)
2. Optionally install and start Redis
3. Initialize database with schema.sql and setup_database.sh
4. Update Proxmox credentials in fix_and_start.sh
5. Run `./fix_and_start.sh`
6. Access http://localhost:3000

---

## Verification

After setup, verify everything is working:

### 1. Check Backend Health

```bash
# Should return: {"status": "ok", "mode": "production"}
curl http://localhost:8000/health
```

### 2. Check Backend Mode

```bash
# Should show: "mode":"production"
curl http://localhost:8000/ | grep mode
```

### 3. Check Database

```bash
PGPASSWORD=ncr_password psql -h localhost -U ncr_user -d ncr_db -c "SELECT username, role FROM users;"
```

Should show:
```
 username   |   role
------------+-----------
 student    | student
 instructor | instructor
 admin      | admin
```

### 4. Test Login

1. Open http://localhost:3000
2. Login with:
   - Username: `student`
   - Password: `student`
3. You should see the dashboard
4. VMs should display (if you ran setup_database.sh)

---

## Troubleshooting

### Backend Won't Start

**Error:** `ERROR: Error loading ASGI app. Could not import module "app_main"`

**Solution:** This was fixed in the latest commit. Make sure you have the latest code:
```bash
git pull origin claude/ncr-platform-setup-011CUxukowRnr4x38sK3eqsa
```

The fix includes:
- Dynamic path detection
- Proper PYTHONPATH export
- Using `python -m uvicorn` instead of just `uvicorn`

### PostgreSQL Connection Refused

**Error:** `psql: error: connection to server at "localhost" (127.0.0.1), port 5432 failed`

**Solution:**
```bash
# Check if PostgreSQL is running
sudo systemctl status postgresql

# If not running, start it
sudo systemctl start postgresql

# Or use Docker
docker compose up -d postgres
```

### Database Tables Don't Exist

**Error:** `relation "users" does not exist`

**Solution:**
```bash
# Create schema
PGPASSWORD=ncr_password psql -h localhost -U ncr_user -d ncr_db < backend/schema.sql
```

### Backend Running in Mock Mode

**Error:** API returns `"mode": "mock"` instead of `"mode": "production"`

**Solution:**
```bash
# Kill any running backend
pkill -f uvicorn

# Restart with the fix script
./fix_and_start.sh
```

### VMs Not Showing

**Possible Causes:**
1. Database not initialized - Run `./setup_database.sh`
2. Student not enrolled - Check database enrollments
3. Wrong API endpoints - Make sure frontend code is up to date

**Solution:**
```bash
# Check database
PGPASSWORD=ncr_password psql -h localhost -U ncr_user -d ncr_db << 'EOF'
SELECT u.username, c.course_name, COUNT(e.id) as vm_count
FROM users u
LEFT JOIN enrollments en ON u.id = en.student_id
LEFT JOIN courses c ON en.course_id = c.id
LEFT JOIN environments e ON e.student_id = u.id AND e.course_id = c.id
WHERE u.username = 'student'
GROUP BY u.username, c.course_name;
EOF
```

---

## Files Reference

- `fix_and_start.sh` - Native deployment startup script
- `docker-compose.yml` - Docker deployment configuration
- `setup_database.sh` - Interactive database setup
- `backend/schema.sql` - Database schema
- `FINAL_FIX_GUIDE.md` - Comprehensive troubleshooting guide
- `SETUP_PREREQUISITES.md` - This file

---

## Support

If you encounter issues:

1. Check logs:
   - Backend: `tail -f backend.log` (native) or `docker compose logs -f backend` (Docker)
   - Frontend: `tail -f frontend.log`

2. Verify services are running:
   - PostgreSQL: `nc -z localhost 5432`
   - Redis: `nc -z localhost 6379`
   - Backend: `curl http://localhost:8000/health`
   - Frontend: `curl http://localhost:3000`

3. Check the documentation:
   - `FINAL_FIX_GUIDE.md` for known issues and fixes
   - `PROXMOX_SETUP.md` for Proxmox configuration
   - `TESTING_GUIDE.md` for testing procedures
