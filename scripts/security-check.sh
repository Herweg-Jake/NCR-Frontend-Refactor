#!/bin/bash
# =============================================================================
# NCR Platform Security Check Script
# =============================================================================
# Comprehensive security scanning for the NCR Platform.
# Checks for common security issues, vulnerabilities, and misconfigurations.
#
# Usage:
#   ./scripts/security-check.sh [options]
#
# Options:
#   --quick     Quick scan (critical issues only)
#   --full      Full scan including slow checks
#   --fix       Attempt to fix issues where possible
#   --report    Generate detailed report file
#
# =============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
REPORT_FILE="${PROJECT_ROOT}/security-report-$(date +%Y%m%d-%H%M%S).md"

# Flags
QUICK_MODE=false
FULL_MODE=false
FIX_MODE=false
REPORT_MODE=false

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
NC='\033[0m'

# Counters
CRITICAL=0
HIGH=0
MEDIUM=0
LOW=0
INFO=0

# =============================================================================
# Helpers
# =============================================================================

log_critical() {
    echo -e "${RED}[CRITICAL]${NC} $1"
    ((CRITICAL++))
    [[ "$REPORT_MODE" = true ]] && echo "- **CRITICAL**: $1" >> "$REPORT_FILE"
}

log_high() {
    echo -e "${RED}[HIGH]${NC} $1"
    ((HIGH++))
    [[ "$REPORT_MODE" = true ]] && echo "- **HIGH**: $1" >> "$REPORT_FILE"
}

log_medium() {
    echo -e "${YELLOW}[MEDIUM]${NC} $1"
    ((MEDIUM++))
    [[ "$REPORT_MODE" = true ]] && echo "- **MEDIUM**: $1" >> "$REPORT_FILE"
}

log_low() {
    echo -e "${BLUE}[LOW]${NC} $1"
    ((LOW++))
    [[ "$REPORT_MODE" = true ]] && echo "- **LOW**: $1" >> "$REPORT_FILE"
}

log_info() {
    echo -e "${CYAN}[INFO]${NC} $1"
    ((INFO++))
    [[ "$REPORT_MODE" = true ]] && echo "- **INFO**: $1" >> "$REPORT_FILE"
}

log_ok() {
    echo -e "${GREEN}[OK]${NC} $1"
}

log_section() {
    echo ""
    echo -e "${CYAN}━━━ $1 ━━━${NC}"
    echo ""
    [[ "$REPORT_MODE" = true ]] && echo -e "\n## $1\n" >> "$REPORT_FILE"
}

# =============================================================================
# Parse Arguments
# =============================================================================

while [[ $# -gt 0 ]]; do
    case $1 in
        --quick) QUICK_MODE=true; shift ;;
        --full) FULL_MODE=true; shift ;;
        --fix) FIX_MODE=true; shift ;;
        --report) REPORT_MODE=true; shift ;;
        *) echo "Unknown option: $1"; exit 1 ;;
    esac
done

# =============================================================================
# Initialize Report
# =============================================================================

if [[ "$REPORT_MODE" = true ]]; then
    cat > "$REPORT_FILE" << EOF
# NCR Platform Security Report

**Date:** $(date '+%Y-%m-%d %H:%M:%S')
**Mode:** $([ "$QUICK_MODE" = true ] && echo "Quick" || ([ "$FULL_MODE" = true ] && echo "Full" || echo "Standard"))

---

EOF
fi

# =============================================================================
# Start Security Check
# =============================================================================

echo ""
echo -e "${GREEN}╔═══════════════════════════════════════════════════════════════════════════╗${NC}"
echo -e "${GREEN}║                    NCR Platform Security Check                            ║${NC}"
echo -e "${GREEN}╚═══════════════════════════════════════════════════════════════════════════╝${NC}"
echo ""

# =============================================================================
# 1. Secrets Detection
# =============================================================================

log_section "Secrets Detection"

# Check for hardcoded secrets in code
echo "Scanning for hardcoded secrets..."

# Common secret patterns
secret_patterns=(
    "password\s*=\s*['\"][^'\"]+['\"]"
    "secret\s*=\s*['\"][^'\"]+['\"]"
    "api_key\s*=\s*['\"][^'\"]+['\"]"
    "token\s*=\s*['\"][^'\"]+['\"]"
    "-----BEGIN.*PRIVATE KEY-----"
    "AKID[A-Z0-9]{16}"
)

found_secrets=false
for pattern in "${secret_patterns[@]}"; do
    # Search in Python files (excluding tests and env examples)
    matches=$(grep -rniE "$pattern" "${PROJECT_ROOT}/backend/app" 2>/dev/null | grep -v "\.example\|\.md\|test_" || true)
    if [[ -n "$matches" ]]; then
        log_high "Potential hardcoded secret found: ${pattern:0:30}..."
        found_secrets=true
    fi
done

if [[ "$found_secrets" = false ]]; then
    log_ok "No obvious hardcoded secrets found in application code"
