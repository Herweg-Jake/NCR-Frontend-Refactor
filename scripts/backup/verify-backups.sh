#!/bin/bash
# =============================================================================
# Backup Verification Script
# =============================================================================
# Weekly verification of backup integrity and freshness
#
# Checks:
# - Backup files exist
# - Backup files are not corrupted (gzip integrity)
# - Backups are not too old
# - Backup sizes are reasonable
#
# Usage:
#   ./verify-backups.sh
#
# Cron example (weekly on Sunday at 4 AM):
#   0 4 * * 0 /path/to/verify-backups.sh >> /var/log/ncr-backup.log 2>&1
# =============================================================================

set -euo pipefail

# Configuration
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
BACKUP_DIR="${PROJECT_ROOT}/backups"

# Thresholds
PG_MAX_AGE_HOURS=26      # PostgreSQL backup should be < 26 hours old
REDIS_MAX_AGE_HOURS=8    # Redis backup should be < 8 hours old
PG_MIN_SIZE_KB=10        # Minimum expected PostgreSQL backup size
REDIS_MIN_SIZE_KB=1      # Minimum expected Redis backup size

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

ERRORS=0
WARNINGS=0

log_info() {
    echo -e "${GREEN}[INFO]${NC} $(date '+%Y-%m-%d %H:%M:%S') - $1"
}

log_warn() {
    echo -e "${YELLOW}[WARN]${NC} $(date '+%Y-%m-%d %H:%M:%S') - $1"
    ((WARNINGS++))
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $(date '+%Y-%m-%d %H:%M:%S') - $1"
    ((ERRORS++))
}

log_success() {
    echo -e "${GREEN}[OK]${NC} $(date '+%Y-%m-%d %H:%M:%S') - $1"
}

log_header() {
    echo -e "\n${BLUE}=== $1 ===${NC}"
}

# =============================================================================
# Helper Functions
# =============================================================================

get_file_age_hours() {
    local file="$1"
    local now
    local mtime
    now=$(date +%s)
    mtime=$(stat -c %Y "$file")
    echo $(( (now - mtime) / 3600 ))
}

get_file_size_kb() {
    local file="$1"
    du -k "$file" | cut -f1
}

format_size() {
    local size_kb="$1"
    if [[ ${size_kb} -gt 1048576 ]]; then
        echo "$((size_kb / 1048576)) GB"
    elif [[ ${size_kb} -gt 1024 ]]; then
        echo "$((size_kb / 1024)) MB"
    else
        echo "${size_kb} KB"
    fi
}

# =============================================================================
# Main Verification
# =============================================================================

log_info "Starting backup verification..."
log_info "Backup directory: ${BACKUP_DIR}"

# =============================================================================
# Verify PostgreSQL Backups
# =============================================================================

log_header "PostgreSQL Backups"

PG_BACKUP_DIR="${BACKUP_DIR}/postgres"

if [[ ! -d "${PG_BACKUP_DIR}" ]]; then
    log_error "PostgreSQL backup directory not found: ${PG_BACKUP_DIR}"
else
    # Find latest backup
    LATEST_PG=$(find "${PG_BACKUP_DIR}" -name "ncr_db_*.sql.gz" -type f 2>/dev/null | sort -r | head -1)

    if [[ -z "${LATEST_PG}" ]]; then
        log_error "No PostgreSQL backups found!"
    else
        log_info "Latest backup: $(basename "${LATEST_PG}")"

        # Check file size
        PG_SIZE=$(get_file_size_kb "${LATEST_PG}")
        log_info "Size: $(format_size ${PG_SIZE})"

        if [[ ${PG_SIZE} -lt ${PG_MIN_SIZE_KB} ]]; then
            log_error "Backup file too small (${PG_SIZE} KB < ${PG_MIN_SIZE_KB} KB minimum)"
        fi

        # Check file age
        PG_AGE=$(get_file_age_hours "${LATEST_PG}")
        log_info "Age: ${PG_AGE} hours"

        if [[ ${PG_AGE} -gt ${PG_MAX_AGE_HOURS} ]]; then
            log_error "Backup is too old! (${PG_AGE} hours > ${PG_MAX_AGE_HOURS} hours threshold)"
        fi

        # Verify gzip integrity
        log_info "Verifying archive integrity..."
        if gzip -t "${LATEST_PG}" 2>/dev/null; then
            log_success "Archive integrity verified"
        else
            log_error "Archive is corrupted!"
        fi

        # Count total backups
        PG_COUNT=$(find "${PG_BACKUP_DIR}" -name "ncr_db_*.sql.gz" -type f | wc -l)
        PG_TOTAL_SIZE=$(du -sk "${PG_BACKUP_DIR}" | cut -f1)
        log_info "Total backups: ${PG_COUNT} ($(format_size ${PG_TOTAL_SIZE}))"
    fi
fi

# =============================================================================
# Verify Redis Backups
# =============================================================================

log_header "Redis Backups"

REDIS_BACKUP_DIR="${BACKUP_DIR}/redis"

