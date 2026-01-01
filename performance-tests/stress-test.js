/**
 * Stress Test - NCR Platform
 *
 * Pushes the system beyond normal load to identify breaking points.
 * Gradually increases load until failures occur, then measures recovery.
 */

import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { Counter, Rate, Trend, Gauge } from 'k6/metrics';
import { config, defaultHeaders, authHeaders, endpoints, stressTestStages } from './config.js';

// Custom metrics
const requestsPerSecond = new Trend('requests_per_second');
const errorsByStage = new Counter('errors_by_stage');
const responseTimeByLoad = new Trend('response_time_by_load');
const currentVUs = new Gauge('current_vus');
const breakingPointHit = new Counter('breaking_point_reached');

export const options = {
  stages: stressTestStages,
  thresholds: {
    // More lenient thresholds for stress testing
    http_req_duration: ['p(95)<2000', 'p(99)<5000'],
    http_req_failed: ['rate<0.10'], // Allow up to 10% failures
    errors_by_stage: ['count<100'],
  },
  // Don't abort on threshold breaches - we want to see the breaking point
  abortOnFail: false,
  // Additional tags for analysis
  tags: {
    testType: 'stress',
  },
};

// Track which stage we're in
let currentStage = 0;
const stageBreakpoints = [10, 40, 50, 80, 90, 120, 140];

export function setup() {
  console.log('Starting stress test...');
  console.log('Stages: Ramp up -> Normal load -> Stress -> Peak -> Recovery');

  // Verify service is running
  const health = http.get(`${config.baseUrl}${endpoints.health}`);
  if (health.status !== 200) {
    console.warn('Warning: Health check failed before stress test');
  }

  return {
    startTime: Date.now(),
    breakingPointVUs: null,
  };
}

export default function (data) {
  const baseUrl = config.baseUrl;
  const vu = __VU;

  // Track current VU count
  currentVUs.add(vu);

  // Determine current load stage based on VU count
  const loadLevel = getLoadLevel(vu);

  group(`Stress Test - ${loadLevel}`, function () {
    // 1. Health check (lightweight)
    group('Health Check', function () {
      const start = Date.now();
      const res = http.get(`${baseUrl}${endpoints.health}`);
      const duration = Date.now() - start;

      responseTimeByLoad.add(duration, { load: loadLevel });

      const success = check(res, {
        'health check passes': (r) => r.status === 200,
        'health check fast': (r) => r.timings.duration < 500,
      });

      if (!success) {
        errorsByStage.add(1, { stage: loadLevel });
        if (vu > 40) {
          breakingPointHit.add(1);
        }
      }
    });

    // 2. Authentication under load
    group('Auth Stress', function () {
      const start = Date.now();
      const loginRes = http.post(
        `${baseUrl}${endpoints.login}`,
        JSON.stringify({
          username: `stress_user_${vu}`,
          password: 'testPassword123',
        }),
        { headers: defaultHeaders }
      );
      const duration = Date.now() - start;

      responseTimeByLoad.add(duration, { load: loadLevel, endpoint: 'login' });

      const success = check(loginRes, {
        'login responds': (r) => r.status !== 0,
        'login not too slow': (r) => r.timings.duration < 3000,
      });

      if (!success || loginRes.status >= 500) {
        errorsByStage.add(1, { stage: loadLevel, endpoint: 'login' });
      }
    });

    sleep(0.5);

    // 3. API endpoints under load
    group('API Stress', function () {
      const token = 'test-token';

      // Rapid fire multiple endpoints
      const endpoints_to_test = [
        { url: endpoints.vms, name: 'vms' },
        { url: endpoints.assignments, name: 'assignments' },
        { url: endpoints.metrics, name: 'metrics' },
      ];

      for (const ep of endpoints_to_test) {
        const start = Date.now();
        const res = http.get(`${baseUrl}${ep.url}`, {
          headers: authHeaders(token),
        });
        const duration = Date.now() - start;

        responseTimeByLoad.add(duration, { load: loadLevel, endpoint: ep.name });

        const success = check(res, {
          [`${ep.name} responds`]: (r) => r.status !== 0,
          [`${ep.name} not server error`]: (r) => r.status < 500,
        });

        if (!success || res.status >= 500) {
          errorsByStage.add(1, { stage: loadLevel, endpoint: ep.name });
        }
      }
    });

    sleep(0.3);

    // 4. Database-heavy operations
    group('Database Stress', function () {
      const token = 'test-token';

      // Simulate heavy database read
      const start = Date.now();
      const res = http.get(`${baseUrl}${endpoints.assignments}?limit=100&include_submissions=true`, {
        headers: authHeaders(token),
      });
      const duration = Date.now() - start;

      responseTimeByLoad.add(duration, { load: loadLevel, endpoint: 'db_heavy' });

      if (res.status >= 500) {
        errorsByStage.add(1, { stage: loadLevel, endpoint: 'db_heavy' });
      }
    });
  });

  // Minimal sleep to maximize load
  sleep(0.1 + Math.random() * 0.4);
}

function getLoadLevel(vu) {
  if (vu <= 10) return 'ramp_up';
  if (vu <= 30) return 'normal';
  if (vu <= 40) return 'elevated';
  if (vu <= 50) return 'stress';
  return 'peak';
}

export function teardown(data) {
  const duration = (Date.now() - data.startTime) / 1000;
  console.log(`\nStress test completed in ${duration.toFixed(2)} seconds`);
  console.log('\n=== Stress Test Summary ===');
  console.log('Review the metrics above to identify:');
  console.log('1. At what VU count response times start degrading');
  console.log('2. At what VU count errors start occurring');
  console.log('3. Whether the system recovers after peak load');
  console.log('4. Which endpoints are most affected by load');
}
