# NCR Platform - Production Deployment Guide

This guide covers deploying the Nevada Cyber Range (NCR) platform to a production environment.

## Table of Contents

1. [Prerequisites](#prerequisites)
2. [Server Requirements](#server-requirements)
3. [Quick Start](#quick-start)
4. [Detailed Setup](#detailed-setup)
5. [SSL Certificate Setup](#ssl-certificate-setup)
6. [Environment Configuration](#environment-configuration)
7. [Database Setup](#database-setup)
8. [Starting Services](#starting-services)
9. [Verification](#verification)
10. [Backup Configuration](#backup-configuration)
11. [Monitoring](#monitoring)
12. [Troubleshooting](#troubleshooting)

---

## Prerequisites

### Required Software

| Software | Version | Purpose |
|----------|---------|---------|
| Docker | 24.0+ | Container runtime |
| Docker Compose | 2.20+ | Container orchestration |
| Git | 2.30+ | Source code management |

### External Services

| Service | Purpose | Required |
|---------|---------|----------|
| Keycloak | Authentication/SSO | Yes |
| Proxmox VE | VM virtualization | Yes |
| SMTP Server | Email notifications | Optional |
| S3-compatible storage | File storage | Optional |

---

## Server Requirements

### Minimum (Development/Testing)

- **CPU**: 4 cores
- **RAM**: 8 GB
- **Storage**: 50 GB SSD
- **Network**: 100 Mbps

### Recommended (Production)

- **CPU**: 8+ cores
- **RAM**: 16+ GB
- **Storage**: 200+ GB SSD
- **Network**: 1 Gbps

### Container Resource Allocation

| Service | CPU Limit | Memory Limit |
|---------|-----------|--------------|
| Nginx | 1 core | 256 MB |
| Backend | 2 cores | 1 GB |
| PostgreSQL | 2 cores | 1 GB |
| Redis | 1 core | 512 MB |
| Proxy | 1 core | 512 MB |

---

## Quick Start

```bash
# 1. Clone the repository
git clone https://github.com/Herweg-Jake/NCR-Frontend-Refactor.git
cd NCR-Frontend-Refactor

# 2. Copy and configure environment
cp .env.prod.example .env.prod
nano .env.prod  # Edit with your values

# 3. Set up SSL certificates (see SSL section below)
mkdir -p nginx/ssl
# Copy your certificates to nginx/ssl/

# 4. Build and start services
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build

# 5. Verify deployment
docker compose -f docker-compose.prod.yml ps
curl -k https://localhost/health
```

---

## Detailed Setup

### Step 1: Clone Repository

```bash
git clone https://github.com/Herweg-Jake/NCR-Frontend-Refactor.git
cd NCR-Frontend-Refactor
```

### Step 2: Create Directory Structure

```bash
# Create required directories
mkdir -p nginx/ssl nginx/logs
mkdir -p backups/postgres backups/redis
mkdir -p logs
```

### Step 3: Configure Environment

```bash
# Copy the example environment file
cp .env.prod.example .env.prod

# Generate secure secrets
echo "SECRET_KEY=$(openssl rand -hex 32)" >> .env.prod
echo "POSTGRES_PASSWORD=$(openssl rand -base64 24)" >> .env.prod

# Edit the configuration
nano .env.prod
```

### Required Environment Variables

| Variable | Description | Example |
|----------|-------------|---------|
| `POSTGRES_USER` | Database username | `ncr_user` |
| `POSTGRES_PASSWORD` | Database password | (generated) |
| `SECRET_KEY` | Application secret | (generated) |
| `FRONTEND_URL` | Public URL | `https://ncr.example.edu` |
| `KEYCLOAK_URL` | Keycloak server | `https://auth.example.edu` |
| `KEYCLOAK_CLIENT_SECRET` | Keycloak client secret | (from Keycloak) |
| `PVE_HOST` | Proxmox server | `pve.example.edu` |
| `PVE_USER` | Proxmox API user | `api@pam` |
| `PVE_PASSWORD` | Proxmox API password | (your password) |

---

## SSL Certificate Setup

### Option A: Let's Encrypt (Recommended)

```bash
# Install certbot
apt-get update && apt-get install -y certbot

# Stop nginx if running
docker compose -f docker-compose.prod.yml stop nginx

# Generate certificate
certbot certonly --standalone \
  -d ncr.example.edu \
  --email admin@example.edu \
  --agree-tos \
  --no-eff-email

# Copy certificates
cp /etc/letsencrypt/live/ncr.example.edu/fullchain.pem nginx/ssl/
cp /etc/letsencrypt/live/ncr.example.edu/privkey.pem nginx/ssl/

# Set permissions
chmod 600 nginx/ssl/privkey.pem
```

### Option B: Self-Signed (Testing Only)

```bash
# Generate self-signed certificate
openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
  -keyout nginx/ssl/privkey.pem \
  -out nginx/ssl/fullchain.pem \
  -subj "/CN=ncr.example.edu"

chmod 600 nginx/ssl/privkey.pem
```

### Option C: No SSL (Development Only)

For development without SSL:

```bash
# Use the non-SSL configuration
cp nginx/conf.d/default-nossl.conf.example nginx/conf.d/default.conf
rm nginx/conf.d/default.conf.bak 2>/dev/null || true
```

### Certificate Renewal (Let's Encrypt)

Add to crontab for automatic renewal:

```bash
# Edit crontab
crontab -e

# Add this line (runs twice daily)
0 0,12 * * * certbot renew --quiet && docker compose -f /path/to/docker-compose.prod.yml restart nginx
```

---

## Environment Configuration

### Complete .env.prod Example

```bash
# Application
VERSION=latest
ENVIRONMENT=production

# Database
POSTGRES_USER=ncr_user
POSTGRES_PASSWORD=your_secure_password_here
POSTGRES_DB=ncr_db

# Security
SECRET_KEY=your_64_char_hex_secret_here

# URLs
FRONTEND_URL=https://ncr.example.edu
CORS_ORIGINS=["https://ncr.example.edu"]

# Keycloak
KEYCLOAK_URL=https://auth.example.edu
KEYCLOAK_REALM=ncr
KEYCLOAK_CLIENT_ID=ncr-client
KEYCLOAK_CLIENT_SECRET=your_keycloak_secret
KEYCLOAK_REDIRECT_URI=https://ncr.example.edu/auth/callback

# Proxmox
PVE_HOST=pve.example.edu
PVE_USER=api@pam
PVE_PASSWORD=your_proxmox_password
PVE_VERIFY_SSL=true

# Email (optional)
EMAIL_ENABLED=true
SMTP_HOST=smtp.example.edu
SMTP_PORT=587
SMTP_USER=noreply@example.edu
SMTP_PASSWORD=smtp_password
EMAIL_FROM_ADDRESS=noreply@example.edu

# Features
WEBHOOKS_ENABLED=true
FILE_STORAGE_TYPE=local
```

---

## Database Setup

### Initial Setup

The database is automatically created on first run. To initialize with sample data:

```bash
# Connect to database
docker exec -it ncr-postgres psql -U ncr_user -d ncr_db

# Run any initialization scripts
\i /docker-entrypoint-initdb.d/init.sql
```

### Database Migrations

```bash
# Run migrations (if using Alembic)
docker exec -it ncr-backend alembic upgrade head
```

---

## Starting Services

### Start All Services

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d
```

### Start with Build

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
```

### View Logs

```bash
# All services
docker compose -f docker-compose.prod.yml logs -f

# Specific service
docker compose -f docker-compose.prod.yml logs -f backend
```

### Stop Services

```bash
docker compose -f docker-compose.prod.yml down
```

### Restart Services

```bash
docker compose -f docker-compose.prod.yml restart
```

---

## Verification

### Check Service Status

```bash
docker compose -f docker-compose.prod.yml ps
```

Expected output:
```
NAME            STATUS                   PORTS
ncr-nginx       Up (healthy)             0.0.0.0:80->80/tcp, 0.0.0.0:443->443/tcp
ncr-backend     Up (healthy)
ncr-postgres    Up (healthy)
ncr-redis       Up (healthy)
ncr-proxy       Up (healthy)
```

### Health Checks

```bash
# Nginx
curl -k https://localhost/health

# Backend API
curl -k https://localhost/api/v1/health

# Direct backend check
docker exec ncr-backend curl http://localhost:8000/health
```

### API Documentation

Access the API documentation at:
- Swagger UI: `https://your-domain/docs`
- ReDoc: `https://your-domain/redoc`

---

## Backup Configuration

### Automated Backups

Set up cron jobs for automated backups:

```bash
# Edit crontab
crontab -e

# Add backup jobs
# PostgreSQL - Daily at 2 AM, keep 30 days
0 2 * * * /path/to/NCR-Frontend-Refactor/scripts/backup/backup-postgres.sh 30 >> /var/log/ncr-backup.log 2>&1

# Redis - Every 6 hours, keep 7 days
0 */6 * * * /path/to/NCR-Frontend-Refactor/scripts/backup/backup-redis.sh 7 >> /var/log/ncr-backup.log 2>&1
```

### Manual Backup

```bash
# PostgreSQL
./scripts/backup/backup-postgres.sh

# Redis
./scripts/backup/backup-redis.sh
```

### Restore from Backup

```bash
# List available backups
ls -la backups/postgres/

# Restore (will prompt for confirmation)
./scripts/backup/restore-postgres.sh backups/postgres/ncr_db_20250101_020000.sql.gz
```

---

## Monitoring

### Container Logs

```bash
# Real-time logs
docker compose -f docker-compose.prod.yml logs -f

# Last 100 lines
docker compose -f docker-compose.prod.yml logs --tail=100
```

### Resource Usage

```bash
# Container stats
docker stats

# Disk usage
docker system df
```

### Log Files

Logs are stored in:
- Nginx: `./nginx/logs/`
- Backend: Inside container at `/app/logs/`

---

## Troubleshooting

### Common Issues

#### Container Won't Start

```bash
# Check logs
docker compose -f docker-compose.prod.yml logs backend

# Check configuration
docker compose -f docker-compose.prod.yml config
```

#### Database Connection Failed

```bash
# Check PostgreSQL is running
docker exec ncr-postgres pg_isready

# Check connection from backend
docker exec ncr-backend python -c "from app.database import engine; print(engine.connect())"
```

#### SSL Certificate Issues

```bash
# Check certificate
openssl x509 -in nginx/ssl/fullchain.pem -text -noout

# Verify nginx config
docker exec ncr-nginx nginx -t
```

#### Permission Denied

```bash
# Fix file permissions
chmod 600 nginx/ssl/privkey.pem
chmod 755 scripts/backup/*.sh
```

### Reset Everything

```bash
# Stop all containers
docker compose -f docker-compose.prod.yml down

# Remove volumes (WARNING: Deletes all data!)
docker compose -f docker-compose.prod.yml down -v

# Rebuild and start
docker compose -f docker-compose.prod.yml up -d --build
```

---

## Security Checklist

Before going live, verify:

- [ ] SSL certificate installed and valid
- [ ] Strong passwords generated for all services
- [ ] CORS origins configured correctly
- [ ] Firewall rules configured (ports 80, 443 only)
- [ ] Database not exposed externally
- [ ] Backup scripts configured and tested
- [ ] Log rotation configured
- [ ] Keycloak properly configured
- [ ] Rate limiting enabled in Nginx

---

## Support

For issues and questions:
- GitHub Issues: https://github.com/Herweg-Jake/NCR-Frontend-Refactor/issues
- Documentation: `./docs/`

---

*Last updated: January 2026*
