/**
 * API Endpoint Performance Tests
 *
 * Tests individual API endpoints for response times and reliability.
 * Each endpoint is tested independently to establish baseline metrics.
 */

import http from 'k6/http';
import { check, group } from 'k6';
import { Trend, Counter } from 'k6/metrics';
import { config, defaultHeaders, authHeaders, endpoints } from './config.js';

// Custom metrics per endpoint
const authLoginTrend = new Trend('auth_login_duration');
const authMeTrend = new Trend('auth_me_duration');
const vmListTrend = new Trend('vms_list_duration');
const vmStatusTrend = new Trend('vm_status_duration');
const assignmentListTrend = new Trend('assignments_list_duration');
const assignmentDetailTrend = new Trend('assignment_detail_duration');
const metricsTrend = new Trend('metrics_duration');
const healthTrend = new Trend('health_duration');
const apiCalls = new Counter('api_calls_total');

export const options = {
  scenarios: {
    // Scenario for each endpoint type
    auth_endpoints: {
      executor: 'constant-vus',
      vus: 5,
      duration: '30s',
      exec: 'testAuthEndpoints',
      tags: { endpoint_type: 'auth' },
    },
    vm_endpoints: {
      executor: 'constant-vus',
      vus: 5,
      duration: '30s',
      exec: 'testVMEndpoints',
      tags: { endpoint_type: 'vm' },
    },
    assignment_endpoints: {
      executor: 'constant-vus',
      vus: 5,
      duration: '30s',
      exec: 'testAssignmentEndpoints',
      tags: { endpoint_type: 'assignment' },
    },
    monitoring_endpoints: {
      executor: 'constant-vus',
      vus: 3,
      duration: '30s',
      exec: 'testMonitoringEndpoints',
      tags: { endpoint_type: 'monitoring' },
    },
  },
  thresholds: {
    // Overall thresholds
    http_req_duration: ['p(95)<1000'],
    http_req_failed: ['rate<0.05'],

    // Per-endpoint thresholds
    auth_login_duration: ['p(95)<1500'],
    auth_me_duration: ['p(95)<300'],
    vms_list_duration: ['p(95)<500'],
    vm_status_duration: ['p(95)<400'],
    assignments_list_duration: ['p(95)<500'],
    assignment_detail_duration: ['p(95)<400'],
    metrics_duration: ['p(95)<600'],
    health_duration: ['p(95)<100'],
  },
};

// Helper to get auth token
function getAuthToken() {
  const loginRes = http.post(
    `${config.baseUrl}${endpoints.login}`,
    JSON.stringify({
      username: 'testuser',
      password: 'testPassword123',
    }),
    { headers: defaultHeaders }
  );

  try {
    const body = JSON.parse(loginRes.body);
    return body.access_token || 'test-token';
  } catch {
    return 'test-token';
  }
}

// Test authentication endpoints
export function testAuthEndpoints() {
  const baseUrl = config.baseUrl;

  group('Auth - Login', function () {
    const start = Date.now();
    const res = http.post(
      `${baseUrl}${endpoints.login}`,
      JSON.stringify({
        username: `perf_user_${__VU}_${__ITER}`,
        password: 'testPassword123',
      }),
      { headers: defaultHeaders }
    );

    authLoginTrend.add(Date.now() - start);
    apiCalls.add(1);

    check(res, {
      'login responds': (r) => r.status !== 0,
      'login status valid': (r) => [200, 401, 422].includes(r.status),
    });
  });

  // Get token for authenticated endpoints
  const token = getAuthToken();

  group('Auth - Get Current User', function () {
    const start = Date.now();
    const res = http.get(`${baseUrl}${endpoints.me}`, {
      headers: authHeaders(token),
    });

    authMeTrend.add(Date.now() - start);
    apiCalls.add(1);

    check(res, {
      'me responds': (r) => r.status !== 0,
      'me status valid': (r) => [200, 401].includes(r.status),
    });
  });
}

// Test VM endpoints
export function testVMEndpoints() {
  const baseUrl = config.baseUrl;
  const token = getAuthToken();

  group('VM - List VMs', function () {
    const start = Date.now();
    const res = http.get(`${baseUrl}${endpoints.vms}`, {
      headers: authHeaders(token),
    });

    vmListTrend.add(Date.now() - start);
    apiCalls.add(1);

    check(res, {
      'vm list responds': (r) => r.status !== 0,
      'vm list status valid': (r) => [200, 401, 403].includes(r.status),
    });

    // If we got a list, test individual VM status
    if (res.status === 200) {
      try {
        const vms = JSON.parse(res.body);
        if (vms.length > 0) {
          const vmId = vms[0].id || vms[0].vmid || 1;
          testVMStatus(vmId, token);
        }
      } catch {
        // Use default VM ID
        testVMStatus(1, token);
      }
    }
  });
}

function testVMStatus(vmId, token) {
  group('VM - Get Status', function () {
    const start = Date.now();
    const res = http.get(`${config.baseUrl}${endpoints.vmStatus(vmId)}`, {
      headers: authHeaders(token),
    });

    vmStatusTrend.add(Date.now() - start);
    apiCalls.add(1);

    check(res, {
      'vm status responds': (r) => r.status !== 0,
      'vm status valid': (r) => [200, 401, 403, 404].includes(r.status),
    });
  });
}

// Test assignment endpoints
export function testAssignmentEndpoints() {
  const baseUrl = config.baseUrl;
  const token = getAuthToken();

  group('Assignments - List', function () {
    const start = Date.now();
    const res = http.get(`${baseUrl}${endpoints.assignments}`, {
      headers: authHeaders(token),
    });

    assignmentListTrend.add(Date.now() - start);
    apiCalls.add(1);

    check(res, {
      'assignment list responds': (r) => r.status !== 0,
      'assignment list status valid': (r) => [200, 401, 403].includes(r.status),
    });

    // If we got assignments, test individual assignment detail
    if (res.status === 200) {
      try {
        const assignments = JSON.parse(res.body);
        if (assignments.length > 0) {
          const assignmentId = assignments[0].id || 1;
          testAssignmentDetail(assignmentId, token);
        }
      } catch {
        testAssignmentDetail(1, token);
      }
    }
  });
}

function testAssignmentDetail(assignmentId, token) {
  group('Assignments - Detail', function () {
    const start = Date.now();
    const res = http.get(`${config.baseUrl}${endpoints.assignment(assignmentId)}`, {
      headers: authHeaders(token),
    });

    assignmentDetailTrend.add(Date.now() - start);
    apiCalls.add(1);

    check(res, {
      'assignment detail responds': (r) => r.status !== 0,
      'assignment detail status valid': (r) => [200, 401, 403, 404].includes(r.status),
    });
  });
}

// Test monitoring endpoints
export function testMonitoringEndpoints() {
  const baseUrl = config.baseUrl;
  const token = getAuthToken();

  group('Monitoring - Health', function () {
    const start = Date.now();
    const res = http.get(`${baseUrl}${endpoints.health}`);

    healthTrend.add(Date.now() - start);
    apiCalls.add(1);

    check(res, {
      'health responds': (r) => r.status !== 0,
      'health status is 200': (r) => r.status === 200,
    });
  });

  group('Monitoring - Metrics', function () {
    const start = Date.now();
    const res = http.get(`${baseUrl}${endpoints.metrics}`, {
      headers: authHeaders(token),
    });

    metricsTrend.add(Date.now() - start);
    apiCalls.add(1);

    check(res, {
      'metrics responds': (r) => r.status !== 0,
      'metrics status valid': (r) => [200, 401, 403].includes(r.status),
    });
  });
}
