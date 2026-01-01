# NCR Platform Operational Runbook

Step-by-step procedures for handling common operational issues and incidents.

---

## Table of Contents

- [Incident Classification](#incident-classification)
- [Runbook: Service Outage](#runbook-service-outage)
- [Runbook: Database Issues](#runbook-database-issues)
- [Runbook: High Resource Usage](#runbook-high-resource-usage)
- [Runbook: Authentication Failures](#runbook-authentication-failures)
- [Runbook: VM Operations Failures](#runbook-vm-operations-failures)
- [Runbook: SSL Certificate Issues](#runbook-ssl-certificate-issues)
- [Runbook: Backup Failures](#runbook-backup-failures)
- [Runbook: Security Incidents](#runbook-security-incidents)
- [Escalation Procedures](#escalation-procedures)

---

## Incident Classification

| Severity | Description | Response Time | Examples |
|----------|-------------|---------------|----------|
| P1 - Critical | Complete service outage | 15 min | All users unable to access |
| P2 - High | Major feature unavailable | 1 hour | VM operations failing |
| P3 - Medium | Degraded performance | 4 hours | Slow response times |
| P4 - Low | Minor issues | 24 hours | UI glitches |

---

## Runbook: Service Outage

### Symptoms
- Health check returning errors
- Users unable to access the platform
- External monitoring alerts

### Diagnosis

```bash
# Step 1: Check all container status
docker compose -f docker-compose.prod.yml ps

# Step 2: Check recent logs
docker compose -f docker-compose.prod.yml logs --tail=100

# Step 3: Check system resources
docker stats --no-stream

# Step 4: Check disk space
df -h

# Step 5: Check network
curl -I https://localhost/api/v1/monitoring/health
```

### Resolution

#### If containers are stopped:
```bash
# Restart all services
docker compose -f docker-compose.prod.yml up -d

# Wait for health checks
sleep 30

# Verify
docker compose -f docker-compose.prod.yml ps
curl https://localhost/api/v1/monitoring/health
```

#### If containers are restarting (crash loop):
```bash
# Check logs for the failing container
docker compose -f docker-compose.prod.yml logs backend --tail=200

# Common causes:
# - Database connection issues -> check postgres
# - Missing environment variables -> check .env.prod
# - Out of memory -> increase limits or restart

# Try restarting just the problematic service
docker compose -f docker-compose.prod.yml restart backend
```

#### If nginx is failing:
```bash
# Test nginx configuration
docker exec ncr-nginx nginx -t

# Check nginx logs
docker compose -f docker-compose.prod.yml logs nginx --tail=100

# Common issues:
# - SSL certificate expired -> renew certificate
# - Configuration syntax error -> fix and reload
```

### Post-Incident
- [ ] Document timeline in incident log
- [ ] Identify root cause
- [ ] Create action items to prevent recurrence
- [ ] Update monitoring if needed

---

## Runbook: Database Issues

### Symptoms
- "Database connection failed" errors
- Slow queries
- Connection timeout errors

### Diagnosis

```bash
# Step 1: Check PostgreSQL is running
docker compose -f docker-compose.prod.yml ps postgres

# Step 2: Test connection
docker exec ncr-postgres pg_isready

# Step 3: Check connections
docker exec ncr-postgres psql -U ncr_user -d ncr_db -c \
  "SELECT count(*) as total, state FROM pg_stat_activity GROUP BY state;"

# Step 4: Check for locks
docker exec ncr-postgres psql -U ncr_user -d ncr_db -c \
  "SELECT pid, now() - pg_stat_activity.query_start AS duration, query
   FROM pg_stat_activity
   WHERE state != 'idle'
   ORDER BY duration DESC
   LIMIT 10;"

# Step 5: Check disk space for database
docker exec ncr-postgres psql -U ncr_user -d ncr_db -c \
  "SELECT pg_size_pretty(pg_database_size('ncr_db'));"
```

### Resolution

#### Connection pool exhausted:
```bash
# Terminate idle connections
docker exec ncr-postgres psql -U ncr_user -d postgres -c \
  "SELECT pg_terminate_backend(pid)
   FROM pg_stat_activity
   WHERE datname = 'ncr_db'
   AND state = 'idle'
   AND query_start < now() - interval '10 minutes';"

# Restart backend to reset connection pool
docker compose -f docker-compose.prod.yml restart backend
```

#### Long-running queries:
```bash
# Find and kill long-running queries
docker exec ncr-postgres psql -U ncr_user -d ncr_db -c \
  "SELECT pg_terminate_backend(pid)
   FROM pg_stat_activity
   WHERE duration > interval '5 minutes'
   AND state = 'active';"
```

#### Database corruption:
```bash
# Stop all services
docker compose -f docker-compose.prod.yml stop backend

# Check database integrity
docker exec ncr-postgres psql -U ncr_user -d ncr_db -c "VACUUM ANALYZE;"

# If corruption detected, restore from backup
./scripts/backup/restore-postgres.sh backups/postgres/latest.sql.gz
```

---

## Runbook: High Resource Usage

### Symptoms
- Slow response times
- CPU/Memory alerts firing
- Container OOM kills

### Diagnosis

```bash
# Step 1: Check container resources
docker stats --no-stream

# Step 2: Check host resources
free -h
df -h
top -b -n 1 | head -20

# Step 3: Check for memory leaks
docker exec ncr-backend ps aux --sort=-%mem | head -10

# Step 4: Check for CPU-intensive processes
docker exec ncr-backend ps aux --sort=-%cpu | head -10
```

### Resolution

#### High CPU:
```bash
# Identify the cause
docker exec ncr-backend top -b -n 1 | head -20

# If it's the application:
# - Check for infinite loops in logs
# - Look for expensive database queries
# - Consider scaling horizontally

# Restart to recover
docker compose -f docker-compose.prod.yml restart backend
```

#### High Memory:
```bash
# Check memory usage breakdown
docker exec ncr-backend cat /proc/meminfo

# Clear Redis cache if needed
docker exec ncr-redis redis-cli FLUSHDB

# Restart services to free memory
docker compose -f docker-compose.prod.yml restart
```

#### High Disk Usage:
```bash
# Find large files
docker exec ncr-backend find /app -type f -size +100M

# Clean up old logs
docker exec ncr-backend find /app/logs -name "*.log" -mtime +7 -delete

# Clean up Docker
docker system prune -f

# If uploads directory is large
ls -lah uploads/
# Consider archiving old files
```

---

## Runbook: Authentication Failures

### Symptoms
- Users unable to log in
- "Authentication failed" errors
- Session expired unexpectedly

### Diagnosis

```bash
# Step 1: Check Keycloak connectivity (if using)
curl -s https://keycloak.example.edu/auth/realms/ncr/.well-known/openid_configuration

# Step 2: Check Redis (session storage)
docker exec ncr-redis redis-cli ping
docker exec ncr-redis redis-cli INFO clients

# Step 3: Check authentication logs
docker compose -f docker-compose.prod.yml logs backend | grep -i "auth\|login"

# Step 4: Check for account lockouts
docker exec ncr-redis redis-cli KEYS "lockout:*"
```

### Resolution

#### Redis down:
```bash
# Restart Redis
docker compose -f docker-compose.prod.yml restart redis

# Wait for recovery
sleep 10

# Verify
docker exec ncr-redis redis-cli ping
```

#### Account locked:
```bash
# Clear specific lockout
docker exec ncr-redis redis-cli DEL "lockout:user@example.edu"

# Clear all lockouts (emergency only)
docker exec ncr-redis redis-cli KEYS "lockout:*" | xargs docker exec ncr-redis redis-cli DEL
```

#### Keycloak issues:
```bash
# Check Keycloak health
curl -s https://keycloak.example.edu/auth/health

# Verify realm configuration
curl -s https://keycloak.example.edu/auth/admin/realms/ncr

# If Keycloak is down, use dev auth (EMERGENCY ONLY)
# Edit .env.prod: ENVIRONMENT=development
docker compose -f docker-compose.prod.yml restart backend
```

---

## Runbook: VM Operations Failures

### Symptoms
- VMs not starting/stopping
- Console connection failures
- "Proxmox connection failed" errors

### Diagnosis

```bash
# Step 1: Check Proxmox connectivity
curl -k https://${PVE_HOST}:8006/api2/json/version

# Step 2: Check Proxmox credentials
curl -k -d "username=${PVE_USER}&password=${PVE_PASSWORD}" \
  https://${PVE_HOST}:8006/api2/json/access/ticket

# Step 3: Check VM status in Proxmox
curl -k -H "Authorization: PVEAuthCookie=..." \
  https://${PVE_HOST}:8006/api2/json/nodes/${PVE_NODE}/qemu

# Step 4: Check backend logs
docker compose -f docker-compose.prod.yml logs backend | grep -i "proxmox\|vm\|pve"
```

### Resolution

#### Proxmox API unreachable:
```bash
# Check network connectivity
ping ${PVE_HOST}

# Check if port is open
nc -zv ${PVE_HOST} 8006

# If firewall issue, verify rules
# Contact Proxmox admin if server is down
```

#### Authentication failure:
```bash
# Verify credentials in .env.prod
cat .env.prod | grep PVE_

# Test login manually
curl -k -d "username=root@pam&password=xxx" \
  https://${PVE_HOST}:8006/api2/json/access/ticket

# Update credentials if needed
nano .env.prod
docker compose -f docker-compose.prod.yml restart backend
```

#### Individual VM stuck:
```bash
# Get VM status from Proxmox
qm status VMID

# Force stop if needed
qm stop VMID --forceStop

# Wait and start
sleep 5
qm start VMID
```

---

## Runbook: SSL Certificate Issues

### Symptoms
- Browser certificate warnings
- "SSL handshake failed" errors
- HTTPS not working

### Diagnosis

```bash
# Step 1: Check certificate expiry
openssl x509 -in nginx/ssl/fullchain.pem -noout -dates

# Step 2: Verify certificate chain
openssl verify -CAfile nginx/ssl/fullchain.pem nginx/ssl/fullchain.pem

# Step 3: Test SSL connection
openssl s_client -connect localhost:443 -servername ncr.example.edu

# Step 4: Check nginx SSL config
docker exec ncr-nginx nginx -t
```

### Resolution

#### Certificate expired:
```bash
# Renew with Let's Encrypt
certbot renew

# Or generate new self-signed (development only)
openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
  -keyout nginx/ssl/privkey.pem \
  -out nginx/ssl/fullchain.pem

# Copy new certificates
cp /etc/letsencrypt/live/ncr.example.edu/fullchain.pem nginx/ssl/
cp /etc/letsencrypt/live/ncr.example.edu/privkey.pem nginx/ssl/

# Reload nginx
docker exec ncr-nginx nginx -s reload
```

#### Certificate mismatch:
```bash
# Check certificate domain
openssl x509 -in nginx/ssl/fullchain.pem -noout -subject

# Ensure it matches your domain
# Re-issue certificate if needed
```

---

## Runbook: Backup Failures

### Symptoms
- Backup script failures
- Missing backup files
- Restore failures

### Diagnosis

```bash
# Step 1: Check recent backups
ls -la backups/postgres/
ls -la backups/redis/

# Step 2: Verify backup integrity
gzip -t backups/postgres/latest.sql.gz && echo "OK"

# Step 3: Check backup script logs
cat /var/log/ncr-backup.log

# Step 4: Check disk space
df -h backups/
```

### Resolution

#### Backup script failing:
```bash
# Test backup manually
./scripts/backup/backup-postgres.sh

# Check for permission issues
ls -la scripts/backup/
chmod +x scripts/backup/*.sh

# Check database connectivity
docker exec ncr-postgres pg_isready
```

#### Out of disk space:
```bash
# Clean old backups
find backups/ -name "*.gz" -mtime +30 -delete

# Clean Docker
docker system prune -f

# Extend storage if needed
```

#### Restore failing:
```bash
# Verify backup file
gzip -t backups/postgres/backup.sql.gz

# Try restore with verbose output
gunzip -c backups/postgres/backup.sql.gz | \
  docker exec -i ncr-postgres psql -U ncr_user -d ncr_db -v ON_ERROR_STOP=1
```

---

## Runbook: Security Incidents

### Symptoms
- Suspicious login attempts
- Unusual API activity
- Unauthorized access attempts

### Immediate Actions

```bash
# Step 1: Assess scope
# Check audit logs
docker compose -f docker-compose.prod.yml logs backend | grep -i "login\|auth\|failed"

# Step 2: If active breach, isolate
# Block suspicious IP at firewall
iptables -A INPUT -s SUSPICIOUS_IP -j DROP

# Step 3: Preserve evidence
docker compose -f docker-compose.prod.yml logs > incident_$(date +%Y%m%d_%H%M%S).log

# Step 4: Lock affected accounts
docker exec ncr-redis redis-cli SET "lockout:compromised@user.edu" "1" EX 86400
```

### Investigation

```bash
# Check login attempts
docker exec ncr-postgres psql -U ncr_user -d ncr_db -c \
  "SELECT * FROM audit_logs
   WHERE event_type IN ('LOGIN_SUCCESS', 'LOGIN_FAILURE')
   AND created_at > now() - interval '24 hours'
   ORDER BY created_at DESC;"

# Check for unusual activity
docker exec ncr-postgres psql -U ncr_user -d ncr_db -c \
  "SELECT client_ip, COUNT(*) as attempts
   FROM audit_logs
   WHERE event_type = 'LOGIN_FAILURE'
   AND created_at > now() - interval '1 hour'
   GROUP BY client_ip
   ORDER BY attempts DESC;"
```

### Recovery

```bash
# Force all sessions to expire
docker exec ncr-redis redis-cli FLUSHDB

# Reset compromised passwords (via admin)
# Review and revoke suspicious API keys
# Enable additional monitoring
```

---

## Escalation Procedures

### Escalation Matrix

| Level | Contact | When |
|-------|---------|------|
| L1 | On-call engineer | First response |
| L2 | Senior engineer | 30 min no resolution |
| L3 | Platform lead | 1 hour no resolution |
| L4 | Management | Major outage, security incident |

### Communication Templates

#### Initial Alert
```
INCIDENT: [Brief description]
SEVERITY: P[1-4]
IMPACT: [Who/what is affected]
STATUS: Investigating
NEXT UPDATE: [Time]
```

#### Status Update
```
INCIDENT UPDATE: [Brief description]
STATUS: [Investigating/Identified/Monitoring/Resolved]
CURRENT ACTIONS: [What we're doing]
ETA: [Estimated resolution time]
NEXT UPDATE: [Time]
```

#### Resolution
```
INCIDENT RESOLVED: [Brief description]
DURATION: [Total time]
ROOT CAUSE: [What caused it]
RESOLUTION: [What fixed it]
FOLLOW-UP: [Action items]
```

---

## Quick Reference Commands

```bash
# Full system restart
docker compose -f docker-compose.prod.yml down && \
docker compose -f docker-compose.prod.yml up -d

# View all logs
docker compose -f docker-compose.prod.yml logs -f

# Quick health check
curl -s localhost/api/v1/monitoring/health | jq

# Emergency database backup
docker exec ncr-postgres pg_dump -U ncr_user ncr_db | gzip > emergency_$(date +%s).sql.gz

# Kill all user sessions
docker exec ncr-redis redis-cli FLUSHDB

# Restart single service
docker compose -f docker-compose.prod.yml restart backend
```

---

*Runbook Version: 1.0*
*Last Updated: 2026-01-01*
