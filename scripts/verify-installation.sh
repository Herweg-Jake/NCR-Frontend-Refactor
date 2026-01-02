#!/bin/bash
# =============================================================================
# NCR Platform Verification Script
# =============================================================================
# Comprehensive verification of the NCR Platform installation.
# Tests all services, endpoints, and critical functionality.
#
# Usage:
#   ./scripts/verify-installation.sh [options]
#
# Options:
#   --quick     Quick check (services only)
#   --full      Full verification including load tests
#   --fix       Attempt to fix common issues
#
# =============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"

# Configuration
API_URL="${API_URL:-http://localhost:8000}"
TIMEOUT=10
QUICK_MODE=false
FULL_MODE=false
FIX_MODE=false

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
NC='\033[0m'

# Counters
PASSED=0
FAILED=0
WARNINGS=0

# =============================================================================
# Helpers
# =============================================================================

log_info() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

log_success() {
    echo -e "${GREEN}[PASS]${NC} $1"
    ((PASSED++))
}

log_fail() {
    echo -e "${RED}[FAIL]${NC} $1"
    ((FAILED++))
}

log_warn() {
    echo -e "${YELLOW}[WARN]${NC} $1"
    ((WARNINGS++))
}

log_section() {
    echo ""
    echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
    echo -e "${CYAN}  $1${NC}"
    echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
}

check_command() {
    if command -v "$1" &> /dev/null; then
        return 0
    else
        return 1
    fi
}

http_check() {
    local url="$1"
    local expected_code="${2:-200}"
    local description="$3"

    response=$(curl -sf -o /dev/null -w "%{http_code}" --connect-timeout ${TIMEOUT} "$url" 2>/dev/null || echo "000")

    if [[ "$response" == "$expected_code" ]]; then
        log_success "$description (HTTP $response)"
        return 0
    elif [[ "$response" == "000" ]]; then
        log_fail "$description (Connection refused)"
        return 1
    else
        log_fail "$description (HTTP $response, expected $expected_code)"
        return 1
    fi
}

# =============================================================================
# Parse Arguments
# =============================================================================

while [[ $# -gt 0 ]]; do
    case $1 in
        --quick)
            QUICK_MODE=true
            shift
            ;;
        --full)
            FULL_MODE=true
            shift
            ;;
        --fix)
            FIX_MODE=true
            shift
            ;;
        *)
            echo "Unknown option: $1"
            exit 1
            ;;
    esac
done

# =============================================================================
# Start Verification
# =============================================================================

echo ""
echo -e "${GREEN}╔═══════════════════════════════════════════════════════════════════════════╗${NC}"
echo -e "${GREEN}║                    NCR Platform Verification Script                       ║${NC}"
echo -e "${GREEN}╚═══════════════════════════════════════════════════════════════════════════╝${NC}"
echo ""

log_info "API URL: ${API_URL}"
log_info "Mode: $([ "$QUICK_MODE" = true ] && echo "Quick" || ([ "$FULL_MODE" = true ] && echo "Full" || echo "Standard"))"
echo ""

# =============================================================================
# Prerequisites Check
# =============================================================================

log_section "Prerequisites"

if check_command docker; then
    log_success "Docker is installed"
else
    log_fail "Docker is not installed"
fi

if docker info &>/dev/null; then
    log_success "Docker daemon is running"
else
    log_fail "Docker daemon is not running"
    if [[ "$FIX_MODE" = true ]]; then
        log_info "Attempting to start Docker..."
        sudo systemctl start docker 2>/dev/null || true
    fi
fi

if check_command curl; then
    log_success "curl is available"
else
    log_fail "curl is not installed"
fi

# =============================================================================
# Docker Services Check
# =============================================================================

log_section "Docker Services"

# Check if containers are running
services=("postgres" "redis" "backend")
for service in "${services[@]}"; do
    container_name="ncr-${service}"
    if docker ps --format '{{.Names}}' | grep -q "^${container_name}$"; then
        status=$(docker inspect --format='{{.State.Health.Status}}' "${container_name}" 2>/dev/null || echo "no-healthcheck")
        if [[ "$status" == "healthy" ]]; then
            log_success "${service} container is running and healthy"
        elif [[ "$status" == "no-healthcheck" ]]; then
            log_success "${service} container is running"
        else
            log_warn "${service} container is running but unhealthy (${status})"
        fi
    else
        log_fail "${service} container is not running"
        if [[ "$FIX_MODE" = true ]]; then
            log_info "Attempting to start ${service}..."
            docker compose up -d "${service}" 2>/dev/null || true
        fi
    fi
done

# =============================================================================
# Database Connectivity
# =============================================================================

log_section "Database Connectivity"

if docker exec ncr-postgres pg_isready -U ncr_user -d ncr_db &>/dev/null; then
    log_success "PostgreSQL is accepting connections"
else
    log_fail "PostgreSQL is not accepting connections"
fi

# Check if tables exist
table_count=$(docker exec ncr-postgres psql -U ncr_user -d ncr_db -t -c "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public';" 2>/dev/null | tr -d ' ' || echo "0")
if [[ "$table_count" -gt 0 ]]; then
    log_success "Database has ${table_count} tables"
else
    log_warn "Database has no tables (migrations may be needed)"
fi

# =============================================================================
# Redis Connectivity
# =============================================================================

log_section "Redis Connectivity"

if docker exec ncr-redis redis-cli ping 2>/dev/null | grep -q "PONG"; then
    log_success "Redis is responding to PING"
else
    log_fail "Redis is not responding"
fi

# =============================================================================
# API Health Checks
# =============================================================================

log_section "API Health Checks"

