# NCR WebSocket Protocols

Complete documentation for the NCR Platform WebSocket APIs.

---

## Overview

The NCR Platform uses WebSockets for real-time communication:

| Endpoint | Purpose | Protocol |
|----------|---------|----------|
| `/api/v1/ws` | VM status updates, notifications | JSON messages |
| `/api/v1/ws/vm/ssh/{env_id}` | SSH terminal access | JSON-wrapped terminal I/O |

---

## Real-Time Updates WebSocket

### Endpoint

```
wss://ncr.example.edu/api/v1/ws
```

### Authentication

Authentication via cookie or query parameter:

```javascript
// Option 1: Cookie-based (automatic if logged in)
const ws = new WebSocket('wss://ncr.example.edu/api/v1/ws');

// Option 2: Token in query param
const ws = new WebSocket('wss://ncr.example.edu/api/v1/ws?token=YOUR_JWT_TOKEN');
```

### Connection Flow

```
┌────────┐                    ┌────────┐                    ┌───────┐
│ Client │                    │ Server │                    │ Redis │
└───┬────┘                    └───┬────┘                    └───┬───┘
    │                             │                             │
    │ 1. Connect (ws://)          │                             │
    │────────────────────────────▶│                             │
    │                             │                             │
    │                             │ 2. Subscribe to user channel│
    │                             │────────────────────────────▶│
    │                             │                             │
    │ 3. Connection Accepted      │                             │
    │◀────────────────────────────│                             │
    │                             │                             │
    │                             │ 4. VM status published      │
    │                             │◀────────────────────────────│
    │                             │                             │
    │ 5. vm_status_update message │                             │
    │◀────────────────────────────│                             │
    │                             │                             │
```

### Message Types

#### Client → Server

**Ping (Keep-Alive)**
```json
{
  "type": "ping"
}
```

**Response:**
```json
{
  "type": "pong"
}
```

**Refresh Request**
```json
{
  "type": "refresh"
}
```

**Subscribe to Course (Instructors)**
```json
{
  "type": "subscribe",
  "resource": "course",
  "course_id": 123
}
```

**Response:**
```json
{
  "type": "subscribed",
  "resource": "course",
  "id": 123
}
```

#### Server → Client

**VM Status Update**
```json
{
  "type": "vm_status_update",
  "data": {
    "vm_id": 456,
    "status": "running",
    "cpu_usage": 45.2,
    "memory_usage": 62.8,
    "uptime": 3600,
    "updated_at": "2026-01-01T12:00:00Z"
  }
}
```

**Notification**
```json
{
  "type": "notification",
  "data": {
    "id": 789,
    "title": "Assignment Due Soon",
    "message": "Lab 3 is due in 2 hours",
    "priority": "high",
    "created_at": "2026-01-01T10:00:00Z"
  }
}
```

**Alert**
```json
{
  "type": "alert",
  "data": {
    "severity": "warning",
    "message": "High CPU usage detected on VM",
    "vm_id": 456
  }
}
```

### JavaScript Client Example

```javascript
class NCRWebSocket {
  constructor(baseUrl) {
    this.baseUrl = baseUrl;
    this.ws = null;
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 5;
    this.reconnectDelay = 1000;
    this.pingInterval = null;
  }

  connect() {
    this.ws = new WebSocket(`${this.baseUrl}/api/v1/ws`);

    this.ws.onopen = () => {
      console.log('WebSocket connected');
      this.reconnectAttempts = 0;
      this.startPingInterval();
    };

    this.ws.onmessage = (event) => {
      const message = JSON.parse(event.data);
      this.handleMessage(message);
    };

    this.ws.onclose = (event) => {
      console.log('WebSocket closed:', event.code, event.reason);
      this.stopPingInterval();

      if (event.code !== 1000) {
        this.reconnect();
      }
    };

    this.ws.onerror = (error) => {
      console.error('WebSocket error:', error);
    };
  }

  handleMessage(message) {
    switch (message.type) {
      case 'pong':
        // Ping acknowledged
        break;

      case 'vm_status_update':
        this.onVMStatusUpdate(message.data);
        break;

      case 'notification':
        this.onNotification(message.data);
        break;

      case 'alert':
        this.onAlert(message.data);
        break;

      case 'subscribed':
        console.log(`Subscribed to ${message.resource} ${message.id}`);
        break;

      default:
        console.log('Unknown message type:', message.type);
    }
  }

  // Override these methods to handle events
  onVMStatusUpdate(data) {
    console.log('VM status update:', data);
  }

  onNotification(data) {
    console.log('Notification:', data);
  }

  onAlert(data) {
    console.log('Alert:', data);
  }

  send(message) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    }
  }

  ping() {
    this.send({ type: 'ping' });
  }

  refresh() {
    this.send({ type: 'refresh' });
  }

  subscribeToCourse(courseId) {
    this.send({
      type: 'subscribe',
      resource: 'course',
      course_id: courseId
    });
  }

  startPingInterval() {
    this.pingInterval = setInterval(() => this.ping(), 30000);
  }

  stopPingInterval() {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
  }

  reconnect() {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.error('Max reconnect attempts reached');
      return;
    }

    this.reconnectAttempts++;
    const delay = this.reconnectDelay * Math.pow(2, this.reconnectAttempts - 1);

    console.log(`Reconnecting in ${delay}ms (attempt ${this.reconnectAttempts})`);
    setTimeout(() => this.connect(), delay);
  }

  disconnect() {
    this.stopPingInterval();
    if (this.ws) {
      this.ws.close(1000, 'Client disconnect');
    }
  }
}

// Usage
const ws = new NCRWebSocket('wss://ncr.example.edu');

ws.onVMStatusUpdate = (data) => {
  // Update UI with new VM status
  document.getElementById(`vm-${data.vm_id}-status`).textContent = data.status;
};

ws.onNotification = (data) => {
  // Show notification toast
  showToast(data.title, data.message);
};

ws.connect();
```

