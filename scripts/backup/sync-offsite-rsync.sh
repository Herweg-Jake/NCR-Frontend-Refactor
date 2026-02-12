#!/bin/bash
# =============================================================================
# Rsync Off-Site Backup Sync Script
# =============================================================================
# Syncs local backups to a remote server via rsync over SSH
#
# Prerequisites:
#   - SSH key configured for passwordless access
#   - Remote server accessible
#
# Usage:
#   ./sync-offsite-rsync.sh
#
# Cron example (daily at 3 AM):
#   0 3 * * * /path/to/sync-offsite-rsync.sh >> /var/log/ncr-backup.log 2>&1
# =============================================================================

set -euo pipefail

# Configuration
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
CONFIG_FILE="${PROJECT_ROOT}/.rsync-backup-config"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

log_info() {
    echo -e "${GREEN}[INFO]${NC} $(date '+%Y-%m-%d %H:%M:%S') - $1"
}

log_warn() {
    echo -e "${YELLOW}[WARN]${NC} $(date '+%Y-%m-%d %H:%M:%S') - $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $(date '+%Y-%m-%d %H:%M:%S') - $1"
}

# =============================================================================
# Load Configuration
# =============================================================================

if [[ ! -f "${CONFIG_FILE}" ]]; then
    log_error "Configuration file not found: ${CONFIG_FILE}"
    log_info "Creating template configuration file..."
    cat > "${CONFIG_FILE}" << 'EOF'
# Rsync Backup Configuration
# Rename to .rsync-backup-config and fill in your values

# Remote server configuration
REMOTE_HOST="backup.example.edu"
REMOTE_USER="backup"
REMOTE_PATH="/backup/ncr-platform"

# SSH key for authentication
SSH_KEY="/opt/ncr/.ssh/backup_key"

# SSH port (default: 22)
SSH_PORT="22"

# Retention policy (days to keep backups on remote)
RETENTION_DAYS=90

# Bandwidth limit in KB/s (0 = unlimited)
BANDWIDTH_LIMIT=0

# Sync user uploads (true/false)
SYNC_UPLOADS=true
EOF
    log_info "Template created at ${CONFIG_FILE}"
    log_info "Please configure and run again."
    exit 1
fi

# shellcheck source=/dev/null
source "${CONFIG_FILE}"

# Validate required variables
for var in REMOTE_HOST REMOTE_USER REMOTE_PATH SSH_KEY; do
    if [[ -z "${!var:-}" ]]; then
        log_error "Required variable ${var} is not set in ${CONFIG_FILE}"
        exit 1
    fi
done

# Set defaults
SSH_PORT="${SSH_PORT:-22}"
RETENTION_DAYS="${RETENTION_DAYS:-90}"
BANDWIDTH_LIMIT="${BANDWIDTH_LIMIT:-0}"
SYNC_UPLOADS="${SYNC_UPLOADS:-true}"

# =============================================================================
# Check Prerequisites
# =============================================================================

# Check SSH key exists
if [[ ! -f "${SSH_KEY}" ]]; then
    log_error "SSH key not found: ${SSH_KEY}"
    log_info "Generate with: ssh-keygen -t ed25519 -f ${SSH_KEY} -N ''"
    exit 1
fi

# Check SSH key permissions
chmod 600 "${SSH_KEY}" 2>/dev/null || true

# Test SSH connectivity
log_info "Testing SSH connectivity to ${REMOTE_HOST}..."
if ! ssh -i "${SSH_KEY}" -p "${SSH_PORT}" -o ConnectTimeout=10 -o BatchMode=yes \
    "${REMOTE_USER}@${REMOTE_HOST}" "echo 'Connection successful'" &>/dev/null; then
    log_error "Cannot connect to remote server"
    log_info "Ensure SSH key is authorized on ${REMOTE_HOST}"
    exit 1
fi

# =============================================================================
# Build Rsync Options
# =============================================================================

RSYNC_OPTS=(
    -avz
    --progress
    --delete
    --timeout=300
    -e "ssh -i ${SSH_KEY} -p ${SSH_PORT} -o StrictHostKeyChecking=no -o BatchMode=yes"
)

if [[ ${BANDWIDTH_LIMIT} -gt 0 ]]; then
    RSYNC_OPTS+=(--bwlimit="${BANDWIDTH_LIMIT}")
fi

# =============================================================================
# Ensure Remote Directories Exist
# =============================================================================

