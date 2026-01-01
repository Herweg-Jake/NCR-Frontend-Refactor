/**
 * Load Test - NCR Platform
 *
 * Simulates typical user behavior patterns with gradual load increase.
 * Tests the application under normal expected load conditions.
 */

import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { Counter, Rate, Trend } from 'k6/metrics';
import { config, defaultHeaders, authHeaders, endpoints, loadTestStages, randomSleep } from './config.js';

// Custom metrics
const loginDuration = new Trend('login_duration');
const vmListDuration = new Trend('vm_list_duration');
const assignmentListDuration = new Trend('assignment_list_duration');
const errorRate = new Rate('errors');
const successfulLogins = new Counter('successful_logins');

// Test configuration
export const options = {
  stages: loadTestStages,
  thresholds: {
    http_req_duration: ['p(95)<500', 'p(99)<1000'],
    http_req_failed: ['rate<0.01'],
    errors: ['rate<0.05'],
    login_duration: ['p(95)<1000'],
    vm_list_duration: ['p(95)<500'],
    assignment_list_duration: ['p(95)<500'],
  },
  // Tags for grouping in analysis
  tags: {
    testType: 'load',
  },
};

// Setup function - runs once before the test
export function setup() {
  console.log(`Load test starting against ${config.baseUrl}`);

  // Verify the service is reachable
  const healthCheck = http.get(`${config.baseUrl}${endpoints.health}`);
  if (healthCheck.status !== 200) {
    console.error('Health check failed - is the service running?');
  }

  return { startTime: Date.now() };
}

// Main test function - runs for each virtual user
export default function (data) {
  const baseUrl = config.baseUrl;
  let authToken = null;

  // Simulate user behavior
  group('User Session', function () {
    // 1. Login
    group('Login', function () {
      const loginStart = Date.now();
      const loginRes = http.post(
        `${baseUrl}${endpoints.login}`,
        JSON.stringify({
          username: `testuser_${__VU}`,
          password: 'testPassword123',
        }),
        { headers: defaultHeaders }
      );

      loginDuration.add(Date.now() - loginStart);

      const loginSuccess = check(loginRes, {
        'login status is 200': (r) => r.status === 200,
        'login has token': (r) => {
          try {
            const body = JSON.parse(r.body);
            return body.access_token !== undefined;
          } catch {
            return false;
          }
        },
      });

      if (loginSuccess) {
        successfulLogins.add(1);
        try {
          const body = JSON.parse(loginRes.body);
          authToken = body.access_token;
        } catch {
          errorRate.add(1);
        }
      } else {
        errorRate.add(1);
        // Use fallback auth for testing
        authToken = 'test-token';
      }
    });

    sleep(randomSleep(1, 2));

    // 2. View Dashboard (get user info)
    group('Dashboard', function () {
      if (authToken) {
        const meRes = http.get(`${baseUrl}${endpoints.me}`, {
          headers: authHeaders(authToken),
        });

        check(meRes, {
          'user info status is 200 or 401': (r) => r.status === 200 || r.status === 401,
        });
      }
    });

    sleep(randomSleep(1, 3));

    // 3. View VM List
    group('VM List', function () {
      const vmStart = Date.now();
      const vmRes = http.get(`${baseUrl}${endpoints.vms}`, {
        headers: authToken ? authHeaders(authToken) : defaultHeaders,
      });

      vmListDuration.add(Date.now() - vmStart);

      check(vmRes, {
        'VM list status is 200 or 401': (r) => r.status === 200 || r.status === 401,
      });
    });

    sleep(randomSleep(2, 4));

    // 4. View Assignments
    group('Assignments', function () {
      const assignStart = Date.now();
      const assignRes = http.get(`${baseUrl}${endpoints.assignments}`, {
        headers: authToken ? authHeaders(authToken) : defaultHeaders,
      });

      assignmentListDuration.add(Date.now() - assignStart);

      check(assignRes, {
        'assignments status is 200 or 401': (r) => r.status === 200 || r.status === 401,
      });
    });

    sleep(randomSleep(1, 2));

    // 5. Check Monitoring
    group('Monitoring', function () {
      const metricsRes = http.get(`${baseUrl}${endpoints.metrics}`, {
        headers: authToken ? authHeaders(authToken) : defaultHeaders,
      });

      check(metricsRes, {
        'metrics status is 200 or 401': (r) => r.status === 200 || r.status === 401,
      });
    });

    sleep(randomSleep(1, 2));

    // 6. Logout
    group('Logout', function () {
      if (authToken) {
        const logoutRes = http.post(
          `${baseUrl}${endpoints.logout}`,
          null,
          { headers: authHeaders(authToken) }
        );

        check(logoutRes, {
          'logout status is 200 or 204 or 401': (r) =>
            r.status === 200 || r.status === 204 || r.status === 401,
        });
      }
    });
  });

  // Think time before next iteration
  sleep(randomSleep(2, 5));
}

// Teardown function - runs once after the test
export function teardown(data) {
  const duration = (Date.now() - data.startTime) / 1000;
  console.log(`Load test completed in ${duration.toFixed(2)} seconds`);
}
