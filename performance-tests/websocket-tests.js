/**
 * WebSocket Performance Tests
 *
 * Tests WebSocket connections for:
 * - Connection establishment time
 * - Message latency
 * - Connection stability under load
 * - Concurrent connection handling
 */

import ws from 'k6/ws';
import { check, sleep } from 'k6';
import { Trend, Counter, Rate } from 'k6/metrics';
import { config } from './config.js';

// Custom metrics
const wsConnectTime = new Trend('ws_connect_duration');
const wsMessageLatency = new Trend('ws_message_latency');
const wsMessagesReceived = new Counter('ws_messages_received');
const wsMessagesSent = new Counter('ws_messages_sent');
const wsErrors = new Counter('ws_errors');
const wsConnectionRate = new Rate('ws_connection_success');

export const options = {
  scenarios: {
    // Test connection establishment
    connection_test: {
      executor: 'ramping-vus',
      startVUs: 1,
      stages: [
        { duration: '10s', target: 10 },
        { duration: '20s', target: 20 },
        { duration: '10s', target: 0 },
      ],
      exec: 'testConnection',
      gracefulRampDown: '5s',
    },
    // Test message throughput
    message_throughput: {
      executor: 'constant-vus',
      vus: 10,
      duration: '30s',
      exec: 'testMessageThroughput',
      startTime: '45s',
    },
    // Test concurrent connections
    concurrent_connections: {
      executor: 'per-vu-iterations',
      vus: 50,
      iterations: 1,
      exec: 'testConcurrentConnections',
      startTime: '80s',
      maxDuration: '30s',
    },
  },
  thresholds: {
    ws_connect_duration: ['p(95)<500', 'p(99)<1000'],
    ws_message_latency: ['p(95)<100', 'p(99)<200'],
    ws_connection_success: ['rate>0.95'],
    ws_errors: ['count<10'],
  },
};

// Test basic WebSocket connection
export function testConnection() {
  const wsUrl = `${config.wsUrl}/ws/notifications`;

  const startTime = Date.now();

  const res = ws.connect(wsUrl, {}, function (socket) {
    const connectTime = Date.now() - startTime;
    wsConnectTime.add(connectTime);

    socket.on('open', function () {
      wsConnectionRate.add(1);
      console.log(`VU ${__VU}: Connected in ${connectTime}ms`);

      // Send a test message
      socket.send(JSON.stringify({
        type: 'ping',
        timestamp: Date.now(),
      }));
      wsMessagesSent.add(1);
    });

    socket.on('message', function (message) {
      wsMessagesReceived.add(1);
      console.log(`VU ${__VU}: Received message`);
    });

    socket.on('error', function (e) {
      wsErrors.add(1);
      wsConnectionRate.add(0);
      console.log(`VU ${__VU}: Error - ${e.message || 'Unknown error'}`);
    });

    socket.on('close', function () {
      console.log(`VU ${__VU}: Connection closed`);
    });

    // Keep connection open briefly
    sleep(2);

    socket.close();
  });

  check(res, {
    'WebSocket connection established': (r) => r && r.status === 101,
  });

  if (!res || res.status !== 101) {
    wsConnectionRate.add(0);
  }

  sleep(1);
}

// Test message throughput
export function testMessageThroughput() {
  const wsUrl = `${config.wsUrl}/ws/notifications`;
  const messageCount = 10;

  const res = ws.connect(wsUrl, {}, function (socket) {
    const latencies = [];

    socket.on('open', function () {
      wsConnectionRate.add(1);

      // Send multiple messages and measure round-trip time
      for (let i = 0; i < messageCount; i++) {
        const sendTime = Date.now();

        socket.send(JSON.stringify({
          type: 'echo',
          id: i,
          timestamp: sendTime,
        }));
        wsMessagesSent.add(1);

        // Store send time for latency calculation
        latencies.push({ id: i, sendTime });
      }
    });

    socket.on('message', function (data) {
      wsMessagesReceived.add(1);
      const receiveTime = Date.now();

      try {
        const msg = JSON.parse(data);
        if (msg.type === 'echo' && msg.timestamp) {
          const latency = receiveTime - msg.timestamp;
          wsMessageLatency.add(latency);
        }
      } catch {
        // Calculate latency from last sent message
        if (latencies.length > 0) {
          const lastSend = latencies[latencies.length - 1].sendTime;
          wsMessageLatency.add(receiveTime - lastSend);
        }
      }
    });

    socket.on('error', function (e) {
      wsErrors.add(1);
      console.log(`Throughput test error: ${e.message || 'Unknown'}`);
    });

    // Wait for responses
    sleep(5);

    socket.close();
  });

  check(res, {
    'Message throughput test connected': (r) => r && r.status === 101,
  });
}

// Test many concurrent connections
export function testConcurrentConnections() {
  const wsUrl = `${config.wsUrl}/ws/notifications`;

  const startTime = Date.now();

  const res = ws.connect(wsUrl, {}, function (socket) {
    const connectTime = Date.now() - startTime;
    wsConnectTime.add(connectTime);

    socket.on('open', function () {
      wsConnectionRate.add(1);
      console.log(`Concurrent VU ${__VU}: Connected`);

      // Subscribe to updates
      socket.send(JSON.stringify({
        type: 'subscribe',
        channel: 'updates',
      }));
      wsMessagesSent.add(1);
    });

    socket.on('message', function (data) {
      wsMessagesReceived.add(1);
    });

    socket.on('error', function (e) {
      wsErrors.add(1);
      wsConnectionRate.add(0);
    });

    // Hold connection open
    sleep(15);

    socket.close();
  });

  check(res, {
    'Concurrent connection established': (r) => r && r.status === 101,
  });
}

// Default function for simple test runs
export default function () {
  testConnection();
}
