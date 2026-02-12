# NCR Platform Disaster Recovery Guide

Comprehensive disaster recovery procedures for the Nevada Cyber Range platform.

---

## Table of Contents

- [Overview](#overview)
- [Recovery Objectives](#recovery-objectives)
- [Disaster Scenarios](#disaster-scenarios)
- [Backup Strategy](#backup-strategy)
- [Off-Site Backup Setup](#off-site-backup-setup)
- [Recovery Procedures](#recovery-procedures)
- [DR Testing](#dr-testing)
- [Communication Plan](#communication-plan)
- [Checklists](#checklists)

---

## Overview

This document outlines disaster recovery (DR) procedures for the NCR Platform. It covers backup strategies, recovery procedures, and testing protocols to ensure business continuity.

### Document Scope

- PostgreSQL database recovery
- Redis cache recovery
- File storage recovery
- Application service recovery
- Full infrastructure recovery

### Related Documents

| Document | Purpose |
|----------|---------|
| [RUNBOOK.md](./RUNBOOK.md) | Operational incident response |
| [OPERATIONS.md](./OPERATIONS.md) | Day-to-day operations |
| [DEPLOYMENT.md](./DEPLOYMENT.md) | Deployment procedures |
| [MONITORING.md](./MONITORING.md) | Monitoring and alerting |

---

## Recovery Objectives

### RTO (Recovery Time Objective)

Maximum acceptable time to restore service after a disaster.

| Scenario | RTO Target | Justification |
|----------|------------|---------------|
| Single service failure | 15 minutes | Container restart |
| Database corruption | 1 hour | Backup restore |
| Complete server failure | 4 hours | New server deployment |
| Data center outage | 24 hours | Full infrastructure rebuild |

### RPO (Recovery Point Objective)

Maximum acceptable data loss measured in time.

| Data Type | RPO Target | Backup Frequency |
|-----------|------------|------------------|
| Database | 1 hour | Hourly backups |
| Redis cache | 6 hours | Every 6 hours |
| User uploads | 24 hours | Daily sync |
| Logs | 24 hours | Daily rotation |

### Priority Order

Recovery priority in case of limited resources:

1. **P1 - Database (PostgreSQL)** - Core data, user records, assignments
2. **P2 - Authentication (Redis + Keycloak)** - User sessions
3. **P3 - Backend API** - Application functionality
4. **P4 - Frontend** - User interface
5. **P5 - Monitoring** - Observability

---

## Disaster Scenarios

### Scenario 1: Single Container Failure

**Impact:** Single service unavailable
**RTO:** 15 minutes
**Recovery:** Automatic restart or manual intervention

```bash
# Check which service failed
docker compose -f docker-compose.prod.yml ps

# Restart specific service
docker compose -f docker-compose.prod.yml restart <service>

# If persists, recreate container
docker compose -f docker-compose.prod.yml up -d --force-recreate <service>
```

### Scenario 2: Database Corruption

**Impact:** Data integrity issues, application errors
**RTO:** 1 hour
**Recovery:** Point-in-time restore from backup

```bash
# See Recovery Procedures section
```

### Scenario 3: Server Hardware Failure

**Impact:** Complete platform outage
**RTO:** 4 hours
**Recovery:** Deploy to new server, restore from backups

### Scenario 4: Ransomware/Security Breach

**Impact:** Data encryption or theft
**RTO:** 4-24 hours
**Recovery:** Clean install, restore from verified clean backup

### Scenario 5: Data Center / Cloud Region Outage

**Impact:** Complete platform unavailable
**RTO:** 24 hours
**Recovery:** Failover to secondary site or rebuild

---

## Backup Strategy

### Current Backup Components

| Component | Script | Frequency | Retention |
|-----------|--------|-----------|-----------|
| PostgreSQL | `backup-postgres.sh` | Daily 2 AM | 30 days |
| Redis | `backup-redis.sh` | Every 6 hours | 7 days |
| User Uploads | Manual/rsync | Daily | 30 days |
| Configurations | Git | On change | Unlimited |

### Backup Locations

```
Primary Backups (Local):
├── backups/
│   ├── postgres/
│   │   └── ncr_db_YYYYMMDD_HHMMSS.sql.gz
│   └── redis/
│       └── redis_YYYYMMDD_HHMMSS.rdb.gz

Off-Site Backups:
├── /offsite-mount/ncr-backups/  (NFS/CIFS mount)
├── s3://ncr-backups-bucket/     (S3-compatible storage)
└── rsync://backup.example.edu/  (rsync server)
```

### Backup Cron Schedule

```bash
# /etc/cron.d/ncr-backup

# PostgreSQL - Daily at 2 AM
0 2 * * * ncr /opt/ncr/scripts/backup/backup-postgres.sh 30 >> /var/log/ncr-backup.log 2>&1

# Redis - Every 6 hours
0 */6 * * * ncr /opt/ncr/scripts/backup/backup-redis.sh 7 >> /var/log/ncr-backup.log 2>&1

# Off-site sync - Daily at 3 AM (after backups complete)
0 3 * * * ncr /opt/ncr/scripts/backup/sync-offsite.sh >> /var/log/ncr-backup.log 2>&1

# Backup verification - Weekly on Sunday at 4 AM
0 4 * * 0 ncr /opt/ncr/scripts/backup/verify-backups.sh >> /var/log/ncr-backup.log 2>&1
```

---

## Off-Site Backup Setup

### Option 1: S3-Compatible Storage (Recommended)

Best for cloud or hybrid environments. Works with AWS S3, MinIO, Backblaze B2, Wasabi.

#### Prerequisites

```bash
# Install AWS CLI
apt-get install awscli

# Or for MinIO
wget https://dl.min.io/client/mc/release/linux-amd64/mc
chmod +x mc && mv mc /usr/local/bin/
```

#### Configuration

Create `/opt/ncr/.s3-backup-config`:

```bash
# S3 Backup Configuration
S3_BUCKET="ncr-backups"
S3_ENDPOINT="https://s3.us-west-2.amazonaws.com"  # Or MinIO endpoint
S3_ACCESS_KEY="AKIAIOSFODNN7EXAMPLE"
S3_SECRET_KEY="wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY"
S3_REGION="us-west-2"

# Retention
S3_RETENTION_DAYS=90
```

#### Sync Script

Create `scripts/backup/sync-offsite-s3.sh`:

```bash
#!/bin/bash
# =============================================================================
# S3 Off-Site Backup Sync Script
# =============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
CONFIG_FILE="/opt/ncr/.s3-backup-config"

# Load configuration
source "${CONFIG_FILE}"

# Configure AWS CLI
export AWS_ACCESS_KEY_ID="${S3_ACCESS_KEY}"
export AWS_SECRET_ACCESS_KEY="${S3_SECRET_KEY}"
export AWS_DEFAULT_REGION="${S3_REGION}"

log_info() {
    echo "[INFO] $(date '+%Y-%m-%d %H:%M:%S') - $1"
}

log_error() {
    echo "[ERROR] $(date '+%Y-%m-%d %H:%M:%S') - $1"
}

# Sync PostgreSQL backups
log_info "Syncing PostgreSQL backups to S3..."
aws s3 sync "${PROJECT_ROOT}/backups/postgres/" \
    "s3://${S3_BUCKET}/postgres/" \
    --endpoint-url "${S3_ENDPOINT}" \
    --storage-class STANDARD_IA

# Sync Redis backups
log_info "Syncing Redis backups to S3..."
aws s3 sync "${PROJECT_ROOT}/backups/redis/" \
    "s3://${S3_BUCKET}/redis/" \
    --endpoint-url "${S3_ENDPOINT}" \
    --storage-class STANDARD_IA

# Sync user uploads (if applicable)
if [[ -d "${PROJECT_ROOT}/uploads" ]]; then
    log_info "Syncing user uploads to S3..."
    aws s3 sync "${PROJECT_ROOT}/uploads/" \
        "s3://${S3_BUCKET}/uploads/" \
        --endpoint-url "${S3_ENDPOINT}" \
        --storage-class STANDARD_IA
fi

# Clean up old backups from S3
log_info "Cleaning up backups older than ${S3_RETENTION_DAYS} days..."
CUTOFF_DATE=$(date -d "-${S3_RETENTION_DAYS} days" +%Y-%m-%d)

aws s3 ls "s3://${S3_BUCKET}/postgres/" --endpoint-url "${S3_ENDPOINT}" | \
    while read -r line; do
        FILE_DATE=$(echo "$line" | awk '{print $1}')
        FILE_NAME=$(echo "$line" | awk '{print $4}')
        if [[ "${FILE_DATE}" < "${CUTOFF_DATE}" ]]; then
            log_info "Deleting old backup: ${FILE_NAME}"
            aws s3 rm "s3://${S3_BUCKET}/postgres/${FILE_NAME}" \
                --endpoint-url "${S3_ENDPOINT}"
        fi
    done

log_info "Off-site sync completed successfully"
```

### Option 2: Rsync to Remote Server

Best for on-premises or university data center environments.

#### Prerequisites

```bash
# Generate SSH key for backup user
ssh-keygen -t ed25519 -f /opt/ncr/.ssh/backup_key -N ""

# Copy public key to backup server
ssh-copy-id -i /opt/ncr/.ssh/backup_key.pub backup@backup.example.edu
```

#### Sync Script

Create `scripts/backup/sync-offsite-rsync.sh`:

```bash
#!/bin/bash
# =============================================================================
# Rsync Off-Site Backup Sync Script
# =============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"

# Configuration
REMOTE_HOST="backup.example.edu"
REMOTE_USER="backup"
REMOTE_PATH="/backup/ncr-platform"
SSH_KEY="/opt/ncr/.ssh/backup_key"
RETENTION_DAYS=90

log_info() {
    echo "[INFO] $(date '+%Y-%m-%d %H:%M:%S') - $1"
}

log_error() {
    echo "[ERROR] $(date '+%Y-%m-%d %H:%M:%S') - $1"
}

# Rsync options
RSYNC_OPTS=(
    -avz
    --progress
    --delete
    -e "ssh -i ${SSH_KEY} -o StrictHostKeyChecking=no"
)

# Sync PostgreSQL backups
log_info "Syncing PostgreSQL backups to remote server..."
rsync "${RSYNC_OPTS[@]}" \
    "${PROJECT_ROOT}/backups/postgres/" \
    "${REMOTE_USER}@${REMOTE_HOST}:${REMOTE_PATH}/postgres/"

# Sync Redis backups
log_info "Syncing Redis backups to remote server..."
rsync "${RSYNC_OPTS[@]}" \
    "${PROJECT_ROOT}/backups/redis/" \
    "${REMOTE_USER}@${REMOTE_HOST}:${REMOTE_PATH}/redis/"

# Sync user uploads
if [[ -d "${PROJECT_ROOT}/uploads" ]]; then
    log_info "Syncing user uploads to remote server..."
    rsync "${RSYNC_OPTS[@]}" \
        "${PROJECT_ROOT}/uploads/" \
        "${REMOTE_USER}@${REMOTE_HOST}:${REMOTE_PATH}/uploads/"
fi

# Clean up old remote backups
log_info "Cleaning up remote backups older than ${RETENTION_DAYS} days..."
ssh -i "${SSH_KEY}" "${REMOTE_USER}@${REMOTE_HOST}" \
    "find ${REMOTE_PATH}/postgres -name '*.sql.gz' -mtime +${RETENTION_DAYS} -delete"
ssh -i "${SSH_KEY}" "${REMOTE_USER}@${REMOTE_HOST}" \
    "find ${REMOTE_PATH}/redis -name '*.rdb.gz' -mtime +${RETENTION_DAYS} -delete"

log_info "Off-site sync completed successfully"
```

### Option 3: NFS/CIFS Mount

For network-attached storage within the same network.

#### Setup

```bash
# Mount NFS share
mkdir -p /mnt/ncr-backup
mount -t nfs backup-nas.example.edu:/backups/ncr /mnt/ncr-backup

# Add to /etc/fstab for persistence
echo "backup-nas.example.edu:/backups/ncr /mnt/ncr-backup nfs defaults,_netdev 0 0" >> /etc/fstab
```

#### Sync Script

Create `scripts/backup/sync-offsite-nfs.sh`:

```bash
#!/bin/bash
# Simple NFS sync - just copy to mounted share
set -euo pipefail

PROJECT_ROOT="/opt/ncr"
NFS_MOUNT="/mnt/ncr-backup"

# Verify mount
if ! mountpoint -q "${NFS_MOUNT}"; then
    echo "[ERROR] NFS share not mounted!"
    exit 1
fi

# Sync with rsync (local-to-local on NFS)
rsync -av --delete "${PROJECT_ROOT}/backups/" "${NFS_MOUNT}/"
rsync -av --delete "${PROJECT_ROOT}/uploads/" "${NFS_MOUNT}/uploads/"

echo "[INFO] NFS sync completed"
```

### Backup Verification

Create `scripts/backup/verify-backups.sh`:

```bash
#!/bin/bash
# =============================================================================
# Backup Verification Script
# =============================================================================
# Weekly verification of backup integrity

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
BACKUP_DIR="${PROJECT_ROOT}/backups"

ERRORS=0

log_info() {
    echo "[INFO] $(date '+%Y-%m-%d %H:%M:%S') - $1"
}

log_error() {
    echo "[ERROR] $(date '+%Y-%m-%d %H:%M:%S') - $1"
    ((ERRORS++))
}

log_info "Starting backup verification..."

# Check PostgreSQL backups
log_info "Verifying PostgreSQL backups..."
LATEST_PG=$(ls -t "${BACKUP_DIR}/postgres/"*.sql.gz 2>/dev/null | head -1)
if [[ -z "${LATEST_PG}" ]]; then
    log_error "No PostgreSQL backups found!"
else
    if gzip -t "${LATEST_PG}" 2>/dev/null; then
        log_info "PostgreSQL backup OK: $(basename "${LATEST_PG}")"
        # Check age
        AGE_DAYS=$(( ($(date +%s) - $(stat -c %Y "${LATEST_PG}")) / 86400 ))
        if [[ ${AGE_DAYS} -gt 1 ]]; then
            log_error "PostgreSQL backup is ${AGE_DAYS} days old!"
        fi
    else
        log_error "PostgreSQL backup corrupted: $(basename "${LATEST_PG}")"
    fi
fi

# Check Redis backups
log_info "Verifying Redis backups..."
LATEST_REDIS=$(ls -t "${BACKUP_DIR}/redis/"*.rdb.gz 2>/dev/null | head -1)
if [[ -z "${LATEST_REDIS}" ]]; then
    log_error "No Redis backups found!"
else
    if gzip -t "${LATEST_REDIS}" 2>/dev/null; then
        log_info "Redis backup OK: $(basename "${LATEST_REDIS}")"
    else
        log_error "Redis backup corrupted: $(basename "${LATEST_REDIS}")"
    fi
fi

# Summary
log_info "Verification complete"
if [[ ${ERRORS} -gt 0 ]]; then
    log_error "Found ${ERRORS} error(s)!"
    exit 1
fi

log_info "All backups verified successfully"
exit 0
```

---

## Recovery Procedures

### Procedure 1: Database Restore (PostgreSQL)

**When to use:** Database corruption, accidental data deletion, ransomware recovery

#### Prerequisites
- Verified backup file
- Backend service stopped
- Sufficient disk space

#### Steps

```bash
# Step 1: Identify available backups
ls -la backups/postgres/

# Step 2: Stop backend service
docker compose -f docker-compose.prod.yml stop backend

# Step 3: Verify backup integrity
gzip -t backups/postgres/ncr_db_YYYYMMDD_HHMMSS.sql.gz

# Step 4: Run restore script
./scripts/backup/restore-postgres.sh backups/postgres/ncr_db_YYYYMMDD_HHMMSS.sql.gz

# Step 5: Verify restore
docker exec ncr-postgres psql -U ncr_user -d ncr_db -c "SELECT COUNT(*) FROM users;"

# Step 6: Start backend
docker compose -f docker-compose.prod.yml start backend

# Step 7: Verify application
curl -s http://localhost:8000/api/v1/monitoring/health | jq
```

### Procedure 2: Redis Restore

**When to use:** Cache corruption, session data loss

#### Steps

```bash
# Step 1: Stop services using Redis
docker compose -f docker-compose.prod.yml stop backend

# Step 2: Stop Redis
docker compose -f docker-compose.prod.yml stop redis

# Step 3: Decompress backup
gunzip -c backups/redis/redis_YYYYMMDD_HHMMSS.rdb.gz > /tmp/dump.rdb

# Step 4: Replace Redis data
docker cp /tmp/dump.rdb ncr-redis:/data/dump.rdb

# Step 5: Start Redis
docker compose -f docker-compose.prod.yml start redis

# Step 6: Verify
docker exec ncr-redis redis-cli ping

# Step 7: Start backend
docker compose -f docker-compose.prod.yml start backend

# Cleanup
rm /tmp/dump.rdb
```

### Procedure 3: Full Server Recovery

**When to use:** Server hardware failure, complete infrastructure rebuild

#### Prerequisites
- New server provisioned
- Network connectivity established
- Domain DNS updated (if needed)
- Off-site backups accessible

#### Steps

```bash
# Step 1: Install prerequisites on new server
apt-get update && apt-get install -y docker.io docker-compose-plugin git

# Step 2: Clone repository
git clone https://github.com/Herweg-Jake/NCR-Frontend-Refactor.git /opt/ncr
cd /opt/ncr

# Step 3: Restore environment configuration
# Option A: From backup
scp backup@backup.example.edu:/backup/ncr-platform/config/.env.prod /opt/ncr/
# Option B: From secure storage (Vault, etc.)
# Option C: Recreate from template
cp .env.prod.example .env.prod
nano .env.prod  # Fill in secrets

# Step 4: Restore SSL certificates
mkdir -p nginx/ssl
scp backup@backup.example.edu:/backup/ncr-platform/ssl/* nginx/ssl/
# Or regenerate with certbot

# Step 5: Restore backups from off-site
mkdir -p backups/{postgres,redis}
# From S3:
aws s3 sync s3://ncr-backups/postgres/ backups/postgres/
aws s3 sync s3://ncr-backups/redis/ backups/redis/
# From rsync:
rsync -avz backup@backup.example.edu:/backup/ncr-platform/postgres/ backups/postgres/
rsync -avz backup@backup.example.edu:/backup/ncr-platform/redis/ backups/redis/

# Step 6: Start infrastructure services
docker compose -f docker-compose.prod.yml up -d postgres redis

# Step 7: Wait for database to be ready
sleep 30

# Step 8: Restore database
./scripts/backup/restore-postgres.sh backups/postgres/$(ls -t backups/postgres/*.sql.gz | head -1)

# Step 9: Start remaining services
docker compose -f docker-compose.prod.yml up -d

# Step 10: Verify all services
docker compose -f docker-compose.prod.yml ps
curl -s https://localhost/api/v1/monitoring/health | jq

# Step 11: Run smoke tests
# - Test login
# - Test VM operations (if Proxmox accessible)
# - Test assignment viewing
# - Verify data integrity
```

### Procedure 4: Recovery from Ransomware

**When to use:** Ransomware attack, data encryption

#### Immediate Actions

```bash
# 1. ISOLATE - Disconnect from network immediately
# 2. PRESERVE - Do not shut down (preserve memory for forensics)
# 3. ASSESS - Identify scope of encryption
```

#### Recovery Steps

```bash
# Step 1: Provision clean server (isolated network)
# Follow full server recovery procedure on CLEAN infrastructure

# Step 2: Identify last known good backup
# Check backup timestamps BEFORE attack
ls -la backups/postgres/ | less
# Look for backups before suspicious activity

# Step 3: Verify backup is clean
# Scan backup files for malware
clamscan backups/postgres/*.sql.gz

# Step 4: Restore on isolated network first
# Test that application works correctly

# Step 5: Security hardening before going live
# - Change all passwords
# - Rotate all secrets
# - Review access controls
# - Update all software
# - Enable additional monitoring

# Step 6: Reconnect to production network
# - Update DNS
# - Enable firewall rules
# - Monitor closely for 48-72 hours
```

---

## DR Testing

### Test Schedule

| Test Type | Frequency | Duration | Personnel |
|-----------|-----------|----------|-----------|
| Backup verification | Weekly | 15 min | Automated |
| Single service recovery | Monthly | 1 hour | 1 engineer |
| Database restore test | Quarterly | 2 hours | 1 engineer |
| Full DR simulation | Annually | 1 day | Team |

### Monthly Single Service Recovery Test

**Objective:** Verify ability to recover individual services

```bash
# Test Procedure
# 1. Select a non-production time window
# 2. Simulate service failure
docker stop ncr-backend

# 3. Measure recovery time
time docker start ncr-backend

# 4. Verify service health
curl -s http://localhost:8000/api/v1/monitoring/health

# 5. Document results
```

### Quarterly Database Restore Test

**Objective:** Verify database can be restored from backup

```bash
# Test Procedure - Use TEST database, not production!

# 1. Create test database
docker exec ncr-postgres createdb -U ncr_user ncr_db_test

# 2. Restore to test database
gunzip -c backups/postgres/latest.sql.gz | \
    docker exec -i ncr-postgres psql -U ncr_user -d ncr_db_test

# 3. Verify data integrity
docker exec ncr-postgres psql -U ncr_user -d ncr_db_test -c "
    SELECT 'users' as table_name, COUNT(*) as count FROM users
    UNION ALL
    SELECT 'courses', COUNT(*) FROM courses
    UNION ALL
    SELECT 'assignments', COUNT(*) FROM assignments;"

# 4. Compare row counts with production
docker exec ncr-postgres psql -U ncr_user -d ncr_db -c "
    SELECT 'users' as table_name, COUNT(*) as count FROM users
    UNION ALL
    SELECT 'courses', COUNT(*) FROM courses
    UNION ALL
    SELECT 'assignments', COUNT(*) FROM assignments;"

# 5. Clean up test database
docker exec ncr-postgres dropdb -U ncr_user ncr_db_test

# 6. Document results and any discrepancies
```

### Annual Full DR Simulation

**Objective:** Verify complete recovery capability

#### Pre-Test Checklist
- [ ] Schedule 4-8 hour maintenance window
- [ ] Notify stakeholders
- [ ] Prepare staging/test environment
- [ ] Verify off-site backups are current
- [ ] Have rollback plan ready

#### Test Procedure

1. **Simulate disaster** - Shut down all services
2. **Start timer** - Begin RTO measurement
3. **Execute recovery** - Follow full server recovery procedure
4. **Verify functionality** - Complete smoke tests
5. **Stop timer** - Record actual recovery time
6. **Document lessons learned**

#### Post-Test Report Template

```markdown
# DR Test Report - [Date]

## Summary
- Test Type: Full DR Simulation
- Duration: X hours
- Result: PASS/FAIL

## Recovery Metrics
- Target RTO: 4 hours
- Actual RTO: X hours
- Target RPO: 1 hour
- Actual data loss: X minutes

## Issues Encountered
1. [Issue description]
   - Impact: [High/Medium/Low]
   - Resolution: [How it was fixed]
   - Action item: [Preventive measure]

## Recommendations
1. [Recommendation]
2. [Recommendation]

## Participants
- [Name, Role]
- [Name, Role]

## Next Steps
- [ ] Update procedures
- [ ] Address action items
- [ ] Schedule next test
```

---

## Communication Plan

### Notification Contacts

| Role | Name | Email | Phone | When to Contact |
|------|------|-------|-------|-----------------|
| On-call Engineer | [TBD] | oncall@example.edu | [TBD] | All incidents |
| Platform Lead | [TBD] | lead@example.edu | [TBD] | P1/P2 incidents |
| Management | [TBD] | mgmt@example.edu | [TBD] | P1 only |
| Security Team | [TBD] | security@example.edu | [TBD] | Security incidents |

### Communication Templates

#### Initial Incident Notification

```
SUBJECT: [INCIDENT] NCR Platform - [Brief Description]

SEVERITY: P[1-4]
STATUS: Investigating / Identified / Recovering
IMPACT: [Who is affected and how]

TIMELINE:
- [Time] - Issue first detected
- [Time] - Current status

ACTIONS:
- [What we're doing]

NEXT UPDATE: [Time]
```

#### Recovery Notification

```
SUBJECT: [RESOLVED] NCR Platform - [Brief Description]

The NCR Platform incident has been resolved.

TIMELINE:
- [Time] - Issue first detected
- [Time] - Issue identified
- [Time] - Recovery started
- [Time] - Service restored

ROOT CAUSE:
[Brief description]

IMPACT:
- Duration: [X hours/minutes]
- Users affected: [Number/percentage]
- Data loss: [None / X minutes of data]

FOLLOW-UP:
- [ ] Post-incident review scheduled
- [ ] [Action items]
```

---

## Checklists

### Daily Backup Verification Checklist

```
□ PostgreSQL backup completed successfully
□ Redis backup completed successfully (if scheduled)
□ Backup files are present and non-zero size
□ No error messages in backup logs
□ Off-site sync completed (if scheduled)
```

### Weekly DR Readiness Checklist

```
□ Review backup verification report
□ Check backup storage utilization
□ Verify off-site backups are synced
□ Confirm recovery documentation is current
□ Review any changes to infrastructure
```

### Pre-Maintenance Checklist

```
□ Create fresh backup before maintenance
□ Verify backup integrity
□ Document current state
□ Notify stakeholders of maintenance window
□ Have rollback procedure ready
□ Test rollback procedure if major changes
```

### Post-Incident Checklist

```
□ Verify all services restored
□ Confirm data integrity
□ Check for any secondary issues
□ Document incident timeline
□ Send resolution notification
□ Schedule post-incident review
□ Update runbook if needed
□ Create action items for prevention
```

### Quarterly DR Test Checklist

```
□ Schedule test window
□ Notify stakeholders
□ Prepare test environment
□ Execute database restore test
□ Verify data integrity
□ Document results
□ Update procedures based on findings
□ File test report
```

---

## Appendix: Quick Reference Commands

### Backup Commands

```bash
# Manual PostgreSQL backup
./scripts/backup/backup-postgres.sh

# Manual Redis backup
./scripts/backup/backup-redis.sh

# Verify latest backup
gzip -t backups/postgres/$(ls -t backups/postgres/*.sql.gz | head -1)

# Off-site sync (S3)
./scripts/backup/sync-offsite-s3.sh

# Off-site sync (rsync)
./scripts/backup/sync-offsite-rsync.sh
```

### Recovery Commands

```bash
# Restore PostgreSQL
./scripts/backup/restore-postgres.sh backups/postgres/BACKUP_FILE.sql.gz

# List available backups
ls -la backups/postgres/

# Emergency backup before risky operation
docker exec ncr-postgres pg_dump -U ncr_user ncr_db | gzip > emergency_$(date +%s).sql.gz

# Check database size
docker exec ncr-postgres psql -U ncr_user -d ncr_db -c "SELECT pg_size_pretty(pg_database_size('ncr_db'));"
```

### Verification Commands

```bash
# Check backup logs
tail -100 /var/log/ncr-backup.log

# Verify backup script permissions
ls -la scripts/backup/

# Test backup script (dry run)
bash -n scripts/backup/backup-postgres.sh

# Check cron jobs
crontab -l | grep ncr
```

---

*Document Version: 1.0*
*Created: 2026-01-01*
*Last Updated: 2026-01-01*