fi

# Check if .env files are in .gitignore
if grep -q "\.env" "${PROJECT_ROOT}/.gitignore" 2>/dev/null; then
    log_ok ".env files are in .gitignore"
else
    log_high ".env files should be in .gitignore"
fi

# Check for committed .env files
if git -C "$PROJECT_ROOT" ls-files --error-unmatch ".env" ".env.local" ".env.prod" 2>/dev/null; then
    log_critical "Environment files are committed to git!"
else
    log_ok "No .env files committed to git"
fi

# =============================================================================
# 2. Dependency Vulnerabilities
# =============================================================================

log_section "Dependency Vulnerabilities"

# Check Python dependencies
echo "Checking Python dependencies..."
if command -v pip &>/dev/null; then
    cd "${PROJECT_ROOT}/backend"

    # Check with safety if available
    if python -m safety check -r requirements.txt 2>/dev/null; then
        log_ok "No known vulnerabilities in Python dependencies"
    else
        log_medium "Some Python dependencies may have known vulnerabilities (run: safety check -r requirements.txt)"
    fi

    # Check with pip-audit if available
    if command -v pip-audit &>/dev/null; then
        if pip-audit -r requirements.txt 2>/dev/null; then
            log_ok "pip-audit found no issues"
        fi
    fi

    cd "$PROJECT_ROOT"
else
    log_info "pip not available, skipping Python dependency check"
fi

# Check NPM dependencies
echo "Checking NPM dependencies..."
if [[ -d "${PROJECT_ROOT}/frontend" ]] && command -v npm &>/dev/null; then
    cd "${PROJECT_ROOT}/frontend"
    audit_result=$(npm audit --json 2>/dev/null || true)

    critical_count=$(echo "$audit_result" | grep -o '"critical":[0-9]*' | grep -o '[0-9]*' | head -1 || echo "0")
    high_count=$(echo "$audit_result" | grep -o '"high":[0-9]*' | grep -o '[0-9]*' | head -1 || echo "0")

    if [[ "${critical_count:-0}" -gt 0 ]]; then
        log_critical "NPM audit found ${critical_count} critical vulnerabilities"
    elif [[ "${high_count:-0}" -gt 0 ]]; then
        log_high "NPM audit found ${high_count} high vulnerabilities"
    else
        log_ok "No critical/high NPM vulnerabilities found"
    fi
    cd "$PROJECT_ROOT"
else
    log_info "NPM not available or frontend not found"
fi

# =============================================================================
# 3. Configuration Security
# =============================================================================

log_section "Configuration Security"

# Check for DEBUG mode
echo "Checking for debug configurations..."
if grep -rq "DEBUG\s*=\s*True\|DEBUG\s*=\s*true" "${PROJECT_ROOT}/backend" 2>/dev/null | grep -v "test\|example"; then
    log_medium "DEBUG mode may be enabled in backend code"
fi

# Check CORS configuration
echo "Checking CORS configuration..."
if grep -rq 'allow_origins=\["\*"\]' "${PROJECT_ROOT}/backend" 2>/dev/null; then
    log_high "CORS allows all origins (*) - should be restricted in production"
fi

# Check for insecure cookie settings
echo "Checking cookie security..."
if grep -rq "httponly\s*=\s*False\|secure\s*=\s*False" "${PROJECT_ROOT}/backend" 2>/dev/null | grep -v test; then
    log_medium "Insecure cookie settings found"
else
    log_ok "Cookie settings appear secure"
fi

# Check SECRET_KEY
echo "Checking SECRET_KEY configuration..."
if grep -rq "SECRET_KEY.*=.*dev\|SECRET_KEY.*=.*test\|SECRET_KEY.*=.*example" "${PROJECT_ROOT}/.env.docker" 2>/dev/null; then
    log_high "Production may be using development SECRET_KEY"
fi

# =============================================================================
# 4. Docker Security
# =============================================================================

log_section "Docker Security"

echo "Checking Dockerfile security..."

# Check for running as root
if grep -rq "^USER root" "${PROJECT_ROOT}/backend/Dockerfile" 2>/dev/null; then
    log_medium "Dockerfile runs as root user"
fi

# Check for latest tag
if grep -rq "FROM.*:latest" "${PROJECT_ROOT}/backend/Dockerfile" "${PROJECT_ROOT}/frontend/Dockerfile" 2>/dev/null; then
    log_low "Dockerfile uses 'latest' tag - consider pinning versions"
fi

# Check docker-compose for exposed ports
echo "Checking exposed ports..."
if grep -rq "ports:" "${PROJECT_ROOT}/docker-compose.yml" 2>/dev/null; then
    log_info "Some ports are exposed in docker-compose.yml (review for production)"
fi

# =============================================================================
# 5. Code Security (Quick Static Analysis)
# =============================================================================