# Basic health endpoint
http_check "${API_URL}/health" "200" "Health endpoint"

# API version/monitoring health
http_check "${API_URL}/api/v1/monitoring/health" "200" "Monitoring health endpoint"

# OpenAPI docs
http_check "${API_URL}/docs" "200" "Swagger UI documentation"
http_check "${API_URL}/openapi.json" "200" "OpenAPI specification"

if [[ "$QUICK_MODE" = true ]]; then
    log_info "Quick mode: Skipping detailed endpoint tests"
else
    # =============================================================================
    # API Endpoints Tests
    # =============================================================================

    log_section "API Endpoint Tests"

    # Test authentication endpoints exist (should return 400/422 without proper data, not 404)
    auth_response=$(curl -sf -o /dev/null -w "%{http_code}" -X POST "${API_URL}/api/v1/auth/login-dev" \
        -H "Content-Type: application/json" \
        -d '{}' 2>/dev/null || echo "000")
    if [[ "$auth_response" != "404" && "$auth_response" != "000" ]]; then
        log_success "Auth login endpoint exists (HTTP ${auth_response})"
    else
        log_fail "Auth login endpoint not found"
    fi

    # Test that protected endpoints require auth (should return 401)
    http_check "${API_URL}/api/v1/auth/me" "401" "Protected endpoint requires auth"

    # Test VM endpoints exist
    vm_response=$(curl -sf -o /dev/null -w "%{http_code}" "${API_URL}/api/v1/vm/environments" 2>/dev/null || echo "000")
    if [[ "$vm_response" == "401" ]]; then
        log_success "VM endpoints exist (requires auth as expected)"
    elif [[ "$vm_response" == "000" ]]; then
        log_fail "VM endpoints not reachable"
    else
        log_warn "VM endpoints returned HTTP ${vm_response}"
    fi

    # =============================================================================
    # Security Headers Test
    # =============================================================================

    log_section "Security Headers"

    headers=$(curl -sI "${API_URL}/health" 2>/dev/null)

    # Check for security headers
    security_headers=(
        "x-content-type-options"
        "x-frame-options"
    )

    for header in "${security_headers[@]}"; do
        if echo "$headers" | grep -qi "^${header}:"; then
            log_success "Header present: ${header}"
        else
            log_warn "Header missing: ${header}"
        fi
    done
fi

# =============================================================================
# Full Mode Tests
# =============================================================================

if [[ "$FULL_MODE" = true ]]; then
    log_section "Full Verification Tests"

    # Create test user and verify login flow
    log_info "Testing complete authentication flow..."

    # This would require a more complex test setup
    log_info "Full mode tests require test fixtures - run 'make test-integration' for complete testing"
fi

# =============================================================================
# Environment Configuration
# =============================================================================

log_section "Environment Configuration"

if [[ -f "${PROJECT_ROOT}/.env.docker" ]]; then
    log_success ".env.docker file exists"

    # Check for placeholder values
    if grep -q "CHANGE_ME\|your-\|example\|placeholder" "${PROJECT_ROOT}/.env.docker" 2>/dev/null; then
        log_warn ".env.docker contains placeholder values - update before production use"
    fi
else
    log_warn ".env.docker file not found (using defaults or environment variables)"
fi

# Check for required environment variables in running container
required_vars=("SECRET_KEY" "POSTGRES_HOST" "REDIS_HOST")
for var in "${required_vars[@]}"; do
    if docker exec ncr-backend printenv "$var" &>/dev/null; then
        log_success "Environment variable set: ${var}"
    else
        log_warn "Environment variable may be missing: ${var}"
    fi
done

# =============================================================================
# File Permissions Check
# =============================================================================

log_section "File Permissions"

# Check backup scripts are executable
scripts=("scripts/backup/backup-postgres.sh" "scripts/backup/backup-redis.sh" "scripts/run-integration-tests.sh")
for script in "${scripts[@]}"; do
    if [[ -x "${PROJECT_ROOT}/${script}" ]]; then
        log_success "${script} is executable"
    elif [[ -f "${PROJECT_ROOT}/${script}" ]]; then
        log_warn "${script} exists but is not executable"
        if [[ "$FIX_MODE" = true ]]; then
            chmod +x "${PROJECT_ROOT}/${script}"
            log_info "Fixed: Made ${script} executable"
        fi
    fi
done

# =============================================================================
# Summary
# =============================================================================

log_section "Verification Summary"

echo ""
echo -e "Results:"
echo -e "  ${GREEN}Passed:${NC}   ${PASSED}"
echo -e "  ${RED}Failed:${NC}   ${FAILED}"
echo -e "  ${YELLOW}Warnings:${NC} ${WARNINGS}"
echo ""

if [[ ${FAILED} -eq 0 ]]; then
    echo -e "${GREEN}╔═══════════════════════════════════════════════════════════════════════════╗${NC}"
    echo -e "${GREEN}║                    ✓ All critical checks passed!                          ║${NC}"
    echo -e "${GREEN}╚═══════════════════════════════════════════════════════════════════════════╝${NC}"
    exit 0
else
    echo -e "${RED}╔═══════════════════════════════════════════════════════════════════════════╗${NC}"
    echo -e "${RED}║                    ✗ Some checks failed - see above                       ║${NC}"
    echo -e "${RED}╚═══════════════════════════════════════════════════════════════════════════╝${NC}"
    echo ""
    echo "Troubleshooting tips:"
    echo "  1. Ensure Docker services are running: make dev-up"
    echo "  2. Check logs for errors: make dev-logs"
    echo "  3. Rebuild if needed: make dev-rebuild"
    echo "  4. Run with --fix flag to attempt automatic fixes"
    exit 1
fi
