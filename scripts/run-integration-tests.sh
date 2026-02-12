#!/bin/bash
# =============================================================================
# Integration Test Runner Script
# =============================================================================
# Starts Docker test services, runs integration tests, and cleans up.
#
# Usage:
#   ./scripts/run-integration-tests.sh [pytest-args]
#
# Examples:
#   ./scripts/run-integration-tests.sh                    # Run all integration tests
#   ./scripts/run-integration-tests.sh -k "auth"          # Run only auth tests
#   ./scripts/run-integration-tests.sh -v --tb=long       # Verbose with full traceback
#   ./scripts/run-integration-tests.sh --collect-only     # List tests without running
# =============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
COMPOSE_FILE="${PROJECT_ROOT}/docker-compose.test.yml"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

log_info() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

log_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

log_warn() {
    echo -e "${YELLOW}[WARN]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# =============================================================================
# Cleanup Function
# =============================================================================

cleanup() {
    log_info "Cleaning up test services..."
    docker compose -f "${COMPOSE_FILE}" down -v --remove-orphans 2>/dev/null || true
}

# Set trap to cleanup on exit
trap cleanup EXIT

# =============================================================================
# Prerequisites Check
# =============================================================================

log_info "Checking prerequisites..."

if ! command -v docker &> /dev/null; then
    log_error "Docker is not installed"
    exit 1
fi

if ! docker info &> /dev/null; then
    log_error "Docker daemon is not running"
    exit 1
fi

if ! command -v pytest &> /dev/null; then
    log_warn "pytest not found in PATH, will try via python -m pytest"
    PYTEST_CMD="python -m pytest"
else
    PYTEST_CMD="pytest"
fi

# =============================================================================
# Start Test Services
# =============================================================================

log_info "Starting test database and Redis..."
docker compose -f "${COMPOSE_FILE}" up -d postgres-test redis-test

# Wait for services to be healthy
log_info "Waiting for services to be healthy..."
MAX_WAIT=60
WAIT_COUNT=0

while true; do
    PG_HEALTHY=$(docker compose -f "${COMPOSE_FILE}" ps --format json 2>/dev/null | grep -c '"Health":"healthy"' || echo "0")

    # Check PostgreSQL
    if docker compose -f "${COMPOSE_FILE}" exec -T postgres-test pg_isready -U ncr_test -d ncr_test_db &>/dev/null; then
        # Check Redis
        if docker compose -f "${COMPOSE_FILE}" exec -T redis-test redis-cli ping &>/dev/null; then
            log_success "All services are healthy"
            break
        fi
    fi

    ((WAIT_COUNT++))
    if [[ ${WAIT_COUNT} -ge ${MAX_WAIT} ]]; then
        log_error "Services failed to become healthy within ${MAX_WAIT} seconds"
        docker compose -f "${COMPOSE_FILE}" logs
        exit 1
    fi

    echo -n "."
    sleep 1
done

# =============================================================================
# Run Integration Tests
# =============================================================================

log_info "Running integration tests..."
echo ""

cd "${PROJECT_ROOT}/backend"

# Set test environment variables
export TEST_DB_HOST="localhost"
export TEST_DB_PORT="5433"
export TEST_DB_USER="ncr_test"
export TEST_DB_PASSWORD="ncr_test_password"
export TEST_DB_NAME="ncr_test_db"
export TEST_REDIS_HOST="localhost"
export TEST_REDIS_PORT="6380"

# Run tests with any additional arguments passed to script
${PYTEST_CMD} tests/integration/ "$@"
TEST_EXIT_CODE=$?

# =============================================================================
# Summary
# =============================================================================

echo ""
if [[ ${TEST_EXIT_CODE} -eq 0 ]]; then
    log_success "All integration tests passed!"
else
    log_error "Some integration tests failed (exit code: ${TEST_EXIT_CODE})"
fi

# Cleanup is handled by trap
exit ${TEST_EXIT_CODE}
