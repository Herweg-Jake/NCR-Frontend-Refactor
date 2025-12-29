# NCR Platform - Step-by-Step Setup Guide

This guide walks you through setting up and running the NCR platform from scratch.

## Prerequisites

Before starting, ensure you have:

- **Docker** and **Docker Compose** installed
- **Node.js 18+** (for frontend development)
- **Python 3.11+** (for backend development without Docker)
- **Git** for version control
- Access to a **Proxmox VE** cluster (for VM management)
- **Keycloak** instance (optional - can use dev authentication)

## Step 1: Clone the Repository

```bash
git clone <repository-url>
cd NCR-Frontend-Refactor
```

## Step 2: Configure Environment Variables

### 2.1 Create Docker Environment File

```bash
cp .env.docker.example .env
```

### 2.2 Edit the `.env` File

Open `.env` and set the required values:

```bash
# Generate a secure database password
openssl rand -base64 24
# Copy the output and set POSTGRES_PASSWORD

# Generate a secret key for JWT
openssl rand -hex 32
# Copy the output and set SECRET_KEY
```

**Required variables:**
```env
POSTGRES_USER=ncr_user
POSTGRES_PASSWORD=<your-secure-password>
SECRET_KEY=<your-64-character-hex-string>
KEYCLOAK_CLIENT_SECRET=<from-keycloak-or-any-value-for-dev>
```

### 2.3 Create Backend Environment File

```bash
cp backend/.env.example backend/.env
```

Edit `backend/.env` with your Proxmox settings:
```env
PVE_HOST=<your-proxmox-ip>
PVE_USER=<proxmox-user>@pve
PVE_PASSWORD=<proxmox-password>
PVE_VERIFY_SSL=false
```

## Step 3: Start the Platform with Docker

### 3.1 Build and Start All Services

```bash
# This builds containers and starts everything
docker compose up -d --build
```

### 3.2 Verify Services Are Running

```bash
docker compose ps
```

You should see:
- `ncr-postgres` - Running, healthy
- `ncr-redis` - Running, healthy
- `ncr-backend` - Running
- `ncr-proxy` - Running

### 3.3 Check Backend Logs

```bash
docker compose logs -f backend
```

Look for:
```
🚀 Starting NCR Backend...
   Environment: development
   Database: postgres:5432/ncr_db
   Proxmox: <your-proxmox-ip>
   Redis: redis:6379
```

If you see errors, check the Troubleshooting section below.

## Step 4: Initialize the Database

### 4.1 Run Database Setup Script

```bash
./setup_database.sh
```

Or manually:
```bash
docker compose exec backend python -c "from app.database import Base, engine; Base.metadata.create_all(bind=engine)"
```

### 4.2 Create Initial Users (Optional)

```bash
docker compose exec backend python seed_users.py
```

This creates test users:
- `admin` / `admin` (Admin role)
- `instructor` / `instructor` (Instructor role)
- `student` / `student` (Student role)

## Step 5: Start the Frontend

### 5.1 Install Dependencies

```bash
cd frontend
npm install
```

### 5.2 Start Development Server

```bash
npm run dev
```

The frontend will be available at: http://localhost:5173

## Step 6: Verify Everything Works

### 6.1 Test Backend Health

```bash
curl http://localhost:8000/health
# Should return: {"status":"ok","environment":"development"}
```

### 6.2 Test API Documentation

Open in browser: http://localhost:8000/docs

### 6.3 Test Login

1. Open http://localhost:5173
2. Login with: `student` / `student` (if you ran seed_users.py)
3. Or use the dev login endpoint

### 6.4 Run Backend Tests

```bash
cd backend
pip install -r requirements.txt  # If running locally
pytest
```

### 6.5 Run Frontend Tests

```bash
cd frontend
npm test
```

## Common Commands

### Docker Commands

```bash
# Start all services
docker compose up -d

# Stop all services
docker compose down

# Rebuild a specific service
docker compose up -d --build backend

# View logs
docker compose logs -f backend
docker compose logs -f postgres

# Execute command in container
docker compose exec backend bash
docker compose exec postgres psql -U ncr_user -d ncr_db

# Restart a service
docker compose restart backend
```

### Development Commands

