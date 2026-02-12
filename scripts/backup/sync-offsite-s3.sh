#!/bin/bash
# =============================================================================
# S3 Off-Site Backup Sync Script
# =============================================================================
# Syncs local backups to S3-compatible storage (AWS S3, MinIO, Backblaze B2, Wasabi)
#
# Prerequisites:
#   - AWS CLI installed: apt-get install awscli
#   - Configuration file at /opt/ncr/.s3-backup-config
#
# Usage:
#   ./sync-offsite-s3.sh
#
# Cron example (daily at 3 AM):
#   0 3 * * * /path/to/sync-offsite-s3.sh >> /var/log/ncr-backup.log 2>&1
# =============================================================================

set -euo pipefail

# Configuration
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
CONFIG_FILE="${PROJECT_ROOT}/.s3-backup-config"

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
# S3 Backup Configuration
# Rename to .s3-backup-config and fill in your values

# S3 bucket name
S3_BUCKET="ncr-backups"

# S3 endpoint URL
# AWS: https://s3.us-west-2.amazonaws.com
# MinIO: https://minio.example.edu:9000
# Backblaze B2: https://s3.us-west-002.backblazeb2.com
# Wasabi: https://s3.us-west-1.wasabisys.com
S3_ENDPOINT="https://s3.us-west-2.amazonaws.com"

# Credentials
S3_ACCESS_KEY="your-access-key"
S3_SECRET_KEY="your-secret-key"

# Region (required for AWS, optional for others)
S3_REGION="us-west-2"

# Retention policy (days to keep backups in S3)
S3_RETENTION_DAYS=90

# Storage class (STANDARD, STANDARD_IA, GLACIER, etc.)
S3_STORAGE_CLASS="STANDARD_IA"
EOF
    log_info "Template created at ${CONFIG_FILE}"
    log_info "Please configure and run again."
    exit 1
fi

# shellcheck source=/dev/null
source "${CONFIG_FILE}"

# Validate required variables
for var in S3_BUCKET S3_ENDPOINT S3_ACCESS_KEY S3_SECRET_KEY; do
    if [[ -z "${!var:-}" ]]; then
        log_error "Required variable ${var} is not set in ${CONFIG_FILE}"
        exit 1
    fi
done

# Set defaults
S3_REGION="${S3_REGION:-us-west-2}"
S3_RETENTION_DAYS="${S3_RETENTION_DAYS:-90}"
S3_STORAGE_CLASS="${S3_STORAGE_CLASS:-STANDARD_IA}"

# =============================================================================
# Configure AWS CLI
# =============================================================================

export AWS_ACCESS_KEY_ID="${S3_ACCESS_KEY}"
export AWS_SECRET_ACCESS_KEY="${S3_SECRET_KEY}"
export AWS_DEFAULT_REGION="${S3_REGION}"

# =============================================================================
# Check Prerequisites
# =============================================================================

if ! command -v aws &> /dev/null; then
    log_error "AWS CLI is not installed. Install with: apt-get install awscli"
    exit 1
fi

# Test S3 connectivity
log_info "Testing S3 connectivity..."
if ! aws s3 ls "s3://${S3_BUCKET}/" --endpoint-url "${S3_ENDPOINT}" &> /dev/null; then
    log_warn "Bucket may not exist or access denied. Attempting to create..."
    aws s3 mb "s3://${S3_BUCKET}" --endpoint-url "${S3_ENDPOINT}" 2>/dev/null || true
fi

# =============================================================================
# Sync Backups
# =============================================================================

SYNC_ERRORS=0