log_info "Ensuring remote directories exist..."
ssh -i "${SSH_KEY}" -p "${SSH_PORT}" "${REMOTE_USER}@${REMOTE_HOST}" \
    "mkdir -p ${REMOTE_PATH}/{postgres,redis,uploads}"

# =============================================================================
# Sync Backups
# =============================================================================

SYNC_ERRORS=0

# Sync PostgreSQL backups
if [[ -d "${PROJECT_ROOT}/backups/postgres" ]]; then
    log_info "Syncing PostgreSQL backups to remote server..."
    if rsync "${RSYNC_OPTS[@]}" \
        "${PROJECT_ROOT}/backups/postgres/" \
        "${REMOTE_USER}@${REMOTE_HOST}:${REMOTE_PATH}/postgres/"; then
        PG_COUNT=$(find "${PROJECT_ROOT}/backups/postgres" -name "*.sql.gz" -type f | wc -l)
        log_info "PostgreSQL sync complete: ${PG_COUNT} backup(s)"
    else
        log_error "PostgreSQL sync failed!"
        ((SYNC_ERRORS++))
    fi
else
    log_warn "PostgreSQL backup directory not found"
fi

# Sync Redis backups
if [[ -d "${PROJECT_ROOT}/backups/redis" ]]; then
    log_info "Syncing Redis backups to remote server..."
    if rsync "${RSYNC_OPTS[@]}" \
        "${PROJECT_ROOT}/backups/redis/" \
        "${REMOTE_USER}@${REMOTE_HOST}:${REMOTE_PATH}/redis/"; then
        REDIS_COUNT=$(find "${PROJECT_ROOT}/backups/redis" -name "*.rdb.gz" -type f | wc -l)
        log_info "Redis sync complete: ${REDIS_COUNT} backup(s)"
    else
        log_error "Redis sync failed!"
        ((SYNC_ERRORS++))
    fi
else
    log_warn "Redis backup directory not found"
fi

# Sync user uploads (if enabled)
if [[ "${SYNC_UPLOADS}" == "true" && -d "${PROJECT_ROOT}/uploads" ]]; then
    log_info "Syncing user uploads to remote server..."
    if rsync "${RSYNC_OPTS[@]}" \
        "${PROJECT_ROOT}/uploads/" \
        "${REMOTE_USER}@${REMOTE_HOST}:${REMOTE_PATH}/uploads/"; then
        UPLOAD_SIZE=$(du -sh "${PROJECT_ROOT}/uploads" 2>/dev/null | cut -f1)
        log_info "Uploads sync complete: ${UPLOAD_SIZE}"
    else
        log_error "Uploads sync failed!"
        ((SYNC_ERRORS++))
    fi
fi

# =============================================================================
# Cleanup Old Remote Backups
# =============================================================================

log_info "Cleaning up remote backups older than ${RETENTION_DAYS} days..."

# Cleanup command to run on remote
CLEANUP_CMD="
    DELETED=0
    for dir in postgres redis; do
        while IFS= read -r file; do
            if [[ -f \"\${file}\" ]]; then
                rm -f \"\${file}\"
                ((DELETED++))
            fi
        done < <(find \"${REMOTE_PATH}/\${dir}\" -type f -mtime +${RETENTION_DAYS} 2>/dev/null)
    done
    echo \"Deleted \${DELETED} old backup(s)\"
"

ssh -i "${SSH_KEY}" -p "${SSH_PORT}" "${REMOTE_USER}@${REMOTE_HOST}" "${CLEANUP_CMD}"

# =============================================================================
# Verify Sync
# =============================================================================

log_info "Verifying remote backup status..."
REMOTE_STATUS=$(ssh -i "${SSH_KEY}" -p "${SSH_PORT}" "${REMOTE_USER}@${REMOTE_HOST}" "
    echo 'PostgreSQL backups:' \$(find ${REMOTE_PATH}/postgres -name '*.sql.gz' -type f 2>/dev/null | wc -l)
    echo 'Redis backups:' \$(find ${REMOTE_PATH}/redis -name '*.rdb.gz' -type f 2>/dev/null | wc -l)
    echo 'Total size:' \$(du -sh ${REMOTE_PATH} 2>/dev/null | cut -f1)
")
log_info "Remote status:"
echo "${REMOTE_STATUS}" | while read -r line; do
    log_info "  ${line}"
done

# =============================================================================
# Summary
# =============================================================================

if [[ ${SYNC_ERRORS} -gt 0 ]]; then
    log_error "Off-site sync completed with ${SYNC_ERRORS} error(s)"
    exit 1
fi

log_info "Off-site sync completed successfully"
exit 0
