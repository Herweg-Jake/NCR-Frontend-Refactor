# NCR Platform Quick Start Guide

Get the NCR Platform running in minutes with these simple steps.

---

## Prerequisites

- **Docker** (v20.10+) and **Docker Compose** (v2.0+)
- **Node.js** (v18+) for frontend development
- **Python** (v3.11+) for backend development (optional, Docker handles this)
- **Git** for version control

### Verify Prerequisites

```bash
docker --version        # Should be 20.10+
docker compose version  # Should be 2.0+
node --version          # Should be 18+
```

---

## Quick Start (5 minutes)

### Option 1: Using Make (Recommended)

```bash
# Clone the repository
git clone https://github.com/Herweg-Jake/NCR-Frontend-Refactor.git
cd NCR-Frontend-Refactor

# Run setup (creates .env files, installs dependencies)
make setup

# Start development environment
make dev

# Verify everything works
make health
```

### Option 2: Manual Setup

```bash
# Clone the repository
git clone https://github.com/Herweg-Jake/NCR-Frontend-Refactor.git
cd NCR-Frontend-Refactor

# Copy environment file
cp .env.development .env.docker

# Start services
docker compose --env-file .env.docker up -d

# Check status
docker compose ps
```

---

## Access the Application

Once running, access these URLs:

| Service | URL | Description |
|---------|-----|-------------|
| Backend API | http://localhost:8000 | FastAPI backend |
| API Documentation | http://localhost:8000/docs | Swagger UI |
| Health Check | http://localhost:8000/health | Service health |
| Frontend | http://localhost:3000 | React app (if running) |

---

## Common Commands

### Using Make

```bash
make dev            # Start development environment
make dev-down       # Stop all services
make dev-logs       # View logs (all services)
make dev-restart    # Restart services
make dev-rebuild    # Rebuild and restart

make test           # Run all tests
make lint           # Run linters
make security-scan  # Run security checks

make db-shell       # Open PostgreSQL shell
make redis-shell    # Open Redis CLI
make shell          # Open bash in backend container

make health         # Check service health
make verify         # Full installation verification
make clean          # Stop and remove containers
```

### Using Docker Compose Directly

```bash
# Start services
docker compose --env-file .env.docker up -d

# View logs
docker compose logs -f

# Stop services
docker compose down

# Rebuild a specific service
docker compose build backend
docker compose up -d backend
```

---

## Development Workflow

### Backend Development

The backend automatically reloads when you change files:

```bash
# Make changes to backend/app/*.py
# Changes are automatically applied (hot reload)

# View backend logs
make dev-logs-backend

# Run backend tests
make test-backend

# Access Python shell in container
make shell
python -c "from app.database.models import User; print('Models loaded!')"
```

### Frontend Development

```bash
# Start frontend development server
cd frontend
npm install
npm run dev

# In another terminal, run tests
npm test

# Build for production
npm run build
```

---

## Database Operations

```bash
# Connect to PostgreSQL
make db-shell

# Common SQL commands
\dt                    # List tables
\d+ users              # Describe users table
SELECT * FROM users;   # Query users

# Reset database (WARNING: destroys data)
make db-reset
```

---

## Testing

```bash
# Run all tests
make test

# Run specific test suites
make test-backend       # Backend unit tests
make test-frontend      # Frontend unit tests
make test-integration   # Integration tests (requires Docker)
make test-e2e           # End-to-end tests

# Run with coverage
make test-coverage
```

---

## Troubleshooting

### Services Won't Start

```bash
# Check Docker status
docker compose ps

# View logs for specific service
docker compose logs backend

# Rebuild if needed
make dev-rebuild
```

### Database Connection Issues

```bash
# Check PostgreSQL is running
docker compose exec postgres pg_isready

# Reset database
make db-reset
```

### Port Conflicts

If ports are in use, modify `.env.docker`:

```bash
BACKEND_PORT=8001      # Default: 8000
POSTGRES_PORT=5433     # Default: 5432
REDIS_PORT=6380        # Default: 6379
```

### Environment Variables Not Loading

```bash
# Verify .env file exists
ls -la .env.docker

# Check loaded variables
docker compose config
```

---

## Project Structure

```
NCR-Frontend-Refactor/
├── backend/                 # FastAPI backend
│   ├── app/                 # Application code
│   │   ├── api/             # API endpoints
│   │   ├── core/            # Core services
│   │   ├── database/        # Database models
│   │   └── ...
│   ├── tests/               # Backend tests
│   └── requirements.txt     # Python dependencies
├── frontend/                # React frontend
│   ├── src/                 # Source code
│   ├── e2e/                 # E2E tests
│   └── package.json         # Node dependencies
├── nginx/                   # Nginx configuration
├── scripts/                 # Utility scripts
├── docs/                    # Documentation
├── docker-compose.yml       # Development Docker config
├── docker-compose.prod.yml  # Production Docker config
├── Makefile                 # Make commands
└── .env.development         # Development environment template
```

---

## Authentication

### Development Mode

In development, use the dev auth endpoint:

```bash
# Login as a test user
curl -X POST http://localhost:8000/api/v1/auth/login-dev \
  -H "Content-Type: application/json" \
  -d '{"username": "testuser", "password": "testpass"}'
```

### Creating Test Users

```bash
# Open database shell
make db-shell

# Insert test user
INSERT INTO users (username, email, password, first_name, last_name, role)
VALUES ('testuser', 'test@example.com', 'testpass', 'Test', 'User', 'student');
```

---

## Next Steps

1. **Read the full documentation**: See `docs/` directory
2. **Set up pre-commit hooks**: `pip install pre-commit && pre-commit install`
3. **Configure Keycloak**: For production authentication
4. **Set up Proxmox**: For VM management features

---

## Getting Help

- **Documentation**: `docs/` directory
- **API Docs**: http://localhost:8000/docs (when running)
- **Issues**: [GitHub Issues](https://github.com/Herweg-Jake/NCR-Frontend-Refactor/issues)

---

## Security Notes

⚠️ **Important**: The `.env.development` file contains development-only credentials.

For production:
1. Generate a strong SECRET_KEY: `openssl rand -hex 32`
2. Use strong database passwords
3. Configure proper Keycloak authentication
4. Enable HTTPS with valid certificates
5. Review `docs/DEPLOYMENT.md` for production setup
