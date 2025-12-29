# Nevada Cyber Range (NCR)

A web-based platform for managing and accessing virtual machines in cybersecurity education. Students access pre-configured VMs through their browser, instructors monitor progress and create assignments, and administrators manage the infrastructure.

## Quick Start

**For Students**: [Read the Student Guide](docs/STUDENT_GUIDE.md)

**For Instructors**: [Read the Instructor Guide](docs/INSTRUCTOR_GUIDE.md)

**For Administrators**: [Read the Admin Guide](docs/ADMIN_GUIDE.md)

## What is NCR?

NCR provides on-demand access to virtual machines for cybersecurity coursework. Students log in through a web browser, see their assigned VMs, and can start, stop, and connect to them instantly. No VPN or special software required - everything runs in the browser.

The platform handles:
- User authentication and role-based access
- VM lifecycle management (start, stop, restart)
- Browser-based console access (VNC and SSH)
- Real-time status updates via WebSocket
- Assignment management and grading
- System monitoring and alerting

## User Roles

### Students
- View and control their assigned VMs
- Access VM consoles directly in the browser
- Submit assignments and view grades
- Get notifications about deadlines and updates

### Instructors
- Everything students can do, plus:
- Monitor all students in their courses
- Control any student VM (for troubleshooting)
- Create and grade assignments
- View course statistics and usage reports

### Administrators
- Everything instructors can do, plus:
- Create courses and manage enrollments
- Create VM templates and assign VMs
- Configure system settings
- Monitor platform health
- Manage user accounts

## System Architecture

**Frontend (React + TypeScript)**
- Modern single-page application
- Vite build system for fast development
- React Query for server state management
- Tailwind CSS for styling
- Real-time updates via WebSocket

**Backend (FastAPI + Python)**
- RESTful API with automatic OpenAPI docs
- JWT-based authentication
- SQLAlchemy ORM for database access
- WebSocket support for live updates
- Integration with Proxmox API

**Database (PostgreSQL)**
- User accounts and authentication
- Courses, enrollments, and VM assignments
- Assignment submissions and grades
- Audit logs and usage metrics

**Cache (Redis)**
- Session storage
- VM status caching
- Rate limiting
- Pub/sub for real-time updates

**Virtualization (Proxmox)**
- Runs the actual VMs
- Backend controls VMs via Proxmox API
- Supports both QEMU VMs and LXC containers

## Features

### Phase 1 (Complete)
- ✅ User authentication with JWT tokens
- ✅ Student dashboard with VM list
- ✅ VM start/stop/restart controls
- ✅ Browser-based console (VNC + SSH)
- ✅ Real-time status updates
- ✅ Multi-protocol console support
- ✅ Role-based access control

### Phase 2 (Complete)
- ✅ Instructor dashboard with course management
- ✅ Assignment creation and management
- ✅ Student submission tracking
- ✅ Grading interface for instructors
- ✅ System monitoring and metrics
- ✅ Alert management
- ✅ Notification system
- ✅ Security hardening (rate limiting, CSRF protection)
- ✅ Comprehensive audit logging

## Installation

### Prerequisites

- Linux server (Ubuntu 20.04+ recommended)
- Docker and Docker Compose
- Proxmox VE cluster
- 4GB+ RAM, 2+ CPU cores
- Domain name (for production)

### Quick Setup

1. **Clone the repository**:
```bash
git clone <repository-url>
cd NCR-Frontend-Refactor
```

2. **Configure environment**:
```bash
# Docker Compose environment (required for docker compose)
cp .env.docker.example .env
# Edit .env with your settings - see Required Environment Variables below

# Backend configuration (for additional settings)
cp backend/.env.example backend/.env
# Edit backend/.env with Proxmox and other settings

# Frontend configuration
cp frontend/.env.example frontend/.env
# Edit frontend/.env with API URL
```

3. **Start the platform**:
```bash
# Initialize database
./setup_database.sh

# Start all services (rebuilds containers if needed)
docker compose up -d --build

# Or use the convenience script
./start_all.sh
```

### Required Environment Variables

Before running `docker compose`, you must set these variables in your `.env` file:

| Variable | Description | How to Generate |
|----------|-------------|-----------------|
| `POSTGRES_USER` | Database username | Choose a username |
| `POSTGRES_PASSWORD` | Database password | Generate: `openssl rand -base64 24` |
| `SECRET_KEY` | JWT signing key | Generate: `openssl rand -hex 32` |
| `KEYCLOAK_CLIENT_SECRET` | Keycloak client secret | Get from Keycloak admin console |

