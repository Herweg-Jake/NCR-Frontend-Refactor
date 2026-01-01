#!/bin/bash
# =============================================================================
# PostgreSQL Backup Script
# =============================================================================
# Creates daily backups of the PostgreSQL database with:
# - Timestamped backup files
# - Compression with gzip
# - Retention policy (default 30 days)
# - Verification of backup integrity
#
# Usage:
#   ./backup-postgres.sh [retention_days]
#
# Cron example (daily at 2 AM):
#   0 2 * * * /path/to/backup-postgres.sh 30 >> /var/log/ncr-backup.log 2>&1
# =============================================================================

set -euo pipefail

# Configuration
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
BACKUP_DIR="${PROJECT_ROOT}/backups/postgres"
RETENTION_DAYS="${1:-30}"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
BACKUP_FILE="${BACKUP_DIR}/ncr_db_${TIMESTAMP}.sql.gz"

# Docker container name
CONTAINER_NAME="ncr-postgres"

# Load environment variables if .env.prod exists
if [[ -f "${PROJECT_ROOT}/.env.prod" ]]; then
    export $(grep -v '^#' "${PROJECT_ROOT}/.env.prod" | xargs)
fi

# Default values
POSTGRES_USER="${POSTGRES_USER:-ncr_user}"
POSTGRES_DB="${POSTGRES_DB:-ncr_db}"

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

log_info "Starting PostgreSQL backup..."
log_info "Backup directory: ${BACKUP_DIR}"
log_info "Retention policy: ${RETENTION_DAYS} days"

# Ensure backup directory exists
mkdir -p "${BACKUP_DIR}"

# Check if container is running
if ! docker ps --format '{{.Names}}' | grep -q "^${CONTAINER_NAME}$"; then
    log_error "Container ${CONTAINER_NAME} is not running!"
    exit 1
fi

# Create backup
log_info "Creating backup: ${BACKUP_FILE}"
docker exec "${CONTAINER_NAME}" pg_dump \
    -U "${POSTGRES_USER}" \
    -d "${POSTGRES_DB}" \
    --format=plain \
    --no-owner \
    --no-acl \
    | gzip > "${BACKUP_FILE}"

# Verify backup
if [[ -f "${BACKUP_FILE}" ]]; then
    BACKUP_SIZE=$(du -h "${BACKUP_FILE}" | cut -f1)
    log_info "Backup created successfully: ${BACKUP_SIZE}"

    # Verify backup integrity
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
done < <(find "${BACKUP_DIR}" -name "ncr_db_*.sql.gz" -type f -mtime +${RETENTION_DAYS})

log_info "Deleted ${DELETED_COUNT} old backup(s)"

# =============================================================================
# Summary
# =============================================================================

TOTAL_BACKUPS=$(find "${BACKUP_DIR}" -name "ncr_db_*.sql.gz" -type f | wc -l)
TOTAL_SIZE=$(du -sh "${BACKUP_DIR}" | cut -f1)

log_info "Backup complete!"
log_info "Total backups: ${TOTAL_BACKUPS}"
log_info "Total backup size: ${TOTAL_SIZE}"

exit 0