# Sync PostgreSQL backups
if [[ -d "${PROJECT_ROOT}/backups/postgres" ]]; then
    log_info "Syncing PostgreSQL backups to S3..."
    if aws s3 sync "${PROJECT_ROOT}/backups/postgres/" \
        "s3://${S3_BUCKET}/postgres/" \
        --endpoint-url "${S3_ENDPOINT}" \
        --storage-class "${S3_STORAGE_CLASS}" \
        --only-show-errors; then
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
    log_info "Syncing Redis backups to S3..."
    if aws s3 sync "${PROJECT_ROOT}/backups/redis/" \
        "s3://${S3_BUCKET}/redis/" \
        --endpoint-url "${S3_ENDPOINT}" \
        --storage-class "${S3_STORAGE_CLASS}" \
        --only-show-errors; then
        REDIS_COUNT=$(find "${PROJECT_ROOT}/backups/redis" -name "*.rdb.gz" -type f | wc -l)
        log_info "Redis sync complete: ${REDIS_COUNT} backup(s)"
    else
        log_error "Redis sync failed!"
        ((SYNC_ERRORS++))
    fi
else
    log_warn "Redis backup directory not found"
fi

# Sync user uploads (if configured)
if [[ -d "${PROJECT_ROOT}/uploads" ]]; then
    log_info "Syncing user uploads to S3..."
    if aws s3 sync "${PROJECT_ROOT}/uploads/" \
        "s3://${S3_BUCKET}/uploads/" \
        --endpoint-url "${S3_ENDPOINT}" \
        --storage-class "${S3_STORAGE_CLASS}" \
        --only-show-errors; then
        UPLOAD_SIZE=$(du -sh "${PROJECT_ROOT}/uploads" 2>/dev/null | cut -f1)
        log_info "Uploads sync complete: ${UPLOAD_SIZE}"
    else
        log_error "Uploads sync failed!"
        ((SYNC_ERRORS++))
    fi
fi

# =============================================================================
# Cleanup Old Backups
# =============================================================================

log_info "Cleaning up S3 backups older than ${S3_RETENTION_DAYS} days..."
CUTOFF_DATE=$(date -d "-${S3_RETENTION_DAYS} days" +%Y-%m-%d)
DELETED_COUNT=0

# Clean PostgreSQL backups
while IFS= read -r line; do
    if [[ -n "${line}" ]]; then
        FILE_DATE=$(echo "$line" | awk '{print $1}')
        FILE_NAME=$(echo "$line" | awk '{print $4}')
        if [[ -n "${FILE_NAME}" && "${FILE_DATE}" < "${CUTOFF_DATE}" ]]; then
            log_info "Deleting old backup: postgres/${FILE_NAME}"
            aws s3 rm "s3://${S3_BUCKET}/postgres/${FILE_NAME}" \
                --endpoint-url "${S3_ENDPOINT}" 2>/dev/null && ((DELETED_COUNT++)) || true
        fi
    fi
done < <(aws s3 ls "s3://${S3_BUCKET}/postgres/" --endpoint-url "${S3_ENDPOINT}" 2>/dev/null || true)

# Clean Redis backups
while IFS= read -r line; do
    if [[ -n "${line}" ]]; then
        FILE_DATE=$(echo "$line" | awk '{print $1}')
        FILE_NAME=$(echo "$line" | awk '{print $4}')
        if [[ -n "${FILE_NAME}" && "${FILE_DATE}" < "${CUTOFF_DATE}" ]]; then
            log_info "Deleting old backup: redis/${FILE_NAME}"
            aws s3 rm "s3://${S3_BUCKET}/redis/${FILE_NAME}" \
                --endpoint-url "${S3_ENDPOINT}" 2>/dev/null && ((DELETED_COUNT++)) || true
        fi
    fi
done < <(aws s3 ls "s3://${S3_BUCKET}/redis/" --endpoint-url "${S3_ENDPOINT}" 2>/dev/null || true)

log_info "Deleted ${DELETED_COUNT} old backup(s) from S3"

# =============================================================================
# Summary
# =============================================================================

if [[ ${SYNC_ERRORS} -gt 0 ]]; then
    log_error "Off-site sync completed with ${SYNC_ERRORS} error(s)"
    exit 1
fi

log_info "Off-site sync completed successfully"
exit 0
