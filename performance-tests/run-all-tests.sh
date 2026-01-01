#!/bin/bash

# Performance Test Runner
# Runs all k6 performance tests and generates reports

set -e

# Configuration
BASE_URL="${BASE_URL:-http://localhost:8000}"
RESULTS_DIR="results"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}=== NCR Platform Performance Tests ===${NC}"
echo -e "Target: ${BASE_URL}"
echo -e "Timestamp: ${TIMESTAMP}"
echo ""

# Create results directory
mkdir -p "${RESULTS_DIR}"

# Function to run a test
run_test() {
    local test_name=$1
    local test_file=$2
    local output_file="${RESULTS_DIR}/${test_name}_${TIMESTAMP}.json"

    echo -e "${YELLOW}Running ${test_name}...${NC}"

    if k6 run --out json="${output_file}" "${test_file}" 2>&1; then
        echo -e "${GREEN}✓ ${test_name} completed${NC}"
        return 0
    else
        echo -e "${RED}✗ ${test_name} failed${NC}"
        return 1
    fi
}

# Check if k6 is installed
if ! command -v k6 &> /dev/null; then
    echo -e "${RED}Error: k6 is not installed${NC}"
    echo "Install k6 from: https://k6.io/docs/get-started/installation/"
    exit 1
fi

# Check if service is running
echo "Checking if service is running..."
if curl -s "${BASE_URL}/api/v1/health" > /dev/null 2>&1; then
    echo -e "${GREEN}✓ Service is running${NC}"
else
    echo -e "${YELLOW}⚠ Service may not be running at ${BASE_URL}${NC}"
    echo "Tests will continue but may show failures"
fi
echo ""

# Parse arguments
TESTS_TO_RUN="$@"
if [ -z "$TESTS_TO_RUN" ]; then
    TESTS_TO_RUN="load api stress"
fi

# Track results
PASSED=0
FAILED=0

# Run selected tests
for test in $TESTS_TO_RUN; do
    case $test in
        load)
            if run_test "load-test" "load-test.js"; then
                ((PASSED++))
            else
                ((FAILED++))
            fi
            ;;
        api)
            if run_test "api-tests" "api-tests.js"; then
                ((PASSED++))
            else
                ((FAILED++))
            fi
            ;;
        websocket|ws)
            if run_test "websocket-tests" "websocket-tests.js"; then
                ((PASSED++))
            else
                ((FAILED++))
            fi
            ;;
        stress)
            if run_test "stress-test" "stress-test.js"; then
                ((PASSED++))
            else
                ((FAILED++))
            fi
            ;;
        soak)
            echo -e "${YELLOW}Note: Soak test runs for ~12 minutes${NC}"
            if run_test "soak-test" "soak-test.js"; then
                ((PASSED++))
            else
                ((FAILED++))
            fi
            ;;
        all)
            run_test "load-test" "load-test.js" && ((PASSED++)) || ((FAILED++))
            run_test "api-tests" "api-tests.js" && ((PASSED++)) || ((FAILED++))
            run_test "websocket-tests" "websocket-tests.js" && ((PASSED++)) || ((FAILED++))
            run_test "stress-test" "stress-test.js" && ((PASSED++)) || ((FAILED++))
            ;;
        *)
            echo -e "${RED}Unknown test: ${test}${NC}"
            echo "Available tests: load, api, websocket, stress, soak, all"
            ;;
    esac
    echo ""
done

# Summary
echo -e "${BLUE}=== Test Summary ===${NC}"
echo -e "Passed: ${GREEN}${PASSED}${NC}"
echo -e "Failed: ${RED}${FAILED}${NC}"
echo ""
echo "Results saved to: ${RESULTS_DIR}/"

# Exit with failure if any tests failed
if [ $FAILED -gt 0 ]; then
    exit 1
fi
