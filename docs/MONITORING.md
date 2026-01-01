# NCR Platform Monitoring Guide

Comprehensive guide for setting up and configuring monitoring for the NCR Platform.

---

## Table of Contents

- [Overview](#overview)
- [Internal Health Endpoints](#internal-health-endpoints)
- [External Monitoring Setup](#external-monitoring-setup)
- [Alerting Configuration](#alerting-configuration)
- [Performance Monitoring](#performance-monitoring)
- [Log Aggregation](#log-aggregation)
- [Dashboard Setup](#dashboard-setup)

---

## Overview

The NCR Platform monitoring strategy consists of:

1. **Internal Health Endpoints** - Built-in API endpoints for health checks
2. **External Monitoring** - Uptime monitoring services (UptimeRobot, Pingdom)
3. **Alerting** - Threshold-based alerts with notifications
4. **APM** - Application performance monitoring
5. **Log Aggregation** - Centralized logging

---

## Internal Health Endpoints

### Primary Health Check

**Endpoint:** `GET /api/v1/monitoring/health`

```bash
curl -s https://ncr.example.edu/api/v1/monitoring/health | jq
```

**Response:**
```json
{
  "status": "healthy",
  "checks": {
    "database": true,
    "redis": true,
    "disk_space": true
  },
  "timestamp": "2026-01-01T12:00:00Z"
}
```

**Status Values:**
- `healthy` - All checks passing
- `degraded` - One or more checks failing

### System Metrics

**Endpoint:** `GET /api/v1/monitoring/metrics/system` (Admin only)

Returns CPU, memory, and disk usage.

### VM Metrics

**Endpoint:** `GET /api/v1/monitoring/metrics/vms`

Returns VM status breakdown and uptime percentage.

### Quick Health Check Script

```bash
#!/bin/bash
# health-check.sh - Quick health check script

ENDPOINT="https://ncr.example.edu/api/v1/monitoring/health"

response=$(curl -s -w "\n%{http_code}" "$ENDPOINT")
http_code=$(echo "$response" | tail -n1)
body=$(echo "$response" | head -n-1)

if [ "$http_code" -eq 200 ]; then
    status=$(echo "$body" | jq -r '.status')
    if [ "$status" = "healthy" ]; then
        echo "OK - System healthy"
        exit 0
    else
        echo "WARNING - System degraded"
        echo "$body" | jq '.checks'
        exit 1
    fi
else
    echo "CRITICAL - Health check failed (HTTP $http_code)"
    exit 2
fi
```

---

## External Monitoring Setup

### UptimeRobot (Free Tier)

1. Create account at https://uptimerobot.com
2. Add monitors:

| Monitor Name | Type | URL | Interval |
|--------------|------|-----|----------|
| NCR Health | HTTP(s) | `https://ncr.example.edu/api/v1/monitoring/health` | 5 min |
| NCR Frontend | HTTP(s) | `https://ncr.example.edu/` | 5 min |
| NCR API | HTTP(s) | `https://ncr.example.edu/api/v1/` | 5 min |

3. Configure alerts (email, Slack, webhook)
4. Set up status page (optional)

### Pingdom

1. Create checks for:
   - Health endpoint (keyword: `healthy`)
   - Frontend availability
   - API response time

### Healthchecks.io (Cron Monitoring)

For backup scripts and scheduled tasks:

```bash
# Add to backup script
curl -fsS -m 10 --retry 5 https://hc-ping.com/YOUR-UUID-HERE
```

---

## Alerting Configuration

### Default Alert Rules

Create these alert rules via the API or database:

```bash
# Create alert rules
curl -X POST "https://ncr.example.edu/api/v1/monitoring/alerts/rules" \
  -H "Content-Type: application/json" \
  -b cookies.txt \
  -d '{
    "name": "High CPU Usage",
    "description": "CPU usage exceeds 80%",
    "metric_type": "system",
    "metric_name": "cpu_usage",
    "condition": "greater_than",
    "threshold": 80,
    "severity": "warning",
    "notification_channels": ["email", "slack"],
    "cooldown_minutes": 15
  }'
```

### Recommended Thresholds

| Metric | Warning | Critical | Check Interval |
|--------|---------|----------|----------------|
| CPU Usage | 80% | 95% | 1 min |
| Memory Usage | 85% | 95% | 1 min |
| Disk Usage | 80% | 90% | 5 min |
| DB Connections | 80% pool | 95% pool | 1 min |
| Response Time | 2s | 5s | 1 min |
| Error Rate | 1% | 5% | 1 min |
| VM Failures | 1 | 5 | 5 min |

### Alert Rule SQL Insert

```sql
-- Insert default alert rules
INSERT INTO alert_rules (name, description, metric_type, metric_name, condition, threshold, severity, notification_channels, cooldown_minutes, is_active, created_by)
VALUES
  ('High CPU Usage', 'CPU usage exceeds 80%', 'system', 'cpu_usage', 'greater_than', 80, 'warning', '["email"]', 15, true, 1),
  ('Critical CPU Usage', 'CPU usage exceeds 95%', 'system', 'cpu_usage', 'greater_than', 95, 'critical', '["email", "slack"]', 5, true, 1),
  ('High Memory Usage', 'Memory usage exceeds 85%', 'system', 'memory_usage', 'greater_than', 85, 'warning', '["email"]', 15, true, 1),
  ('Critical Memory Usage', 'Memory usage exceeds 95%', 'system', 'memory_usage', 'greater_than', 95, 'critical', '["email", "slack"]', 5, true, 1),
  ('High Disk Usage', 'Disk usage exceeds 80%', 'system', 'disk_usage', 'greater_than', 80, 'warning', '["email"]', 60, true, 1),
  ('Critical Disk Usage', 'Disk usage exceeds 90%', 'system', 'disk_usage', 'greater_than', 90, 'critical', '["email", "slack"]', 15, true, 1),
  ('Database Connection Pool', 'DB connections exceed 80%', 'database', 'connection_pool', 'greater_than', 80, 'warning', '["email"]', 10, true, 1),
  ('High Error Rate', 'Error rate exceeds 1%', 'api', 'error_rate', 'greater_than', 1, 'warning', '["email"]', 15, true, 1);
```

### Notification Channels

#### Email Configuration

Already configured via `EMAIL_*` environment variables. Alerts use the email queue system.

#### Slack Webhook

Add to `.env.prod`:
```bash
SLACK_WEBHOOK_URL=https://hooks.slack.com/services/T00/B00/XXX
SLACK_ALERT_CHANNEL=#ncr-alerts
```

#### PagerDuty Integration

Add to `.env.prod`:
```bash
PAGERDUTY_ROUTING_KEY=your-routing-key
PAGERDUTY_SERVICE_ID=your-service-id
```

---

## Performance Monitoring

### Application Performance Monitoring (APM)

#### Option 1: Prometheus + Grafana

**prometheus.yml:**
```yaml
global:
  scrape_interval: 15s

scrape_configs:
  - job_name: 'ncr-backend'
    static_configs:
      - targets: ['backend:8000']
    metrics_path: /metrics

  - job_name: 'nginx'
    static_configs:
      - targets: ['nginx:9113']

  - job_name: 'postgres'
    static_configs:
      - targets: ['postgres-exporter:9187']

  - job_name: 'redis'
    static_configs:
      - targets: ['redis-exporter:9121']
```

#### Option 2: New Relic

Add to `requirements.txt`:
```
newrelic
```

Add to startup:
```bash
NEW_RELIC_LICENSE_KEY=your-key newrelic-admin run-program gunicorn ...
```

#### Option 3: Sentry (Error Tracking)

Add to `requirements.txt`:
```
sentry-sdk[fastapi]
```

Add to `app_main.py`:
```python
import sentry_sdk
sentry_sdk.init(
    dsn="https://xxx@sentry.io/xxx",
    traces_sample_rate=0.1,
    environment=os.getenv("ENVIRONMENT", "development")
)
```

### Key Metrics to Track

| Category | Metric | Target |
|----------|--------|--------|
| Latency | p50 response time | < 100ms |
| Latency | p95 response time | < 500ms |
| Latency | p99 response time | < 2s |
| Throughput | Requests/second | Baseline + 50% |
| Errors | Error rate | < 0.1% |
| Saturation | CPU usage | < 70% avg |
| Saturation | Memory usage | < 80% avg |
| Saturation | DB connections | < 70% pool |

---

## Log Aggregation

### Docker Logging

Configure in `docker-compose.prod.yml`:
```yaml
services:
  backend:
    logging:
      driver: "json-file"
      options:
        max-size: "100m"
        max-file: "5"
```

### Centralized Logging Options

#### Option 1: Loki + Grafana

Add to `docker-compose.prod.yml`:
```yaml
  loki:
    image: grafana/loki:2.9.0
    ports:
      - "3100:3100"
    volumes:
      - loki-data:/loki
    command: -config.file=/etc/loki/local-config.yaml

  promtail:
    image: grafana/promtail:2.9.0
    volumes:
      - /var/log:/var/log:ro
      - ./promtail-config.yml:/etc/promtail/config.yml
    command: -config.file=/etc/promtail/config.yml
```

#### Option 2: ELK Stack

For larger deployments, consider Elasticsearch + Logstash + Kibana.

#### Option 3: Cloud Logging

- AWS CloudWatch Logs
- Google Cloud Logging
- Azure Monitor Logs

### Log Retention Policy

| Log Type | Retention | Storage |
|----------|-----------|---------|
| Application logs | 30 days | Local/Cloud |
| Access logs | 90 days | Cloud |
| Audit logs | 1 year | Cloud (encrypted) |
| Error logs | 90 days | Cloud |
| Security logs | 1 year | Cloud (encrypted) |

---

## Dashboard Setup

### Grafana Dashboard

Example dashboard panels:

1. **System Overview**
   - CPU, Memory, Disk gauges
   - Request rate graph
   - Error rate graph

2. **VM Status**
   - Running/Stopped pie chart
   - VM operations timeline
   - Resource usage heatmap

3. **User Activity**
   - Active users count
   - Login attempts
   - API usage by endpoint

4. **Alerts**
   - Active alerts table
   - Alert history timeline
   - Alert by severity pie chart

### Sample Grafana Dashboard JSON

```json
{
  "dashboard": {
    "title": "NCR Platform Overview",
    "panels": [
      {
        "title": "System Health",
        "type": "stat",
        "targets": [
          {
            "expr": "up{job=\"ncr-backend\"}",
            "legendFormat": "Backend"
          }
        ]
      },
      {
        "title": "CPU Usage",
        "type": "gauge",
        "targets": [
          {
            "expr": "system_cpu_usage_percent"
          }
        ],
        "fieldConfig": {
          "defaults": {
            "thresholds": {
              "steps": [
                {"color": "green", "value": 0},
                {"color": "yellow", "value": 70},
                {"color": "red", "value": 90}
              ]
            }
          }
        }
      },
      {
        "title": "Request Rate",
        "type": "graph",
        "targets": [
          {
            "expr": "rate(http_requests_total[5m])"
          }
        ]
      }
    ]
  }
}
```

---

## Monitoring Checklist

### Daily
- [ ] Check system health endpoint
- [ ] Review active alerts
- [ ] Check disk space usage
- [ ] Verify backup completion

### Weekly
- [ ] Review error logs
- [ ] Check performance trends
- [ ] Review security logs
- [ ] Update alert thresholds if needed

### Monthly
- [ ] Review capacity planning
- [ ] Test alerting pipeline
- [ ] Review and rotate logs
- [ ] Update monitoring documentation

---

## Troubleshooting

### Health Check Failing

```bash
# Check individual services
docker compose -f docker-compose.prod.yml ps

# Check logs
docker compose -f docker-compose.prod.yml logs backend
docker compose -f docker-compose.prod.yml logs postgres
docker compose -f docker-compose.prod.yml logs redis

# Test database connection
docker exec ncr-postgres pg_isready

# Test Redis connection
docker exec ncr-redis redis-cli ping
```

### High CPU/Memory

```bash
# Find resource-heavy containers
docker stats --no-stream

# Check for runaway processes
docker exec ncr-backend top -b -n 1 | head -20

# Restart if needed
docker compose -f docker-compose.prod.yml restart backend
```

### Alert Storm

```bash
# Temporarily silence alerts
curl -X POST "https://ncr.example.edu/api/v1/monitoring/silence" \
  -H "Content-Type: application/json" \
  -d '{"duration_minutes": 60, "reason": "Investigating issues"}'

# Bulk acknowledge alerts
curl -X POST "https://ncr.example.edu/api/v1/monitoring/alerts/bulk-acknowledge" \
  -H "Content-Type: application/json" \
  -d '{"alert_ids": [1, 2, 3]}'
```

---

*Documentation Version: 1.0*
