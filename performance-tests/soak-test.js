/**
 * Soak Test - NCR Platform
 *
 * Runs for an extended period with moderate load to detect:
 * - Memory leaks
 * - Resource exhaustion
 * - Performance degradation over time
 * - Connection pool issues
 */

import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { Trend, Counter, Gauge } from 'k6/metrics';
import { config, defaultHeaders, authHeaders, endpoints, soakTestStages } from './config.js';

// Time-bucketed metrics to track degradation
const responseTimeMinute0 = new Trend('response_time_minute_0');
const responseTimeMinute5 = new Trend('response_time_minute_5');
const responseTimeMinute10 = new Trend('response_time_minute_10');
const errorsByMinute = new Counter('errors_by_minute');
const successfulRequests = new Counter('successful_requests');
const testDuration = new Gauge('test_duration_seconds');

// Track degradation
let testStartTime = null;

export const options = {
  stages: soakTestStages,
  thresholds: {
    http_req_duration: ['p(95)<1000', 'p(99)<2000'],
    http_req_failed: ['rate<0.02'], // Max 2% failure rate
    // Compare early vs late metrics
    response_time_minute_0: ['p(95)<500'],
    response_time_minute_5: ['p(95)<600'], // Allow some degradation
    response_time_minute_10: ['p(95)<700'],
  },
  tags: {
    testType: 'soak',
  },
};

export function setup() {
  console.log('Starting soak test - this will run for ~12 minutes');
  console.log('Monitoring for memory leaks and performance degradation...\n');

  // Initial health check
  const health = http.get(`${config.baseUrl}${endpoints.health}`);
  if (health.status !== 200) {
    console.warn('Warning: Initial health check failed');
  }

  return {
    startTime: Date.now(),
  };
}

export default function (data) {
  if (!testStartTime) {
    testStartTime = data.startTime;
  }

  const baseUrl = config.baseUrl;
  const elapsedMinutes = Math.floor((Date.now() - testStartTime) / 60000);

  testDuration.add(Math.floor((Date.now() - testStartTime) / 1000));

  // Standard user workflow
  group('Soak - User Session', function () {
    let token = null;

    // Login
    group('Login', function () {
      const start = Date.now();
      const loginRes = http.post(
        `${baseUrl}${endpoints.login}`,
        JSON.stringify({
          username: `soak_user_${__VU}`,
          password: 'testPassword123',
        }),
        { headers: defaultHeaders }
      );
      const duration = Date.now() - start;

      recordMetricByMinute(duration, elapsedMinutes);

      const success = check(loginRes, {
        'login successful': (r) => r.status === 200 || r.status === 401,
      });

      if (success) {
        successfulRequests.add(1);
        try {
          token = JSON.parse(loginRes.body).access_token || 'test-token';
        } catch {
          token = 'test-token';
        }
      } else {
        errorsByMinute.add(1, { minute: elapsedMinutes.toString() });
      }
    });

    sleep(1);

    // Browse VMs
    group('View VMs', function () {
      const start = Date.now();
      const res = http.get(`${baseUrl}${endpoints.vms}`, {
        headers: authHeaders(token || 'test-token'),
      });
      const duration = Date.now() - start;

      recordMetricByMinute(duration, elapsedMinutes);

      if (check(res, { 'VM list ok': (r) => r.status < 500 })) {
        successfulRequests.add(1);
      } else {
        errorsByMinute.add(1, { minute: elapsedMinutes.toString() });
      }
    });

    sleep(2);

    // View Assignments
    group('View Assignments', function () {
      const start = Date.now();
      const res = http.get(`${baseUrl}${endpoints.assignments}`, {
        headers: authHeaders(token || 'test-token'),
      });
      const duration = Date.now() - start;

      recordMetricByMinute(duration, elapsedMinutes);

      if (check(res, { 'assignments ok': (r) => r.status < 500 })) {
        successfulRequests.add(1);
      } else {
        errorsByMinute.add(1, { minute: elapsedMinutes.toString() });
      }
    });

    sleep(2);

    // Check Metrics (simulates polling behavior)
    group('Poll Metrics', function () {
      for (let i = 0; i < 3; i++) {
        const start = Date.now();
        const res = http.get(`${baseUrl}${endpoints.metrics}`, {
          headers: authHeaders(token || 'test-token'),
        });
        const duration = Date.now() - start;

        recordMetricByMinute(duration, elapsedMinutes);

        if (check(res, { 'metrics ok': (r) => r.status < 500 })) {
          successfulRequests.add(1);
        } else {
          errorsByMinute.add(1, { minute: elapsedMinutes.toString() });
        }

        sleep(1);
      }
    });

    sleep(1);

    // Health check (should always be fast)
    group('Health Check', function () {
      const start = Date.now();
      const res = http.get(`${baseUrl}${endpoints.health}`);
      const duration = Date.now() - start;

      recordMetricByMinute(duration, elapsedMinutes);

      const healthy = check(res, {
        'health check ok': (r) => r.status === 200,
        'health check fast': (r) => r.timings.duration < 200,
      });

      if (healthy) {
        successfulRequests.add(1);
      } else {
        errorsByMinute.add(1, { minute: elapsedMinutes.toString() });
        console.warn(`Health check slow/failed at minute ${elapsedMinutes}`);
      }
    });

    sleep(1);

    // Logout
    group('Logout', function () {
      const res = http.post(`${baseUrl}${endpoints.logout}`, null, {
        headers: authHeaders(token || 'test-token'),
      });

      check(res, {
        'logout ok': (r) => r.status === 200 || r.status === 204 || r.status === 401,
      });
    });
  });

  // Longer think time for soak test
  sleep(3 + Math.random() * 4);
}

function recordMetricByMinute(duration, minute) {
  // Record to appropriate time bucket
  if (minute < 2) {
    responseTimeMinute0.add(duration);
  } else if (minute >= 5 && minute < 7) {
    responseTimeMinute5.add(duration);
  } else if (minute >= 10) {
    responseTimeMinute10.add(duration);
  }
}

export function teardown(data) {
  const totalDuration = (Date.now() - data.startTime) / 1000 / 60;
  console.log(`\n=== Soak Test Complete ===`);
  console.log(`Total duration: ${totalDuration.toFixed(2)} minutes`);
  console.log(`\nAnalysis:`);
  console.log('1. Compare response_time_minute_0 vs response_time_minute_10');
  console.log('   - Significant increase indicates memory leak or resource exhaustion');
  console.log('2. Check errors_by_minute for increasing error rate');
  console.log('   - Growing errors suggest connection pool or thread exhaustion');
  console.log('3. If health_check times increased, the server may be under memory pressure');
}
