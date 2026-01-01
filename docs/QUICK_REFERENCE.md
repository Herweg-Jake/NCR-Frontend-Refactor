# NCR Platform - Quick Reference Card

Quick reference for common operations and commands.

---

## Service Commands

| Action | Command |
|--------|---------|
| Start all | `docker compose -f docker-compose.prod.yml --env-file .env.prod up -d` |
| Stop all | `docker compose -f docker-compose.prod.yml stop` |
| Restart all | `docker compose -f docker-compose.prod.yml restart` |
| View status | `docker compose -f docker-compose.prod.yml ps` |
| View logs | `docker compose -f docker-compose.prod.yml logs -f` |
| Rebuild | `docker compose -f docker-compose.prod.yml up -d --build` |

---

## Service-Specific Commands

```bash
# Backend
docker compose -f docker-compose.prod.yml logs -f backend
docker compose -f docker-compose.prod.yml restart backend

# Database
docker exec ncr-postgres psql -U ncr_user -d ncr_db
docker exec ncr-postgres pg_isready

# Redis
docker exec ncr-redis redis-cli INFO
docker exec ncr-redis redis-cli DBSIZE

# Nginx
docker exec ncr-nginx nginx -t
docker exec ncr-nginx nginx -s reload
```

---

## Health Checks

```bash
# Quick health check
curl -k https://localhost/health

# API health
curl -k https://localhost/api/v1/health

# Container status
docker stats --no-stream
```

---

## Backup & Restore

```bash
# Create PostgreSQL backup
./scripts/backup/backup-postgres.sh

# Create Redis backup
./scripts/backup/backup-redis.sh

# Restore database
./scripts/backup/restore-postgres.sh backups/postgres/<backup_file>.sql.gz

# List backups
ls -la backups/postgres/
ls -la backups/redis/
```

---

## Database Operations

```bash
# Connect to database
docker exec -it ncr-postgres psql -U ncr_user -d ncr_db

# Run migrations
docker exec ncr-backend alembic upgrade head

# Check connections
docker exec ncr-postgres psql -U ncr_user -d ncr_db -c "SELECT count(*) FROM pg_stat_activity;"

# Vacuum/analyze
docker exec ncr-postgres psql -U ncr_user -d ncr_db -c "VACUUM ANALYZE;"
```

---

## Cache Operations

```bash
# Clear all cache
docker exec ncr-redis redis-cli FLUSHDB

# Check memory
docker exec ncr-redis redis-cli INFO memory

# Find large keys
docker exec ncr-redis redis-cli --bigkeys
```

---

## SSL Certificate

```bash
# Check expiry
openssl x509 -in nginx/ssl/fullchain.pem -noout -dates

# Renew (Let's Encrypt)
certbot renew
cp /etc/letsencrypt/live/ncr.example.edu/fullchain.pem nginx/ssl/
cp /etc/letsencrypt/live/ncr.example.edu/privkey.pem nginx/ssl/
docker exec ncr-nginx nginx -s reload
```

---

## Troubleshooting

### Container Won't Start
```bash
docker compose -f docker-compose.prod.yml logs <service>
docker compose -f docker-compose.prod.yml config
```

### Database Connection Issues
```bash
docker exec ncr-postgres pg_isready
docker exec ncr-postgres psql -U ncr_user -d ncr_db -c "SELECT 1;"
```

### High Memory Usage
```bash
docker stats --no-stream
docker compose -f docker-compose.prod.yml restart backend
```

### Disk Space Issues
```bash
df -h
docker system df
docker system prune -f
```

---

## Important Paths

| Resource | Location |
|----------|----------|
| Logs (Nginx) | `./nginx/logs/` |
| Logs (Backend) | Container: `/app/logs/` |
| Backups (DB) | `./backups/postgres/` |
| Backups (Redis) | `./backups/redis/` |
| SSL Certs | `./nginx/ssl/` |
| Uploads | `./uploads/` |

---

## API Endpoints

| Endpoint | Description |
|----------|-------------|
| `GET /health` | System health check |
| `GET /api/v1/health` | API health check |
| `GET /docs` | Swagger UI |
| `GET /redoc` | ReDoc documentation |

---

## Environment Variables (Required)

| Variable | Description |
|----------|-------------|
| `POSTGRES_PASSWORD` | Database password |
| `SECRET_KEY` | Application secret (64 hex chars) |
| `KEYCLOAK_URL` | Authentication server |
| `KEYCLOAK_CLIENT_SECRET` | Keycloak client secret |
| `PVE_HOST` | Proxmox VE server |
| `PVE_PASSWORD` | Proxmox API password |

---

## Emergency Procedures

### Full System Restart
```bash
docker compose -f docker-compose.prod.yml down
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d
```

### Rollback to Previous Version
```bash
docker compose -f docker-compose.prod.yml stop
git checkout <previous_tag>
docker compose -f docker-compose.prod.yml build
./scripts/backup/restore-postgres.sh backups/postgres/pre-upgrade.sql.gz
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d
```

### Kill All Connections & Restart
```bash
docker exec ncr-postgres psql -U ncr_user -d postgres -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = 'ncr_db' AND pid <> pg_backend_pid();"
docker compose -f docker-compose.prod.yml restart
```

---

*Quick Reference v1.0 - January 2026*