if [[ "$QUICK_MODE" != true ]]; then
    log_section "Code Security Analysis"

    echo "Running Bandit security scan..."
    if command -v bandit &>/dev/null || python -m bandit --version &>/dev/null 2>&1; then
        cd "${PROJECT_ROOT}/backend"
        bandit_output=$(python -m bandit -r app/ -ll -ii 2>&1 || true)

        if echo "$bandit_output" | grep -q "High:"; then
            high_issues=$(echo "$bandit_output" | grep -c "High:" || echo "0")
            log_high "Bandit found ${high_issues} high severity issues"
        else
            log_ok "Bandit found no high severity issues"
        fi

        if echo "$bandit_output" | grep -q "Medium:"; then
            medium_issues=$(echo "$bandit_output" | grep -c "Medium:" || echo "0")
            log_medium "Bandit found ${medium_issues} medium severity issues"
        fi
        cd "$PROJECT_ROOT"
    else
        log_info "Bandit not available (install with: pip install bandit)"
    fi

    # Check for SQL injection patterns
    echo "Checking for SQL injection patterns..."
    sql_injection_patterns=$(grep -rn "execute.*%\|execute.*format\|execute.*+" "${PROJECT_ROOT}/backend/app" 2>/dev/null | grep -v "test_\|\.pyc" || true)
    if [[ -n "$sql_injection_patterns" ]]; then
        log_medium "Potential SQL injection patterns found (review manually)"
    else
        log_ok "No obvious SQL injection patterns found"
    fi
fi

# =============================================================================
# 6. SSL/TLS Configuration
# =============================================================================

log_section "SSL/TLS Configuration"

# Check nginx SSL configuration
if [[ -f "${PROJECT_ROOT}/nginx/conf.d/default.conf" ]]; then
    if grep -q "ssl_protocols TLSv1.2 TLSv1.3" "${PROJECT_ROOT}/nginx/conf.d/default.conf"; then
        log_ok "TLS 1.2+ enforced in nginx"
    else
        log_medium "Review TLS protocol configuration in nginx"
    fi

    if grep -q "ssl_prefer_server_ciphers on" "${PROJECT_ROOT}/nginx/conf.d/default.conf"; then
        log_ok "Server cipher preference enabled"
    fi
else
    log_info "Nginx SSL configuration not found"
fi

# =============================================================================
# 7. Authentication & Authorization
# =============================================================================

log_section "Authentication & Authorization"

# Check for rate limiting
echo "Checking rate limiting..."
if grep -rq "RateLimiter\|rate_limit\|slowapi" "${PROJECT_ROOT}/backend" 2>/dev/null; then
    log_ok "Rate limiting appears to be implemented"
else
    log_medium "Consider implementing rate limiting"
fi

# Check for account lockout
if grep -rq "lockout\|account_lock\|max_attempts" "${PROJECT_ROOT}/backend" 2>/dev/null; then
    log_ok "Account lockout appears to be implemented"
else
    log_medium "Consider implementing account lockout"
fi

# Check for CSRF protection
if grep -rq "csrf\|CSRFProtect" "${PROJECT_ROOT}/backend" 2>/dev/null; then
    log_ok "CSRF protection appears to be implemented"
else
    log_low "Review CSRF protection implementation"
fi

# =============================================================================
# Summary
# =============================================================================

log_section "Security Check Summary"

echo ""
echo "═══════════════════════════════════════════════════════════════"
echo ""
printf "  ${RED}Critical:${NC} %d\n" "$CRITICAL"
printf "  ${RED}High:${NC}     %d\n" "$HIGH"
printf "  ${YELLOW}Medium:${NC}   %d\n" "$MEDIUM"
printf "  ${BLUE}Low:${NC}      %d\n" "$LOW"
printf "  ${CYAN}Info:${NC}     %d\n" "$INFO"
echo ""
echo "═══════════════════════════════════════════════════════════════"
echo ""

TOTAL_ISSUES=$((CRITICAL + HIGH + MEDIUM + LOW))

if [[ "$REPORT_MODE" = true ]]; then
    cat >> "$REPORT_FILE" << EOF

---

## Summary

| Severity | Count |
|----------|-------|
| Critical | $CRITICAL |
| High | $HIGH |
| Medium | $MEDIUM |
| Low | $LOW |
| Info | $INFO |

**Total Issues:** $TOTAL_ISSUES

---

*Report generated on $(date)*
EOF
    echo "Report saved to: $REPORT_FILE"
fi

if [[ $CRITICAL -gt 0 ]]; then
    echo -e "${RED}CRITICAL issues found - immediate action required!${NC}"
    exit 2
elif [[ $HIGH -gt 0 ]]; then
    echo -e "${RED}High severity issues found - please review and fix${NC}"
    exit 1
elif [[ $MEDIUM -gt 0 ]]; then
    echo -e "${YELLOW}Medium severity issues found - consider fixing${NC}"
    exit 0
else
    echo -e "${GREEN}No critical or high severity issues found${NC}"
    exit 0
fi
