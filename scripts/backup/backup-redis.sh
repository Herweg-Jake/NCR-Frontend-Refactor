#!/bin/bash
# =============================================================================
# Redis Backup Script
# =============================================================================
# Creates backups of Redis data with:
# - RDB snapshot export
# - Timestamped backup files
# - Compression with gzip
# - Retention policy (default 7 days)
#
# Usage:
#   ./backup-redis.sh [retention_days]
#
# Cron example (every 6 hours):
#   0 */6 * * * /path/to/backup-redis.sh 7 >> /var/log/ncr-backup.log 2>&1
# =============================================================================

set -euo pipefail

# Configuration
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
BACKUP_DIR="${PROJECT_ROOT}/backups/redis"
RETENTION_DAYS="${1:-7}"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
BACKUP_FILE="${BACKUP_DIR}/redis_${TIMESTAMP}.rdb.gz"

# Docker container name
CONTAINER_NAME="ncr-redis"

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
# Main Backup Process
# =============================================================================

log_info "Starting Redis backup..."
log_info "Backup directory: ${BACKUP_DIR}"
log_info "Retention policy: ${RETENTION_DAYS} days"

# Ensure backup directory exists
mkdir -p "${BACKUP_DIR}"

# Check if container is running
if ! docker ps --format '{{.Names}}' | grep -q "^${CONTAINER_NAME}$"; then
    log_error "Container ${CONTAINER_NAME} is not running!"
    exit 1
fi

# Trigger a background save in Redis
log_info "Triggering Redis BGSAVE..."
docker exec "${CONTAINER_NAME}" redis-cli BGSAVE

# Wait for background save to complete
log_info "Waiting for background save to complete..."
WAIT_COUNT=0
MAX_WAIT=60

while true; do
    LAST_SAVE_STATUS=$(docker exec "${CONTAINER_NAME}" redis-cli LASTSAVE)
    BGSAVE_STATUS=$(docker exec "${CONTAINER_NAME}" redis-cli INFO persistence | grep -E "^rdb_bgsave_in_progress:" | cut -d: -f2 | tr -d '\r')

    if [[ "${BGSAVE_STATUS}" == "0" ]]; then
        log_info "Background save completed"
        break
    fi

    ((WAIT_COUNT++))
    if [[ ${WAIT_COUNT} -ge ${MAX_WAIT} ]]; then
        log_warn "Background save taking too long, proceeding anyway..."
        break
    fi

    sleep 1
done

# Copy the RDB file from container
log_info "Copying RDB file..."
docker exec "${CONTAINER_NAME}" cat /data/dump.rdb | gzip > "${BACKUP_FILE}"

# Verify backup
if [[ -f "${BACKUP_FILE}" ]]; then
    BACKUP_SIZE=$(du -h "${BACKUP_FILE}" | cut -f1)
    log_info "Backup created successfully: ${BACKUP_SIZE}"

    # Verify gzip integrity
    if gzip -t "${BACKUP_FILE}" 2>/dev/null; then
        log_info "Backup integrity verified"
    else
        log_error "Backup file is corrupted!"
        rm -f "${BACKUP_FILE}"
        exit 1
    fi
else
    log_error "Backup file was not created!"
    exit 1
fi

# =============================================================================
# Cleanup Old Backups
# =============================================================================

log_info "Cleaning up backups older than ${RETENTION_DAYS} days..."
DELETED_COUNT=0

while IFS= read -r file; do
    if [[ -f "$file" ]]; then
        rm -f "$file"
        ((DELETED_COUNT++))
        log_info "Deleted: $(basename "$file")"
    fi
done < <(find "${BACKUP_DIR}" -name "redis_*.rdb.gz" -type f -mtime +${RETENTION_DAYS})

log_info "Deleted ${DELETED_COUNT} old backup(s)"

# =============================================================================
# Summary
# =============================================================================

TOTAL_BACKUPS=$(find "${BACKUP_DIR}" -name "redis_*.rdb.gz" -type f | wc -l)
TOTAL_SIZE=$(du -sh "${BACKUP_DIR}" | cut -f1)

log_info "Backup complete!"
log_info "Total backups: ${TOTAL_BACKUPS}"
log_info "Total backup size: ${TOTAL_SIZE}"

exit 0