if [[ ! -d "${REDIS_BACKUP_DIR}" ]]; then
    log_warn "Redis backup directory not found: ${REDIS_BACKUP_DIR}"
else
    # Find latest backup
    LATEST_REDIS=$(find "${REDIS_BACKUP_DIR}" -name "redis_*.rdb.gz" -type f 2>/dev/null | sort -r | head -1)

    if [[ -z "${LATEST_REDIS}" ]]; then
        log_warn "No Redis backups found"
    else
        log_info "Latest backup: $(basename "${LATEST_REDIS}")"

        # Check file size
        REDIS_SIZE=$(get_file_size_kb "${LATEST_REDIS}")
        log_info "Size: $(format_size ${REDIS_SIZE})"

        if [[ ${REDIS_SIZE} -lt ${REDIS_MIN_SIZE_KB} ]]; then
            log_warn "Backup file very small (${REDIS_SIZE} KB)"
        fi

        # Check file age
        REDIS_AGE=$(get_file_age_hours "${LATEST_REDIS}")
        log_info "Age: ${REDIS_AGE} hours"

        if [[ ${REDIS_AGE} -gt ${REDIS_MAX_AGE_HOURS} ]]; then
            log_warn "Backup is older than expected (${REDIS_AGE} hours > ${REDIS_MAX_AGE_HOURS} hours threshold)"
        fi

        # Verify gzip integrity
        log_info "Verifying archive integrity..."
        if gzip -t "${LATEST_REDIS}" 2>/dev/null; then
            log_success "Archive integrity verified"
        else
            log_error "Archive is corrupted!"
        fi

        # Count total backups
        REDIS_COUNT=$(find "${REDIS_BACKUP_DIR}" -name "redis_*.rdb.gz" -type f | wc -l)
        REDIS_TOTAL_SIZE=$(du -sk "${REDIS_BACKUP_DIR}" | cut -f1)
        log_info "Total backups: ${REDIS_COUNT} ($(format_size ${REDIS_TOTAL_SIZE}))"
    fi
fi

# =============================================================================
# Verify Disk Space
# =============================================================================

log_header "Disk Space"

DISK_USAGE=$(df -h "${BACKUP_DIR}" | tail -1)
DISK_PERCENT=$(echo "${DISK_USAGE}" | awk '{print $5}' | tr -d '%')
DISK_AVAIL=$(echo "${DISK_USAGE}" | awk '{print $4}')

log_info "Backup partition usage: ${DISK_PERCENT}%"
log_info "Available space: ${DISK_AVAIL}"

if [[ ${DISK_PERCENT} -gt 90 ]]; then
    log_error "Disk usage critical! (${DISK_PERCENT}% > 90%)"
elif [[ ${DISK_PERCENT} -gt 80 ]]; then
    log_warn "Disk usage high (${DISK_PERCENT}% > 80%)"
else
    log_success "Disk usage acceptable (${DISK_PERCENT}%)"
fi

# =============================================================================
# Verify Off-Site Sync Status
# =============================================================================

log_header "Off-Site Sync Status"

# Check for sync configuration files
if [[ -f "${PROJECT_ROOT}/.s3-backup-config" ]]; then
    log_info "S3 sync configured"
    # Check if S3 sync was run recently (by checking log or timestamp file)
elif [[ -f "${PROJECT_ROOT}/.rsync-backup-config" ]]; then
    log_info "Rsync sync configured"
else
    log_warn "No off-site sync configured"
    log_info "Consider setting up S3 or rsync off-site backup"
fi

# =============================================================================
# Summary
# =============================================================================

log_header "Verification Summary"

echo ""
echo "=========================================="
echo "  Backup Verification Report"
echo "  $(date '+%Y-%m-%d %H:%M:%S')"
echo "=========================================="
echo ""

if [[ -n "${LATEST_PG:-}" ]]; then
    echo "PostgreSQL:"
    echo "  Latest: $(basename "${LATEST_PG}")"
    echo "  Age: ${PG_AGE} hours"
    echo "  Size: $(format_size ${PG_SIZE})"
fi

if [[ -n "${LATEST_REDIS:-}" ]]; then
    echo ""
    echo "Redis:"
    echo "  Latest: $(basename "${LATEST_REDIS}")"
    echo "  Age: ${REDIS_AGE} hours"
    echo "  Size: $(format_size ${REDIS_SIZE})"
fi

echo ""
echo "Disk Space: ${DISK_PERCENT}% used (${DISK_AVAIL} available)"
echo ""
echo "=========================================="

if [[ ${ERRORS} -gt 0 ]]; then
    echo -e "${RED}RESULT: FAILED${NC}"
    echo "  Errors: ${ERRORS}"
    echo "  Warnings: ${WARNINGS}"
    echo "=========================================="
    exit 1
elif [[ ${WARNINGS} -gt 0 ]]; then
    echo -e "${YELLOW}RESULT: PASSED WITH WARNINGS${NC}"
    echo "  Warnings: ${WARNINGS}"
    echo "=========================================="
    exit 0
else
    echo -e "${GREEN}RESULT: PASSED${NC}"
    echo "  All checks passed"
    echo "=========================================="
    exit 0
fi