---

## SSH Terminal WebSocket

### Endpoint

```
wss://ncr.example.edu/api/v1/ws/vm/ssh/{env_id}
```

### Connection Flow

```
┌────────┐                    ┌────────┐                    ┌─────┐
│ Client │                    │ Server │                    │ VM  │
└───┬────┘                    └───┬────┘                    └──┬──┘
    │                             │                            │
    │ 1. Connect (ws://)          │                            │
    │────────────────────────────▶│                            │
    │                             │                            │
    │                             │ 2. SSH connect             │
    │                             │───────────────────────────▶│
    │                             │                            │
    │ 3. {"type": "connected"}    │                            │
    │◀────────────────────────────│                            │
    │                             │                            │
    │ 4. {"type":"data","data":"$ "} ◀──────────── Terminal prompt
    │◀────────────────────────────│                            │
    │                             │                            │
    │ 5. {"type":"data","data":"ls"}                           │
    │────────────────────────────▶│───────────────────────────▶│
    │                             │                            │
    │ 6. {"type":"data","data":"file1\nfile2\n"}               │
    │◀────────────────────────────│◀────────────────────────────
    │                             │                            │
```

### Message Types

#### Client → Server

**Terminal Input**
```json
{
  "type": "data",
  "data": "ls -la\n"
}
```

**Terminal Resize**
```json
{
  "type": "resize",
  "cols": 120,
  "rows": 30
}
```

#### Server → Client

**Connection Success**
```json
{
  "type": "connected",
  "message": "Connected to web-server-01"
}
```

**Terminal Output**
```json
{
  "type": "data",
  "data": "total 128\ndrwxr-xr-x  5 root root 4096 Jan  1 12:00 .\n..."
}
```

**Error**
```json
{
  "type": "error",
  "message": "Authentication failed. Check SSH credentials."
}
```

### JavaScript Client Example (with xterm.js)

```javascript
import { Terminal } from 'xterm';
import { FitAddon } from 'xterm-addon-fit';

class SSHTerminal {
  constructor(container, envId) {
    this.container = container;
    this.envId = envId;
    this.ws = null;
    this.terminal = null;
    this.fitAddon = null;
  }

  connect() {
    // Initialize xterm.js
    this.terminal = new Terminal({
      cursorBlink: true,
      fontFamily: 'Menlo, Monaco, "Courier New", monospace',
      fontSize: 14,
      theme: {
        background: '#1e1e1e',
        foreground: '#d4d4d4',
        cursor: '#d4d4d4'
      }
    });

    this.fitAddon = new FitAddon();
    this.terminal.loadAddon(this.fitAddon);
    this.terminal.open(this.container);
    this.fitAddon.fit();

    // Connect WebSocket
    this.ws = new WebSocket(
      `wss://ncr.example.edu/api/v1/ws/vm/ssh/${this.envId}`
    );

    this.ws.onopen = () => {
      this.terminal.writeln('Connecting to SSH...');

      // Send initial terminal size
      this.sendResize();
    };

    this.ws.onmessage = (event) => {
      const message = JSON.parse(event.data);

      switch (message.type) {
        case 'connected':
          this.terminal.writeln(`\r\n${message.message}\r\n`);
          break;

        case 'data':
          this.terminal.write(message.data);
          break;

        case 'error':
          this.terminal.writeln(`\r\n\x1b[31mError: ${message.message}\x1b[0m`);
          break;
      }
    };

    this.ws.onclose = (event) => {
      this.terminal.writeln('\r\n\x1b[33mConnection closed\x1b[0m');
    };

    this.ws.onerror = (error) => {
      this.terminal.writeln('\r\n\x1b[31mWebSocket error\x1b[0m');
    };

    // Handle terminal input
    this.terminal.onData((data) => {
      this.send({ type: 'data', data: data });
    });

    // Handle window resize
    window.addEventListener('resize', () => {
      this.fitAddon.fit();
      this.sendResize();
    });
  }

  send(message) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    }
  }

  sendResize() {
    this.send({
      type: 'resize',
      cols: this.terminal.cols,
      rows: this.terminal.rows
    });
  }

  disconnect() {
    if (this.ws) {
      this.ws.close(1000, 'User disconnect');
    }
    if (this.terminal) {
      this.terminal.dispose();
    }
  }
}