See `.env.docker.example` for all available configuration options.

4. **Access the platform**:
- Frontend: http://localhost:3000
- Backend API: http://localhost:8000
- API Docs: http://localhost:8000/docs

### Detailed Setup

See these guides for complete setup instructions:

- [Setup Prerequisites](SETUP_PREREQUISITES.md) - System requirements and dependencies
- [Proxmox Setup](PROXMOX_SETUP.md) - Connecting to your Proxmox cluster
- [Proxmox Configuration](PROXMOX_CONFIG.md) - Configuring Proxmox users and permissions

## Development

### Project Structure

```
NCR-Frontend-Refactor/
├── backend/              # FastAPI backend
│   ├── app/
│   │   ├── api/         # API routes
│   │   ├── core/        # Config, security, auth
│   │   ├── database/    # Models, schemas
│   │   └── services/    # Business logic
│   ├── alembic/         # Database migrations
│   └── requirements.txt
├── frontend/            # React frontend
│   ├── src/
│   │   ├── components/  # Reusable components
│   │   ├── pages/       # Page components
│   │   ├── services/    # API clients
│   │   ├── context/     # React context providers
│   │   └── hooks/       # Custom React hooks
│   └── package.json
├── docs/                # User guides
│   ├── STUDENT_GUIDE.md
│   ├── INSTRUCTOR_GUIDE.md
│   └── ADMIN_GUIDE.md
└── docker-compose.yml   # Service orchestration
```

### Running Locally

**Backend**:
```bash
cd backend
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt
uvicorn app.app_main:app --reload
```

**Frontend**:
```bash
cd frontend
npm install
npm run dev
```

**Database**:
```bash
docker-compose up -d postgres redis
```

### API Documentation

When the backend is running, visit:
- Swagger UI: http://localhost:8000/docs
- ReDoc: http://localhost:8000/redoc

All endpoints except `/api/v1/auth/login` require authentication.

## Configuration

### Backend (.env)

Key environment variables:

```env
# Database
DATABASE_URL=postgresql://user:pass@localhost/ncr_db

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379

# JWT Authentication
JWT_SECRET_KEY=<random-secret-key>
JWT_ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=1440

# Proxmox
PROXMOX_HOST=proxmox.example.com
PROXMOX_USER=ncr@pve
PROXMOX_PASSWORD=<proxmox-password>
PROXMOX_VERIFY_SSL=false

# Security
RATE_LIMIT_PER_MINUTE=100
RATE_LIMIT_PER_HOUR=1000
```

### Frontend (.env)

```env
VITE_API_URL=http://localhost:8000
VITE_WS_URL=ws://localhost:8000
```

## Deployment

### Production Checklist

Before deploying to production:

