# NCR Platform - Operations Guide

This guide covers day-to-day operations, maintenance, and troubleshooting for the NCR platform.

## Table of Contents

1. [Daily Operations](#daily-operations)
2. [Service Management](#service-management)
3. [Backup & Recovery](#backup--recovery)
4. [Log Management](#log-management)
5. [Performance Tuning](#performance-tuning)
6. [Security Operations](#security-operations)
7. [Upgrade Procedures](#upgrade-procedures)
8. [Incident Response](#incident-response)
9. [Common Tasks](#common-tasks)

---

## Daily Operations

### Health Check Routine

Run these checks daily to ensure system health:

```bash
#!/bin/bash
# daily-health-check.sh

echo "=== NCR Platform Health Check ==="
echo "Date: $(date)"
echo ""

# Check container status
echo "Container Status:"
docker compose -f docker-compose.prod.yml ps

# Check disk space
echo ""
echo "Disk Usage:"
df -h | grep -E '^/dev|Filesystem'

# Check memory
echo ""
echo "Memory Usage:"
free -h

# Check recent errors
echo ""
echo "Recent Errors (last 10):"
docker compose -f docker-compose.prod.yml logs --tail=100 2>&1 | grep -i error | tail -10

# Check backup status
echo ""
echo "Latest Backups:"
ls -lht backups/postgres/ | head -3
ls -lht backups/redis/ | head -3
```

### Service Status Dashboard

```bash
# Quick status check
docker compose -f docker-compose.prod.yml ps --format "table {{.Name}}\t{{.Status}}\t{{.Ports}}"
```

---

## Service Management

### Starting Services

```bash
# Start all services
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d

# Start specific service
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d backend
```

### Stopping Services

```bash
# Stop all services (keeps data)
docker compose -f docker-compose.prod.yml stop

# Stop and remove containers (keeps volumes)
docker compose -f docker-compose.prod.yml down

# Stop specific service
docker compose -f docker-compose.prod.yml stop backend
```

### Restarting Services

```bash
# Restart all
docker compose -f docker-compose.prod.yml restart

# Restart specific service
docker compose -f docker-compose.prod.yml restart backend

# Graceful restart (zero downtime for nginx)
docker exec ncr-nginx nginx -s reload
```

### Scaling Services

```bash
# Scale backend workers (if configured)
docker compose -f docker-compose.prod.yml up -d --scale backend=3
```

### Viewing Service Logs

```bash
# All services (follow)
docker compose -f docker-compose.prod.yml logs -f

# Specific service
docker compose -f docker-compose.prod.yml logs -f backend

# Last N lines
docker compose -f docker-compose.prod.yml logs --tail=100 backend

# Since specific time
docker compose -f docker-compose.prod.yml logs --since="2025-01-01T00:00:00" backend
```

---

## Backup & Recovery

### Automated Backup Schedule

| Backup Type | Frequency | Retention | Script |
|-------------|-----------|-----------|--------|
| PostgreSQL | Daily 2 AM | 30 days | `backup-postgres.sh` |
| Redis | Every 6 hours | 7 days | `backup-redis.sh` |
| File uploads | Weekly | 90 days | Manual |

### Manual Backup

```bash
# PostgreSQL
./scripts/backup/backup-postgres.sh

# Redis
./scripts/backup/backup-redis.sh

# File uploads (if using local storage)
tar -czf backups/uploads_$(date +%Y%m%d).tar.gz uploads/
```

### Restore Procedures

#### PostgreSQL Restore

```bash
# List available backups
ls -la backups/postgres/

# Restore (interactive - will prompt for confirmation)
./scripts/backup/restore-postgres.sh backups/postgres/ncr_db_YYYYMMDD_HHMMSS.sql.gz
```

#### Redis Restore

```bash
# Stop Redis
docker compose -f docker-compose.prod.yml stop redis

# Copy backup file
gunzip -c backups/redis/redis_YYYYMMDD_HHMMSS.rdb.gz > /tmp/dump.rdb
docker cp /tmp/dump.rdb ncr-redis:/data/dump.rdb

# Start Redis
docker compose -f docker-compose.prod.yml start redis
```

### Backup Verification

```bash
# Verify PostgreSQL backup integrity
gzip -t backups/postgres/ncr_db_*.sql.gz && echo "Backup OK"

# Test restore to temporary database
docker exec ncr-postgres createdb -U ncr_user ncr_test
gunzip -c backups/postgres/latest.sql.gz | docker exec -i ncr-postgres psql -U ncr_user -d ncr_test
docker exec ncr-postgres dropdb -U ncr_user ncr_test
```

---

## Log Management

### Log Locations

| Service | Location | Format |
|---------|----------|--------|
| Nginx Access | `./nginx/logs/access.log` | Combined |
| Nginx Error | `./nginx/logs/error.log` | Error |
| Backend | Container: `/app/logs/` | JSON |
| PostgreSQL | Container logs | Text |

### Log Rotation

Docker handles log rotation automatically with these settings (in docker-compose.prod.yml):

```yaml
logging:
  driver: "json-file"
  options:
    max-size: "50m"
    max-file: "10"
```

### Analyzing Logs

```bash
# Count requests by status code
docker compose -f docker-compose.prod.yml logs nginx | grep -oE 'HTTP/[0-9.]+" [0-9]+' | sort | uniq -c | sort -rn

# Find slow requests (>1s)
docker compose -f docker-compose.prod.yml logs nginx | grep -E 'rt=[1-9][0-9]*\.[0-9]+'

# Search for errors
docker compose -f docker-compose.prod.yml logs --since="1h" | grep -i error

# Count requests per hour
docker compose -f docker-compose.prod.yml logs nginx | grep -oE '\[[0-9]+/[A-Za-z]+/[0-9]+:[0-9]+' | sort | uniq -c
```

### Clearing Logs

```bash
# Truncate container logs (requires restart)
truncate -s 0 $(docker inspect --format='{{.LogPath}}' ncr-backend)

# Clear nginx logs
> nginx/logs/access.log
> nginx/logs/error.log
docker exec ncr-nginx nginx -s reopen
```

---

## Performance Tuning

### Database Optimization

```bash
# Run VACUUM and ANALYZE
docker exec ncr-postgres psql -U ncr_user -d ncr_db -c "VACUUM ANALYZE;"

# Check table sizes
docker exec ncr-postgres psql -U ncr_user -d ncr_db -c "
SELECT schemaname, tablename,
       pg_size_pretty(pg_total_relation_size(schemaname || '.' || tablename)) as size
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY pg_total_relation_size(schemaname || '.' || tablename) DESC;"

# Check slow queries (if pg_stat_statements enabled)
docker exec ncr-postgres psql -U ncr_user -d ncr_db -c "
SELECT query, calls, mean_time, total_time
FROM pg_stat_statements
ORDER BY mean_time DESC
LIMIT 10;"
```

### Redis Optimization

```bash
# Check memory usage
docker exec ncr-redis redis-cli INFO memory

# Check key count
docker exec ncr-redis redis-cli DBSIZE

# Find large keys
docker exec ncr-redis redis-cli --bigkeys
```

### Backend Tuning

Adjust worker count in `docker-compose.prod.yml`:

```yaml
command: >
  gunicorn app_main:app
  --workers 4          # Adjust based on CPU cores
  --worker-class uvicorn.workers.UvicornWorker
  --timeout 120
```

Formula: `workers = (2 * CPU cores) + 1`

---

## Security Operations

### SSL Certificate Renewal

```bash
# Check certificate expiry
openssl x509 -in nginx/ssl/fullchain.pem -noout -dates

# Renew Let's Encrypt
certbot renew

# Copy new certificates
cp /etc/letsencrypt/live/ncr.example.edu/fullchain.pem nginx/ssl/
cp /etc/letsencrypt/live/ncr.example.edu/privkey.pem nginx/ssl/

# Reload nginx
docker exec ncr-nginx nginx -s reload
```

### Password Rotation

```bash
# Generate new PostgreSQL password
NEW_PASS=$(openssl rand -base64 24)

# Update in database
docker exec ncr-postgres psql -U ncr_user -d postgres -c "ALTER USER ncr_user PASSWORD '$NEW_PASS';"

# Update .env.prod
sed -i "s/POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=$NEW_PASS/" .env.prod

# Restart backend
docker compose -f docker-compose.prod.yml restart backend
```

### Security Audit

```bash
# Check for exposed ports
docker ps --format "{{.Names}}: {{.Ports}}"

# Review recent failed logins (from audit logs)
docker exec ncr-backend grep "LOGIN_FAILURE" /app/logs/audit.log | tail -20

# Check for locked accounts
docker exec ncr-postgres psql -U ncr_user -d ncr_db -c "
SELECT username, is_active FROM users WHERE is_active = false;"
```

---

## Upgrade Procedures

### Standard Upgrade

```bash
# 1. Create backup
./scripts/backup/backup-postgres.sh

# 2. Pull latest code
git pull origin main

# 3. Stop services
docker compose -f docker-compose.prod.yml stop

# 4. Rebuild images
docker compose -f docker-compose.prod.yml build

# 5. Run migrations (if any)
docker compose -f docker-compose.prod.yml run --rm backend alembic upgrade head

# 6. Start services
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d

# 7. Verify
docker compose -f docker-compose.prod.yml ps
curl -k https://localhost/health
```

### Rollback Procedure

```bash
# 1. Stop services
docker compose -f docker-compose.prod.yml stop

# 2. Checkout previous version
git checkout v1.0.0  # or specific commit

# 3. Rebuild
docker compose -f docker-compose.prod.yml build

# 4. Restore database if needed
./scripts/backup/restore-postgres.sh backups/postgres/pre-upgrade-backup.sql.gz

# 5. Start services
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d
```

---

## Incident Response

### Service Down

```bash
# 1. Identify the problem
docker compose -f docker-compose.prod.yml ps
docker compose -f docker-compose.prod.yml logs --tail=50

# 2. Restart affected service
docker compose -f docker-compose.prod.yml restart <service>

# 3. If restart fails, check resources
docker stats --no-stream
df -h

# 4. Check for full disk
docker system df
docker system prune -f  # Clean up if needed
```

### Database Issues

```bash
# Check PostgreSQL status
docker exec ncr-postgres pg_isready

# Check active connections
docker exec ncr-postgres psql -U ncr_user -d ncr_db -c "SELECT count(*) FROM pg_stat_activity;"

# Kill idle connections
docker exec ncr-postgres psql -U ncr_user -d ncr_db -c "
SELECT pg_terminate_backend(pid)
FROM pg_stat_activity
WHERE state = 'idle'
AND query_start < NOW() - INTERVAL '1 hour';"
```

### High Memory Usage

```bash
# Check which container is using memory
docker stats --no-stream

# Restart the heavy container
docker compose -f docker-compose.prod.yml restart backend

# Clear Redis cache if needed
docker exec ncr-redis redis-cli FLUSHDB
```

---

## Common Tasks

### Add New User (Admin)

```bash
docker exec -it ncr-postgres psql -U ncr_user -d ncr_db -c "
INSERT INTO users (username, password, first_name, last_name, email, role, is_active)
VALUES ('newadmin', 'hashed_password', 'Admin', 'User', 'admin@example.edu', 'ADMIN', true);"
```

### Reset User Password

```bash
# This should be done through the application, but in emergencies:
docker exec ncr-postgres psql -U ncr_user -d ncr_db -c "
UPDATE users SET password = 'new_hashed_password' WHERE username = 'target_user';"
```

### Export Data

```bash
# Export users to CSV
docker exec ncr-postgres psql -U ncr_user -d ncr_db -c "
COPY (SELECT id, username, email, role FROM users) TO STDOUT WITH CSV HEADER;" > users_export.csv

# Export grades
docker exec ncr-postgres psql -U ncr_user -d ncr_db -c "
COPY (SELECT * FROM grades) TO STDOUT WITH CSV HEADER;" > grades_export.csv
```

### Clear Application Cache

```bash
# Clear Redis cache
docker exec ncr-redis redis-cli FLUSHDB

# Clear rate limiting data
docker exec ncr-redis redis-cli KEYS "ratelimit:*" | xargs docker exec ncr-redis redis-cli DEL
```

### Check API Usage

```bash
# Count API requests by endpoint (last hour)
docker compose -f docker-compose.prod.yml logs --since="1h" nginx | \
  grep -oE 'GET|POST|PUT|DELETE [^ ]+' | sort | uniq -c | sort -rn | head -20
```

---

## Maintenance Windows

### Scheduled Maintenance

```bash
# 1. Notify users (if notification system available)

# 2. Enable maintenance mode (serve static page)
# Create maintenance.html and update nginx config

# 3. Stop backend
docker compose -f docker-compose.prod.yml stop backend

# 4. Perform maintenance

# 5. Start backend
docker compose -f docker-compose.prod.yml start backend

# 6. Verify and disable maintenance mode
```

### Recommended Maintenance Schedule

| Task | Frequency | Command |
|------|-----------|---------|
| Database VACUUM | Weekly | `docker exec ncr-postgres vacuumdb -U ncr_user -d ncr_db` |
| Log cleanup | Monthly | Clear old logs |
| Security updates | As needed | OS and Docker updates |
| Backup verification | Monthly | Test restore |
| SSL renewal check | Monthly | Check certificate expiry |

---

*Last updated: January 2026*