// Usage
const container = document.getElementById('terminal');
const terminal = new SSHTerminal(container, 123);
terminal.connect();

// Cleanup on page unload
window.addEventListener('beforeunload', () => {
  terminal.disconnect();
});
```

### React Component Example

```tsx
import React, { useEffect, useRef } from 'react';
import { Terminal } from 'xterm';
import { FitAddon } from 'xterm-addon-fit';
import 'xterm/css/xterm.css';

interface SSHTerminalProps {
  envId: number;
  onConnect?: () => void;
  onDisconnect?: () => void;
  onError?: (error: string) => void;
}

export const SSHTerminal: React.FC<SSHTerminalProps> = ({
  envId,
  onConnect,
  onDisconnect,
  onError
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const terminalRef = useRef<Terminal | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    // Initialize terminal
    const terminal = new Terminal({
      cursorBlink: true,
      fontSize: 14
    });

    const fitAddon = new FitAddon();
    terminal.loadAddon(fitAddon);
    terminal.open(containerRef.current);
    fitAddon.fit();
    terminalRef.current = terminal;

    // Connect WebSocket
    const ws = new WebSocket(
      `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/api/v1/ws/vm/ssh/${envId}`
    );
    wsRef.current = ws;

    ws.onopen = () => {
      terminal.writeln('Connecting...');
      ws.send(JSON.stringify({
        type: 'resize',
        cols: terminal.cols,
        rows: terminal.rows
      }));
    };

    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);

      if (msg.type === 'connected') {
        onConnect?.();
        terminal.writeln(`\r\n${msg.message}\r\n`);
      } else if (msg.type === 'data') {
        terminal.write(msg.data);
      } else if (msg.type === 'error') {
        onError?.(msg.message);
        terminal.writeln(`\r\n\x1b[31m${msg.message}\x1b[0m`);
      }
    };

    ws.onclose = () => {
      onDisconnect?.();
      terminal.writeln('\r\nDisconnected');
    };

    // Terminal input
    terminal.onData((data) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'data', data }));
      }
    });

    // Resize handler
    const handleResize = () => {
      fitAddon.fit();
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({
          type: 'resize',
          cols: terminal.cols,
          rows: terminal.rows
        }));
      }
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      ws.close();
      terminal.dispose();
    };
  }, [envId]);

  return (
    <div
      ref={containerRef}
      style={{
        width: '100%',
        height: '100%',
        backgroundColor: '#1e1e1e'
      }}
    />
  );
};
```

---

## Connection States

### WebSocket Ready States

| Value | State | Description |
|-------|-------|-------------|
| 0 | `CONNECTING` | Connection in progress |
| 1 | `OPEN` | Connection established |
| 2 | `CLOSING` | Connection closing |
| 3 | `CLOSED` | Connection closed |

### Close Codes

| Code | Meaning | Description |
|------|---------|-------------|
| 1000 | Normal Closure | Clean disconnect |
| 1001 | Going Away | Server shutting down |
| 1006 | Abnormal Closure | Connection lost |
| 1008 | Policy Violation | Authentication failed |
| 1011 | Internal Error | Server error |

---

## Error Handling

### Common Errors

**Authentication Failed (1008)**
- Invalid or expired token
- Session expired
- Solution: Redirect to login

**Connection Refused**
- Server not running
- Network issues
- Solution: Retry with backoff

**SSH Connection Failed**
- VM not running
- Invalid SSH credentials
- Network unreachable
- Solution: Check VM status, verify credentials

### Reconnection Strategy

```javascript
const INITIAL_DELAY = 1000;
const MAX_DELAY = 30000;
const MAX_ATTEMPTS = 10;

function reconnectWithBackoff(attempt = 0) {
  if (attempt >= MAX_ATTEMPTS) {
    console.error('Max reconnection attempts reached');
    return;
  }

  const delay = Math.min(
    INITIAL_DELAY * Math.pow(2, attempt),
    MAX_DELAY
  );

  console.log(`Reconnecting in ${delay}ms (attempt ${attempt + 1})`);

  setTimeout(() => {
    try {
      connect();
    } catch (error) {
      reconnectWithBackoff(attempt + 1);
    }
  }, delay);
}
```

---

## Best Practices

### Keep-Alive

Send periodic pings to prevent connection timeout:

```javascript
setInterval(() => {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type: 'ping' }));
  }
}, 30000);
```

### Connection Cleanup

Always clean up on component unmount or page unload:

```javascript
window.addEventListener('beforeunload', () => {
  if (ws) {
    ws.close(1000, 'Page unload');
  }
});
```

### Handle Visibility Changes

Pause/resume updates when tab is hidden:

```javascript
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    // Reduce activity when hidden
    clearInterval(pingInterval);
  } else {
    // Resume when visible
    startPingInterval();
    ws.send(JSON.stringify({ type: 'refresh' }));
  }
});
```

---

## Security Considerations

1. **Always use WSS (WebSocket Secure)** in production
2. **Validate authentication** on every connection
3. **Set connection timeouts** to prevent resource exhaustion
4. **Limit message size** to prevent DoS attacks
5. **Log connection events** for audit trails

---

*Documentation Version: 1.0*