- [ ] Set strong JWT secret key
- [ ] Use SSL certificates (Let's Encrypt)
- [ ] Configure firewall rules
- [ ] Set up regular database backups
- [ ] Enable rate limiting
- [ ] Configure email notifications
- [ ] Set up monitoring and alerts
- [ ] Create admin user account
- [ ] Test VM creation and console access
- [ ] Document admin credentials securely

### Using Docker Compose

```bash
# Production deployment
docker-compose -f docker-compose.prod.yml up -d

# View logs
docker-compose logs -f

# Stop services
./stop_all.sh
```

### Reverse Proxy (Nginx)

Example nginx configuration:

```nginx
server {
    listen 80;
    server_name ncr.university.edu;
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl;
    server_name ncr.university.edu;

    ssl_certificate /etc/letsencrypt/live/ncr.university.edu/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/ncr.university.edu/privkey.pem;

    # Frontend
    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }

    # Backend API
    location /api {
        proxy_pass http://localhost:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }

    # WebSocket
    location /ws {
        proxy_pass http://localhost:8000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "Upgrade";
        proxy_set_header Host $host;
    }
}
```

## Monitoring

### Health Checks

The backend provides health check endpoints:

```bash
# Overall health
curl http://localhost:8000/api/health

# Database connectivity
curl http://localhost:8000/api/v1/monitoring/health/database

# Redis connectivity
curl http://localhost:8000/api/v1/monitoring/health/redis
```

### Metrics Dashboard

Instructors and admins can access the monitoring dashboard at `/monitoring` which shows:

- System metrics (CPU, memory, disk)
- VM statistics (total, running, uptime)
- User activity
- Alerts and warnings
- Health check status

### Logs

```bash
# All services
docker-compose logs -f

# Specific service
docker-compose logs -f backend
docker-compose logs -f frontend

# Backend application logs
tail -f backend/logs/app.log
```

## Troubleshooting

Common issues and solutions:

**Can't log in**
- Check backend is running: `docker-compose ps`
- Verify database connection in backend logs
- Confirm user exists in database

**VMs won't start**
- Check Proxmox is accessible from backend
- Verify Proxmox credentials in .env
- Check VM exists in Proxmox
- Review backend logs for Proxmox API errors

**Console won't connect**
- Ensure VM is running in Proxmox
- Check VNC port is accessible
- Try different browser (Chrome/Firefox recommended)
- Check browser console for errors

**Slow performance**
- Check how many VMs are running
- Monitor system resources (CPU, memory)
- Review database query performance
- Check Redis cache is working

See [Troubleshooting Guide](TROUBLESHOOTING.md) for more detailed solutions.

## Security

### Authentication
- JWT tokens with HttpOnly cookies
- CSRF protection on all state-changing operations
- Password hashing with bcrypt
- Session management via Redis

### Authorization
- Role-based access control (student, instructor, admin)
- Permission checks on every API endpoint
- Students can only access their own VMs
- Instructors limited to their courses

### Rate Limiting
- Login attempts: 5 per minute
- API calls: 100 per minute per user
- VM operations: 20 per minute per user
- Configurable per-endpoint limits

### Audit Logging
All actions are logged:
- User authentication
- VM operations
- Assignment submissions
- Admin actions
- Failed operations

### Best Practices
- Use strong JWT secret
- Enable SSL in production
- Keep dependencies updated
- Regular security audits
- Backup database regularly

## Testing

### Backend Tests

```bash
cd backend
pytest
pytest --cov=app  # With coverage
```

### Frontend Tests

```bash
cd frontend
npm test
npm run test:coverage
```

### Integration Tests

```bash
# End-to-end tests
cd frontend
npm run test:e2e
```

See [Testing Guide](TESTING_GUIDE.md) for comprehensive testing information.

## Maintenance

### Database Backups

```bash
# Backup
docker-compose exec -T postgres pg_dump -U ncr ncr_db > backup.sql

# Restore
cat backup.sql | docker-compose exec -T postgres psql -U ncr ncr_db
```

### Database Migrations

```bash
cd backend
alembic revision --autogenerate -m "Description"
alembic upgrade head
```

### Updating Dependencies

```bash
# Backend
cd backend
pip install -r requirements.txt --upgrade
pip freeze > requirements.txt

# Frontend
cd frontend
npm update
```

## Support and Documentation

### User Guides
- [Student Guide](docs/STUDENT_GUIDE.md) - For students using the platform
- [Instructor Guide](docs/INSTRUCTOR_GUIDE.md) - For instructors managing courses
- [Admin Guide](docs/ADMIN_GUIDE.md) - For platform administrators

### Technical Documentation
- [Troubleshooting Guide](TROUBLESHOOTING.md) - Common issues and solutions
- [Testing Guide](TESTING_GUIDE.md) - How to test the platform
- [Proxmox Setup](PROXMOX_SETUP.md) - Setting up Proxmox integration
- [Proxy Integration](PROXY_INTEGRATION.md) - Reverse proxy configuration
- [Multi-Protocol Console](MULTI_PROTOCOL_CONSOLE_GUIDE.md) - Console access details

### Getting Help

- Check the relevant user guide for your role
- Review troubleshooting documentation
- Check application logs for errors
- Open an issue on GitHub
- Contact your platform administrator

## Technology Stack

### Frontend
- React 18 + TypeScript
- Vite (build tool)
- React Query (server state)
- React Router (routing)
- Tailwind CSS (styling)
- Radix UI (components)
- Axios (HTTP client)
- noVNC (VNC client)
- xterm.js (terminal emulator)

### Backend
- Python 3.10+
- FastAPI (web framework)
- SQLAlchemy (ORM)
- Alembic (migrations)
- Pydantic (validation)
- Proxmoxer (Proxmox API)
- python-jose (JWT)
- bcrypt (password hashing)
- psutil (system metrics)

### Infrastructure
- PostgreSQL 15+ (database)
- Redis 7+ (cache/pub-sub)
- Proxmox VE 7+ (virtualization)
- Docker (containerization)
- Nginx (reverse proxy)

## Contributing

This platform is developed for the University of Nevada, Reno's cybersecurity program. For contributions or questions, contact the development team.

## License

[Specify license here]

## Credits

Developed for the University of Nevada, Reno Cybersecurity Program.

---

**Version**: 2.0.0 (Phase 2 Complete)
**Last Updated**: November 2025
