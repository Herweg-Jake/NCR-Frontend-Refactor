# NCR Platform - Complete Setup Guide

A step-by-step guide to set up the Nevada Cyber Range (NCR) Platform from scratch.

---

## Table of Contents

1. [Prerequisites](#1-prerequisites)
2. [Clone the Repository](#2-clone-the-repository)
3. [Configure Environment](#3-configure-environment)
4. [Start the Platform](#4-start-the-platform)
5. [Verify Installation](#5-verify-installation)
6. [Create Initial Users](#6-create-initial-users)
7. [Access the Application](#7-access-the-application)
8. [Optional: Frontend Development](#8-optional-frontend-development)
9. [Troubleshooting](#9-troubleshooting)
10. [Next Steps](#10-next-steps)

---

## 1. Prerequisites

### 1.1 Install Docker

**macOS:**
```bash
# Install Docker Desktop
brew install --cask docker

# Start Docker Desktop from Applications
# Wait for Docker to start (whale icon in menu bar)
```

**Ubuntu/Debian:**
```bash
# Update package index
sudo apt-get update

# Install prerequisites
sudo apt-get install -y ca-certificates curl gnupg

# Add Docker's official GPG key
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
sudo chmod a+r /etc/apt/keyrings/docker.gpg

# Add Docker repository
echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu \
  $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
  sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

# Install Docker
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin

# Add your user to docker group (logout and login after this)
sudo usermod -aG docker $USER

# Start Docker service
sudo systemctl start docker
sudo systemctl enable docker
```

**Windows:**
1. Download Docker Desktop from https://www.docker.com/products/docker-desktop
2. Run the installer
3. Restart your computer when prompted
4. Start Docker Desktop from the Start menu

### 1.2 Verify Docker Installation

```bash
# Check Docker version (should be 20.10+)
docker --version

# Check Docker Compose version (should be 2.0+)
docker compose version

# Verify Docker is running
docker info
```

**Expected output:**
```
Docker version 24.x.x, build xxxxxxx
Docker Compose version v2.x.x
```

### 1.3 Install Git (if not already installed)

**macOS:**
```bash
brew install git
```

**Ubuntu/Debian:**
```bash
sudo apt-get install -y git
```

**Windows:**
Download from https://git-scm.com/download/win

### 1.4 Optional: Install Make

Make provides convenient shortcuts for common commands.

**macOS:**
```bash
# Make is included with Xcode Command Line Tools
xcode-select --install
```

**Ubuntu/Debian:**
```bash
sudo apt-get install -y make
```

**Windows:**
```bash
# Using Chocolatey
choco install make

# Or use Git Bash which includes make
```

---

## 2. Clone the Repository

### 2.1 Clone the Project

```bash
# Navigate to where you want to store the project
cd ~/projects  # or wherever you prefer

# Clone the repository
git clone https://github.com/Herweg-Jake/NCR-Frontend-Refactor.git

# Enter the project directory
cd NCR-Frontend-Refactor
```

### 2.2 Verify Project Structure

```bash
# List the main files
ls -la

# You should see:
# - backend/           (FastAPI backend)
# - frontend/          (React frontend)
# - docker-compose.yml (Docker configuration)
# - Makefile           (Build commands)
# - .env.development   (Environment template)
```

---

## 3. Configure Environment

### 3.1 Create Environment File

```bash
# Copy the development environment template
cp .env.development .env.docker

# View the file (optional)
cat .env.docker
```

### 3.2 Review Configuration (Optional)

The `.env.development` file contains sensible defaults for local development. You can customize if needed:

```bash
# Open in your preferred editor
nano .env.docker    # or vim, code, etc.
```

**Key settings you might want to change:**

| Variable | Default | Description |
|----------|---------|-------------|
| `POSTGRES_PASSWORD` | `ncr_dev_password_123` | Database password |
| `SECRET_KEY` | `dev-secret-key...` | JWT signing key |
| `BACKEND_PORT` | `8000` | API port |
| `POSTGRES_PORT` | `5432` | Database port |

> ⚠️ **Note**: The default values are for development only. For production, generate secure values.

### 3.3 Create Backend Environment File

```bash
# Create backend .env from example
cp backend/.env.example backend/.env

# The docker-compose will override most settings, but this file
# is needed for local Python development
```

---

## 4. Start the Platform

### 4.1 Option A: Using Make (Recommended)

```bash
# First-time setup (creates env files, shows instructions)
make setup

# Start all services
make dev

# Watch the logs (optional, Ctrl+C to exit logs)
make dev-logs
```

### 4.2 Option B: Using Docker Compose Directly

```bash
# Build and start all services
docker compose --env-file .env.docker up -d

# View logs (optional)
docker compose logs -f

# Press Ctrl+C to exit logs (services keep running)
```

### 4.3 Wait for Services to Start

The first time you run this, Docker will:
1. Download base images (Python, PostgreSQL, Redis)
2. Build the backend container
3. Start all services

This typically takes 2-5 minutes on first run.

```bash
# Check if all containers are running
docker compose ps
```

**Expected output:**
```
NAME           STATUS                   PORTS
ncr-backend    Up (healthy)             0.0.0.0:8000->8000/tcp
ncr-postgres   Up (healthy)             0.0.0.0:5432->5432/tcp
ncr-redis      Up (healthy)             0.0.0.0:6379->6379/tcp
ncr-proxy      Up                       0.0.0.0:8001->8001/tcp
```

---

## 5. Verify Installation

### 5.1 Quick Health Check

```bash
# Check if backend is responding
curl http://localhost:8000/health

# Expected output:
# {"status":"healthy"}
```

### 5.2 Check API Documentation

Open in your browser: http://localhost:8000/docs

You should see the Swagger UI with all available API endpoints.

### 5.3 Run Full Verification (Optional)

```bash
# Using Make
make verify

# Or run the script directly
./scripts/verify-installation.sh
```

This will check:
- All Docker services are running
- Database is accessible
- Redis is responding
- API endpoints are working
- Security headers are present

### 5.4 Check Database Connection

```bash
# Using Make
make db-shell

# Or using docker
docker compose exec postgres psql -U ncr_user -d ncr_db

# In the PostgreSQL shell, check tables:
\dt

# Exit with:
\q
```

---

## 6. Create Initial Users

### 6.1 Create Test Users via Database

```bash
# Connect to database
make db-shell
# Or: docker compose exec postgres psql -U ncr_user -d ncr_db
```

Run these SQL commands to create test users:

```sql
-- Create a student user
INSERT INTO users (username, email, password, first_name, last_name, role, created_at, updated_at)
VALUES ('student1', 'student1@example.com', 'password123', 'Test', 'Student', 'student', NOW(), NOW());

-- Create an instructor user
INSERT INTO users (username, email, password, first_name, last_name, role, created_at, updated_at)
VALUES ('instructor1', 'instructor1@example.com', 'password123', 'Test', 'Instructor', 'instructor', NOW(), NOW());

-- Create an admin user
INSERT INTO users (username, email, password, first_name, last_name, role, created_at, updated_at)
VALUES ('admin1', 'admin1@example.com', 'password123', 'Test', 'Admin', 'admin', NOW(), NOW());

-- Verify users were created
SELECT id, username, email, role FROM users;

-- Exit
\q
```

### 6.2 Test Login

```bash
# Test login with the student user
curl -X POST http://localhost:8000/api/v1/auth/login-dev \
  -H "Content-Type: application/json" \
  -d '{"username": "student1", "password": "password123"}'
```

**Expected output:**
```json
{
  "message": "Login successful",
  "access_token": "eyJ...",
  "user": {
    "id": 1,
    "username": "student1",
    "email": "student1@example.com",
    "role": "student"
  }
}
```

---

## 7. Access the Application

### 7.1 Available Services

| Service | URL | Description |
|---------|-----|-------------|
| Backend API | http://localhost:8000 | FastAPI REST API |
| API Docs | http://localhost:8000/docs | Swagger UI documentation |
| ReDoc | http://localhost:8000/redoc | Alternative API docs |
| Health Check | http://localhost:8000/health | Service health status |
| PostgreSQL | localhost:5432 | Database (use client like pgAdmin) |
| Redis | localhost:6379 | Cache (use redis-cli) |

### 7.2 Test API Endpoints

```bash
# Get current user (requires authentication)
# First, login and save the token
TOKEN=$(curl -s -X POST http://localhost:8000/api/v1/auth/login-dev \
  -H "Content-Type: application/json" \
  -d '{"username": "student1", "password": "password123"}' | jq -r '.access_token')

# Use the token to access protected endpoints
curl http://localhost:8000/api/v1/auth/me \
  -H "Cookie: access_token=$TOKEN"
```

---

## 8. Optional: Frontend Development

If you want to work on the frontend:

### 8.1 Install Node.js

**macOS:**
```bash
brew install node
```

**Ubuntu/Debian:**
```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs
```

**Windows:**
Download from https://nodejs.org/

### 8.2 Install Frontend Dependencies

```bash
cd frontend
npm install
```

### 8.3 Start Frontend Development Server

```bash
npm run dev
```

The frontend will be available at http://localhost:5173 (or http://localhost:3000)

### 8.4 Run Frontend Tests

```bash
# Unit tests
npm test

# E2E tests (requires backend running)
npm run test:e2e
```

---

## 9. Troubleshooting

### Problem: Docker containers won't start

```bash
# Check Docker is running
docker info

# Check for port conflicts
lsof -i :8000
lsof -i :5432
lsof -i :6379

# View container logs
docker compose logs backend
docker compose logs postgres
docker compose logs redis

# Restart everything
docker compose down
docker compose up -d
```

### Problem: Database connection refused

```bash
# Check if PostgreSQL container is running
docker compose ps postgres

# Check PostgreSQL logs
docker compose logs postgres

# Wait longer for database to initialize (first time)
sleep 30
docker compose ps
```

### Problem: "Permission denied" on scripts

```bash
# Make scripts executable
chmod +x scripts/*.sh
chmod +x scripts/backup/*.sh
```

### Problem: Port already in use

```bash
# Option 1: Stop the process using the port
sudo kill $(lsof -t -i:8000)

# Option 2: Change the port in .env.docker
# Edit BACKEND_PORT=8001 (or another free port)
```

### Problem: Backend crashes on startup

```bash
# View detailed logs
docker compose logs -f backend

# Common issues:
# - Missing environment variables -> check .env.docker
# - Database not ready -> wait and restart backend
# - Code errors -> check the error message in logs

# Restart just the backend
docker compose restart backend
```

### Problem: Changes not reflecting

```bash
# Rebuild the containers
docker compose down
docker compose build --no-cache
docker compose up -d
```

---

## 10. Next Steps

### 10.1 Useful Commands Reference

```bash
# Start/Stop
make dev           # Start all services
make dev-down      # Stop all services
make dev-restart   # Restart services
make dev-rebuild   # Rebuild and restart

# Logs
make dev-logs      # All logs
make dev-logs-backend  # Backend only

# Database
make db-shell      # PostgreSQL shell
make db-reset      # Reset database (WARNING: deletes data)

# Testing
make test          # Run all tests
make test-backend  # Backend tests only

# Health
make health        # Check all services
make verify        # Full verification

# Security
make security-scan # Run security checks
make lint          # Run linters
```

### 10.2 Development Workflow

1. **Make changes** to code in `backend/app/` or `frontend/src/`
2. **Backend changes** are auto-reloaded (hot reload enabled)
3. **Frontend changes** are auto-reloaded if dev server is running
4. **Run tests** before committing: `make test`
5. **Check security**: `make security-scan`

### 10.3 Setting Up Pre-commit Hooks (Recommended)

```bash
# Install pre-commit
pip install pre-commit

# Install the hooks
pre-commit install

# Now code quality checks run automatically on commit
```

### 10.4 Explore the Documentation

```bash
# Available documentation
ls docs/

# Key files:
# - docs/DEPLOYMENT.md      - Production deployment
# - docs/OPERATIONS.md      - Day-to-day operations
# - docs/MONITORING.md      - Monitoring setup
# - docs/DISASTER_RECOVERY.md - DR procedures
# - docs/api/               - API documentation
```

---

## Quick Reference Card

```
┌─────────────────────────────────────────────────────────────┐
│                  NCR Platform Quick Reference               │
├─────────────────────────────────────────────────────────────┤
│ Start:     make dev         │ Stop:     make dev-down      │
│ Logs:      make dev-logs    │ Status:   docker compose ps  │
│ DB Shell:  make db-shell    │ Health:   make health        │
├─────────────────────────────────────────────────────────────┤
│ API:       http://localhost:8000                            │
│ Docs:      http://localhost:8000/docs                       │
│ Health:    http://localhost:8000/health                     │
├─────────────────────────────────────────────────────────────┤
│ Test User: student1 / password123                           │
│ Admin:     admin1 / password123                             │
└─────────────────────────────────────────────────────────────┘
```

---

## Getting Help

- **Documentation**: `docs/` directory
- **API Reference**: http://localhost:8000/docs (when running)
- **Make Commands**: `make help`
- **GitHub Issues**: https://github.com/Herweg-Jake/NCR-Frontend-Refactor/issues

---

*Setup Guide Version 1.0 - Last Updated: 2026-01-01*