```bash
# Backend (local development)
cd backend
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt
uvicorn app_main:app --reload

# Frontend
cd frontend
npm run dev      # Development server
npm run build    # Production build
npm run lint     # Run linter
npm run test     # Run tests
```

### Database Commands

```bash
# Connect to database
docker compose exec postgres psql -U ncr_user -d ncr_db

# Backup database
docker compose exec postgres pg_dump -U ncr_user ncr_db > backup.sql

# Restore database
cat backup.sql | docker compose exec -T postgres psql -U ncr_user -d ncr_db

# View tables
docker compose exec postgres psql -U ncr_user -d ncr_db -c "\dt"
```

## Troubleshooting

### Backend Won't Start

**Error: `ModuleNotFoundError: No module named 'psutil'`**
```bash
docker compose up -d --build backend
```

**Error: `POSTGRES_PASSWORD is required`**
```bash
# Make sure .env file exists and has POSTGRES_PASSWORD set
cat .env | grep POSTGRES_PASSWORD
```

**Error: Database connection failed**
```bash
# Check if postgres is healthy
docker compose ps postgres
# Wait for it to be healthy, then restart backend
docker compose restart backend
```

### Frontend Won't Connect to Backend

**CORS errors in console**
- Make sure backend is running on port 8000
- Check that `FRONTEND_URL` in `.env` matches your frontend URL

**API returns 401 Unauthorized**
- Check if you're logged in
- Try clearing cookies and logging in again

### Proxmox Connection Issues

**Error: Cannot connect to Proxmox**
- Verify `PVE_HOST`, `PVE_USER`, `PVE_PASSWORD` in `backend/.env`
- Check if Proxmox is accessible from Docker network
- Try `PVE_VERIFY_SSL=false` if using self-signed certs

### Tests Failing

**Backend tests fail with import errors**
```bash
# Make sure you're in the backend directory with venv activated
cd backend
source venv/bin/activate
pip install -r requirements.txt
pytest
```

**Frontend tests fail**
```bash
cd frontend
npm install
npm test
```

## Production Deployment

For production, make these changes:

1. **Environment Variables**
   ```env
   ENVIRONMENT=production
   FRONTEND_URL=https://your-domain.com
   CORS_ORIGINS='["https://your-domain.com"]'
   ```

2. **Use HTTPS**
   - Set up SSL certificates
   - Configure Nginx/Traefik as reverse proxy

3. **Secure Cookies**
   - The `secure` cookie flag is automatically enabled when `ENVIRONMENT=production`

4. **Disable Dev Auth**
   - The `/login-dev` endpoint is automatically disabled in production

5. **Database**
   - Use a managed database or proper PostgreSQL setup
   - Enable SSL for database connections

6. **Keycloak**
   - Set up proper Keycloak realm and client
   - Configure SSO as needed

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                         User Browser                            │
└─────────────────────────────┬───────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                    Frontend (React/Vite)                        │
│                    localhost:5173 (dev)                         │
│                    localhost:3000 (prod)                        │
└─────────────────────────────┬───────────────────────────────────┘
                              │ HTTP/WebSocket
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                    Backend (FastAPI)                            │
│                    localhost:8000                               │
├─────────────────────────────────────────────────────────────────┤
│  ┌───────────┐  ┌───────────┐  ┌───────────┐  ┌───────────┐    │
│  │   Auth    │  │    VM     │  │ Assignments│  │ Monitoring │    │
│  │   API     │  │   API     │  │    API    │  │    API    │    │
│  └───────────┘  └───────────┘  └───────────┘  └───────────┘    │
└───────────────────────┬─────────────────┬───────────────────────┘
                        │                 │
          ┌─────────────┼─────────────────┼─────────────┐
          │             │                 │             │
          ▼             ▼                 ▼             ▼
┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐
│  PostgreSQL │  │    Redis    │  │   Proxmox   │  │  Keycloak   │
│   :5432     │  │    :6379    │  │   (VMs)     │  │   (SSO)     │
└─────────────┘  └─────────────┘  └─────────────┘  └─────────────┘
```

## Getting Help

- Check [TROUBLESHOOTING.md](TROUBLESHOOTING.md) for common issues
- Review [Admin Guide](ADMIN_GUIDE.md) for platform administration
- Check API docs at http://localhost:8000/docs
- Open an issue on GitHub for bugs

---

*Last Updated: December 2025*
