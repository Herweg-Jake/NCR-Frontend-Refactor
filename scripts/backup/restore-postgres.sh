#!/bin/bash
# =============================================================================
# PostgreSQL Restore Script
# =============================================================================
# Restores a PostgreSQL database from a backup file.
#
# Usage:
#   ./restore-postgres.sh <backup_file>
#
# Example:
#   ./restore-postgres.sh ../backups/postgres/ncr_db_20250101_020000.sql.gz
#
# WARNING: This will DROP and recreate the database!
# =============================================================================

set -euo pipefail

# Configuration
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"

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
# Argument Validation
# =============================================================================

if [[ $# -lt 1 ]]; then
    log_error "Usage: $0 <backup_file>"
    echo ""
    echo "Available backups:"
    find "${PROJECT_ROOT}/backups/postgres" -name "*.sql.gz" -type f -printf "  %f (%s bytes, %Tc)\n" 2>/dev/null | sort -r | head -10
    exit 1
fi

BACKUP_FILE="$1"

# Handle relative path
if [[ ! "${BACKUP_FILE}" = /* ]]; then
    BACKUP_FILE="${PWD}/${BACKUP_FILE}"
fi

if [[ ! -f "${BACKUP_FILE}" ]]; then
    log_error "Backup file not found: ${BACKUP_FILE}"
    exit 1
fi

# =============================================================================
# Confirmation
# =============================================================================

log_warn "=========================================="
log_warn "   DATABASE RESTORE WARNING"
log_warn "=========================================="
log_warn "This will:"
log_warn "  1. Stop the backend service"
log_warn "  2. DROP the existing database"
log_warn "  3. Restore from: $(basename "${BACKUP_FILE}")"
log_warn "  4. Restart the backend service"
log_warn ""
log_warn "Database: ${POSTGRES_DB}"
log_warn "User: ${POSTGRES_USER}"
log_warn "=========================================="
echo ""
read -p "Are you sure you want to continue? (yes/no): " CONFIRM

if [[ "${CONFIRM}" != "yes" ]]; then
    log_info "Restore cancelled"
    exit 0
fi

# =============================================================================
# Pre-Restore Checks
# =============================================================================

log_info "Performing pre-restore checks..."

# Check if container is running
if ! docker ps --format '{{.Names}}' | grep -q "^${CONTAINER_NAME}$"; then
    log_error "Container ${CONTAINER_NAME} is not running!"
    exit 1
fi

# Verify backup file
log_info "Verifying backup file integrity..."
if ! gzip -t "${BACKUP_FILE}" 2>/dev/null; then
    log_error "Backup file is corrupted!"
    exit 1
fi
log_info "Backup file integrity verified"

# =============================================================================
# Stop Backend
# =============================================================================

log_info "Stopping backend service..."
docker stop ncr-backend 2>/dev/null || true

# Wait a moment for connections to close
sleep 5

# =============================================================================
# Restore Database
# =============================================================================

log_info "Dropping existing database..."
docker exec "${CONTAINER_NAME}" psql -U "${POSTGRES_USER}" -d postgres -c "DROP DATABASE IF EXISTS ${POSTGRES_DB};" || true

log_info "Creating fresh database..."
docker exec "${CONTAINER_NAME}" psql -U "${POSTGRES_USER}" -d postgres -c "CREATE DATABASE ${POSTGRES_DB};"

log_info "Restoring from backup (this may take a while)..."
gunzip -c "${BACKUP_FILE}" | docker exec -i "${CONTAINER_NAME}" psql -U "${POSTGRES_USER}" -d "${POSTGRES_DB}"

log_info "Database restore completed!"

# =============================================================================
# Post-Restore
# =============================================================================

log_info "Analyzing database..."
docker exec "${CONTAINER_NAME}" psql -U "${POSTGRES_USER}" -d "${POSTGRES_DB}" -c "ANALYZE;"

# Get table count
TABLE_COUNT=$(docker exec "${CONTAINER_NAME}" psql -U "${POSTGRES_USER}" -d "${POSTGRES_DB}" -t -c "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public';")
log_info "Tables restored: ${TABLE_COUNT}"

# =============================================================================
# Restart Backend
# =============================================================================

log_info "Restarting backend service..."
docker start ncr-backend

# Wait for backend to be healthy
log_info "Waiting for backend to be healthy..."
WAIT_COUNT=0
MAX_WAIT=60

while true; do
    if docker exec ncr-backend curl -sf http://localhost:8000/health > /dev/null 2>&1; then
        log_info "Backend is healthy"
        break
    fi

    ((WAIT_COUNT++))
    if [[ ${WAIT_COUNT} -ge ${MAX_WAIT} ]]; then
        log_warn "Backend health check timed out, please verify manually"
        break
    fi

    sleep 2
done

# =============================================================================
# Summary
# =============================================================================

log_info "=========================================="
log_info "   RESTORE COMPLETE"
log_info "=========================================="
log_info "Backup file: $(basename "${BACKUP_FILE}")"
log_info "Database: ${POSTGRES_DB}"
log_info "Tables restored: ${TABLE_COUNT}"
log_info "=========================================="

exit 0
