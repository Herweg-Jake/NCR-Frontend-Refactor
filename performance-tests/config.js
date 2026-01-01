/**
 * k6 Performance Test Configuration
 *
 * Shared configuration and utilities for all performance tests.
 */

// Environment configuration
export const config = {
  baseUrl: __ENV.BASE_URL || 'http://localhost:8000',
  wsUrl: __ENV.WS_URL || 'ws://localhost:8000',

  // Default test parameters
  vus: parseInt(__ENV.VUS) || 10,
  duration: __ENV.DURATION || '30s',
  rampUp: __ENV.RAMP_UP || '10s',

  // Thresholds
  thresholds: {
    http_req_duration: ['p(95)<500', 'p(99)<1000'],  // Response time thresholds
    http_req_failed: ['rate<0.01'],                   // Error rate < 1%
    http_reqs: ['rate>100'],                          // At least 100 rps
  },

  // Test credentials
  testUsers: {
    student: { username: 'testStudent', password: 'testPassword123' },
    instructor: { username: 'testInstructor', password: 'testPassword123' },
    admin: { username: 'testAdmin', password: 'testPassword123' },
  },
};

// Common HTTP headers
export const defaultHeaders = {
  'Content-Type': 'application/json',
  'Accept': 'application/json',
};

// Helper to create authenticated headers
export function authHeaders(token) {
  return {
    ...defaultHeaders,
    'Authorization': `Bearer ${token}`,
  };
}

// API endpoints
export const endpoints = {
  // Auth
  login: '/api/v1/auth/login',
  logout: '/api/v1/auth/logout',
  refresh: '/api/v1/auth/refresh',
  me: '/api/v1/auth/me',

  // VMs
  vms: '/api/v1/vms',
  vmStatus: (id) => `/api/v1/vms/${id}/status`,
  vmStart: (id) => `/api/v1/vms/${id}/start`,
  vmStop: (id) => `/api/v1/vms/${id}/stop`,
  vmConsole: (id) => `/api/v1/vms/${id}/console`,

  // Assignments
  assignments: '/api/v1/assignments',
  assignment: (id) => `/api/v1/assignments/${id}`,
  submissions: (id) => `/api/v1/assignments/${id}/submissions`,
  submit: (id) => `/api/v1/assignments/${id}/submit`,

  // Monitoring
  metrics: '/api/v1/monitoring/metrics',
  health: '/api/v1/health',

  // Admin
  users: '/api/v1/admin/users',
  courses: '/api/v1/admin/courses',
};

// Load test stages
export const loadTestStages = [
  { duration: '10s', target: 5 },   // Ramp up to 5 users
  { duration: '20s', target: 10 },  // Ramp up to 10 users
  { duration: '30s', target: 10 },  // Stay at 10 users
  { duration: '10s', target: 0 },   // Ramp down
];

// Stress test stages
export const stressTestStages = [
  { duration: '10s', target: 10 },   // Ramp up
  { duration: '30s', target: 10 },   // Normal load
  { duration: '10s', target: 30 },   // Increase load
  { duration: '30s', target: 30 },   // Stress level
  { duration: '10s', target: 50 },   // Peak load
  { duration: '30s', target: 50 },   // Peak sustained
  { duration: '20s', target: 0 },    // Recovery
];

// Soak test stages (extended duration)
export const soakTestStages = [
  { duration: '1m', target: 10 },    // Ramp up
  { duration: '10m', target: 10 },   // Sustained load
  { duration: '1m', target: 0 },     // Ramp down
];

// Helper to check response
export function checkResponse(response, expectedStatus = 200) {
  return response.status === expectedStatus;
}

// Helper to random sleep (simulates user think time)
export function randomSleep(min = 1, max = 3) {
  const sleep = Math.random() * (max - min) + min;
  return sleep;
}
