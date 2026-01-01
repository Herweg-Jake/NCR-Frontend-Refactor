# Performance Tests

This directory contains k6 performance tests for the NCR Platform.

## Prerequisites

Install k6:

```bash
# macOS
brew install k6

# Linux
sudo gpg -k
sudo gpg --no-default-keyring --keyring /usr/share/keyrings/k6-archive-keyring.gpg --keyserver hkp://keyserver.ubuntu.com:80 --recv-keys C5AD17C747E3415A3642D57D77C6C491D6AC1D69
echo "deb [signed-by=/usr/share/keyrings/k6-archive-keyring.gpg] https://dl.k6.io/deb stable main" | sudo tee /etc/apt/sources.list.d/k6.list
sudo apt-get update
sudo apt-get install k6

# Windows
choco install k6

# Docker
docker pull grafana/k6
```

## Running Tests

### Basic Load Test
```bash
k6 run load-test.js
```

### With Environment Variables
```bash
BASE_URL=http://localhost:8000 k6 run load-test.js
```

### API Endpoint Tests
```bash
k6 run api-tests.js
```

### WebSocket Tests
```bash
k6 run websocket-tests.js
```

### Full Performance Suite
```bash
./run-all-tests.sh
```

## Test Configuration

Tests can be configured via environment variables:

| Variable | Description | Default |
|----------|-------------|---------|
| `BASE_URL` | API base URL | `http://localhost:8000` |
| `WS_URL` | WebSocket URL | `ws://localhost:8000` |
| `VUS` | Number of virtual users | `10` |
| `DURATION` | Test duration | `30s` |
| `RAMP_UP` | Ramp up time | `10s` |

## Test Scenarios

### 1. Load Test (`load-test.js`)
Simulates normal user load with gradual ramp-up.

- **Stages**: Ramp up → Sustained load → Ramp down
- **Metrics**: Response time, throughput, error rate

### 2. API Tests (`api-tests.js`)
Tests individual API endpoints for performance.

- Auth endpoints (login, logout, refresh)
- VM endpoints (list, status, operations)
- Assignment endpoints (list, submit, grade)
- Monitoring endpoints (metrics, alerts)

### 3. WebSocket Tests (`websocket-tests.js`)
Tests WebSocket connections at scale.

- Connection establishment time
- Message latency
- Connection stability
- Concurrent connections

### 4. Stress Test (`stress-test.js`)
Pushes the system beyond normal load to find limits.

- Gradually increases load until failures
- Identifies breaking points
- Measures recovery time

### 5. Soak Test (`soak-test.js`)
Runs for extended period to detect memory leaks or degradation.

- Low/medium load for extended duration
- Monitors for performance degradation
- Checks resource usage over time

## Performance Thresholds

| Metric | Target | Critical |
|--------|--------|----------|
| Response time (p95) | < 500ms | < 1000ms |
| Error rate | < 1% | < 5% |
| Throughput | > 100 rps | > 50 rps |
| WebSocket connect | < 200ms | < 500ms |

## Output

Results are saved to:
- `results/` - JSON output files
- Console output with summary statistics

## Generating Reports

```bash
# Run with JSON output
k6 run --out json=results/output.json load-test.js

# Generate HTML report (requires k6-reporter)
k6 run --out json=results/output.json load-test.js
```

## CI Integration

These tests can be run in CI/CD pipelines. See `.github/workflows/performance.yml` for configuration.
