# NCR API Code Examples

Practical code examples for common API operations.

---

## Table of Contents

- [Setup](#setup)
- [Authentication](#authentication)
- [Virtual Machines](#virtual-machines)
- [Assignments](#assignments)
- [Monitoring](#monitoring)
- [Admin Operations](#admin-operations)
- [Error Handling](#error-handling)

---

## Setup

### Python

```python
import requests

class NCRClient:
    def __init__(self, base_url="https://ncr.example.edu"):
        self.base_url = base_url
        self.session = requests.Session()

    def login(self, username, password):
        response = self.session.post(
            f"{self.base_url}/api/v1/auth/login",
            json={"username": username, "password": password}
        )
        response.raise_for_status()
        return response.json()

    def get(self, path, **kwargs):
        return self.session.get(f"{self.base_url}{path}", **kwargs)

    def post(self, path, **kwargs):
        return self.session.post(f"{self.base_url}{path}", **kwargs)

    def put(self, path, **kwargs):
        return self.session.put(f"{self.base_url}{path}", **kwargs)

    def delete(self, path, **kwargs):
        return self.session.delete(f"{self.base_url}{path}", **kwargs)

# Usage
client = NCRClient()
client.login("student@example.edu", "password123")
```

### JavaScript

```javascript
class NCRClient {
  constructor(baseUrl = '') {
    this.baseUrl = baseUrl;
  }

  async request(method, path, options = {}) {
    const response = await fetch(`${this.baseUrl}${path}`, {
      method,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...options.headers
      },
      body: options.body ? JSON.stringify(options.body) : undefined
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.detail || 'Request failed');
    }

    return response.json();
  }

  get(path) { return this.request('GET', path); }
  post(path, body) { return this.request('POST', path, { body }); }
  put(path, body) { return this.request('PUT', path, { body }); }
  delete(path) { return this.request('DELETE', path); }
}

// Usage
const client = new NCRClient();
await client.post('/api/v1/auth/login', {
  username: 'student@example.edu',
  password: 'password123'
});
```

### cURL

```bash
#!/bin/bash
BASE_URL="https://ncr.example.edu"
COOKIES="cookies.txt"

# Login and store cookies
ncr_login() {
    curl -s -X POST "$BASE_URL/api/v1/auth/login" \
        -H "Content-Type: application/json" \
        -d "{\"username\": \"$1\", \"password\": \"$2\"}" \
        -c $COOKIES -b $COOKIES
}

# Generic GET request
ncr_get() {
    curl -s "$BASE_URL$1" -b $COOKIES
}

# Generic POST request
ncr_post() {
    curl -s -X POST "$BASE_URL$1" \
        -H "Content-Type: application/json" \
        -d "$2" -b $COOKIES
}
```

---

## Authentication

### Login

**Python:**
```python
# Login
result = client.login("student@example.edu", "password123")
print(f"Logged in as: {result['user']['username']}")
print(f"Role: {result['user']['role']}")
```

**JavaScript:**
```javascript
const loginResult = await client.post('/api/v1/auth/login', {
  username: 'student@example.edu',
  password: 'password123'
});
console.log(`Logged in as: ${loginResult.user.username}`);
```

**cURL:**
```bash
curl -X POST "$BASE_URL/api/v1/auth/login" \
    -H "Content-Type: application/json" \
    -d '{"username": "student@example.edu", "password": "password123"}' \
    -c cookies.txt
```

### Get Current User

**Python:**
```python
me = client.get("/api/v1/auth/me").json()
print(f"User ID: {me['id']}")
print(f"Enrolled in: {[e['course_name'] for e in me.get('enrollments', [])]}")
```

**JavaScript:**
```javascript
const me = await client.get('/api/v1/auth/me');
console.log(`User ID: ${me.id}`);
console.log(`Enrolled in: ${me.enrollments?.map(e => e.course_name)}`);
```

### Logout

**Python:**
```python
client.post("/api/v1/auth/logout")
print("Logged out")
```

**JavaScript:**
```javascript
await client.post('/api/v1/auth/logout');
console.log('Logged out');
```

---

## Virtual Machines

### List My VMs

**Python:**
```python
vms = client.get("/api/v1/vms").json()

for vm in vms:
    print(f"{vm['name']}: {vm['status']}")
    print(f"  CPU: {vm.get('cpu_usage', 'N/A')}%")
    print(f"  Memory: {vm.get('memory_usage', 'N/A')}%")
```

**JavaScript:**
```javascript
const vms = await client.get('/api/v1/vms');

vms.forEach(vm => {
  console.log(`${vm.name}: ${vm.status}`);
  console.log(`  CPU: ${vm.cpu_usage ?? 'N/A'}%`);
  console.log(`  Memory: ${vm.memory_usage ?? 'N/A'}%`);
});
```

### Get VM Details

**Python:**
```python
vm_id = 123
vm = client.get(f"/api/v1/vms/{vm_id}").json()

print(f"Name: {vm['name']}")
print(f"Status: {vm['status']}")
print(f"IP Address: {vm.get('ip_address', 'Not assigned')}")
print(f"Created: {vm['created_at']}")
```

### Start/Stop/Restart VM

**Python:**
```python
vm_id = 123

# Start VM
result = client.post(f"/api/v1/vms/{vm_id}/start").json()
print(f"Start result: {result['message']}")

# Stop VM
result = client.post(f"/api/v1/vms/{vm_id}/stop").json()
print(f"Stop result: {result['message']}")

# Restart VM
result = client.post(f"/api/v1/vms/{vm_id}/restart").json()
print(f"Restart result: {result['message']}")
```

**JavaScript:**
```javascript
const vmId = 123;

// Start VM
await client.post(`/api/v1/vms/${vmId}/start`);

// Stop VM
await client.post(`/api/v1/vms/${vmId}/stop`);

// Restart VM
await client.post(`/api/v1/vms/${vmId}/restart`);
```

### Get Console Connection

**Python:**
```python
vm_id = 123
console = client.get(f"/api/v1/vms/{vm_id}/console").json()

print(f"Console type: {console['type']}")
print(f"VNC URL: {console.get('vnc_url')}")
print(f"WebSocket URL: {console.get('ws_url')}")
```

### Bulk VM Operations (Admin)

**Python:**
```python
# Start multiple VMs
vm_ids = [123, 124, 125]
results = client.post("/api/v1/admin/vms/bulk/start", json={
    "vm_ids": vm_ids
}).json()

for result in results['results']:
    print(f"VM {result['vm_id']}: {result['status']}")
```

---

## Assignments

### List Assignments

**Python:**
```python
# List all assignments for my courses
assignments = client.get("/api/v1/assignments").json()

for assignment in assignments:
    print(f"{assignment['title']}")
    print(f"  Due: {assignment['due_date']}")
    print(f"  Points: {assignment['total_points']}")
    print(f"  Status: {assignment.get('submission_status', 'Not submitted')}")
```

**JavaScript:**
```javascript
const assignments = await client.get('/api/v1/assignments');

assignments.forEach(a => {
  console.log(`${a.title}`);
  console.log(`  Due: ${a.due_date}`);
  console.log(`  Points: ${a.total_points}`);
});
```

### Get Assignment Details

**Python:**
```python
assignment_id = 1
assignment = client.get(f"/api/v1/assignments/{assignment_id}").json()

print(f"Title: {assignment['title']}")
print(f"Description: {assignment['description']}")
print(f"Due Date: {assignment['due_date']}")
print(f"\nTasks:")
for task in assignment.get('tasks', []):
    print(f"  - {task['title']} ({task['points']} points)")
```

### Submit Assignment (Student)

**Python:**
```python
assignment_id = 1

# Text submission
submission = client.post(f"/api/v1/assignments/{assignment_id}/submit", json={
    "content": "My submission content here...",
    "submission_type": "text"
}).json()

print(f"Submission ID: {submission['id']}")
print(f"Submitted at: {submission['submitted_at']}")
```

**JavaScript:**
```javascript
const submissionResult = await client.post(`/api/v1/assignments/${assignmentId}/submit`, {
  content: 'My submission content here...',
  submission_type: 'text'
});
console.log(`Submitted: ${submissionResult.id}`);
```

### Create Assignment (Instructor)

**Python:**
```python
new_assignment = client.post("/api/v1/assignments", json={
    "title": "Lab 5: Network Security",
    "description": "Configure a firewall and IDS for a web server",
    "course_id": 1,
    "due_date": "2026-02-15T23:59:00Z",
    "total_points": 100,
    "tasks": [
        {"title": "Configure firewall rules", "points": 40},
        {"title": "Install and configure Snort", "points": 35},
        {"title": "Document security policies", "points": 25}
    ]
}).json()

print(f"Created assignment: {new_assignment['id']}")
```

### Grade Submission (Instructor)

**Python:**
```python
submission_id = 42

grade_result = client.post(f"/api/v1/submissions/{submission_id}/grade", json={
    "score": 85,
    "feedback": "Good work on the firewall configuration. Consider adding more detailed logging rules."
}).json()

print(f"Graded: {grade_result['score']}/{grade_result['max_score']}")
```

### Export Grades (Instructor)

**Python:**
```python
assignment_id = 1

# Get all submissions with grades
submissions = client.get(f"/api/v1/assignments/{assignment_id}/submissions").json()

# Export to CSV
import csv
with open('grades.csv', 'w', newline='') as f:
    writer = csv.writer(f)
    writer.writerow(['Student', 'Email', 'Score', 'Max Score', 'Submitted At'])

    for sub in submissions:
        writer.writerow([
            sub['student_name'],
            sub['student_email'],
            sub.get('score', ''),
            sub['max_score'],
            sub['submitted_at']
        ])

print(f"Exported {len(submissions)} grades")
```

---

## Monitoring

### Get System Metrics

**Python:**
```python
metrics = client.get("/api/v1/monitoring/metrics").json()

print(f"CPU Usage: {metrics['cpu']['usage']}%")
print(f"Memory Usage: {metrics['memory']['usage']}%")
print(f"Disk Usage: {metrics['disk']['usage']}%")
print(f"Active VMs: {metrics['vms']['running']}/{metrics['vms']['total']}")
```

### Get Alerts

**Python:**
```python
alerts = client.get("/api/v1/monitoring/alerts").json()

for alert in alerts:
    severity = alert['severity'].upper()
    print(f"[{severity}] {alert['message']}")
    print(f"  Triggered: {alert['triggered_at']}")
    print(f"  Status: {alert['status']}")
```

### Get Historical Metrics

**Python:**
```python
from datetime import datetime, timedelta

# Get metrics for last 24 hours
end_time = datetime.now()
start_time = end_time - timedelta(hours=24)

params = {
    "start": start_time.isoformat(),
    "end": end_time.isoformat(),
    "interval": "1h"
}

history = client.get("/api/v1/monitoring/metrics/history", params=params).json()

for point in history['data']:
    print(f"{point['timestamp']}: CPU {point['cpu']}%, Memory {point['memory']}%")
```

### Health Check

**Python:**
```python
health = client.get("/api/v1/health").json()

print(f"Status: {health['status']}")
print(f"Database: {health['database']}")
print(f"Redis: {health['redis']}")
print(f"Proxmox: {health['proxmox']}")
```

---

## Admin Operations

### User Management

**Python:**
```python
# List all users
users = client.get("/api/v1/admin/users").json()
print(f"Total users: {len(users)}")

# Create new user
new_user = client.post("/api/v1/admin/users", json={
    "username": "newstudent@example.edu",
    "email": "newstudent@example.edu",
    "first_name": "New",
    "last_name": "Student",
    "role": "student"
}).json()
print(f"Created user: {new_user['id']}")

# Update user
client.put(f"/api/v1/admin/users/{new_user['id']}", json={
    "role": "instructor"
})

# Disable user
client.post(f"/api/v1/admin/users/{new_user['id']}/disable")

# Enable user
client.post(f"/api/v1/admin/users/{new_user['id']}/enable")
```

### Course Management

**Python:**
```python
# Create course
course = client.post("/api/v1/admin/courses", json={
    "name": "Advanced Penetration Testing",
    "code": "CS495",
    "description": "Advanced ethical hacking techniques",
    "start_date": "2026-01-15",
    "end_date": "2026-05-15"
}).json()

# Enroll students
client.post(f"/api/v1/admin/courses/{course['id']}/enroll", json={
    "user_ids": [1, 2, 3, 4, 5]
})

# List enrollments
enrollments = client.get(f"/api/v1/admin/courses/{course['id']}/enrollments").json()
print(f"Enrolled students: {len(enrollments)}")
```

### Bulk User Import

**Python:**
```python
import csv

# Read users from CSV
users_to_import = []
with open('students.csv', 'r') as f:
    reader = csv.DictReader(f)
    for row in reader:
        users_to_import.append({
            "username": row['email'],
            "email": row['email'],
            "first_name": row['first_name'],
            "last_name": row['last_name'],
            "role": "student"
        })

# Bulk import
result = client.post("/api/v1/admin/users/bulk", json={
    "users": users_to_import
}).json()

print(f"Created: {result['created']}")
print(f"Skipped: {result['skipped']}")
print(f"Errors: {result['errors']}")
```

---

## Error Handling

### Python Error Handling

```python
from requests.exceptions import RequestException

class NCRAPIError(Exception):
    def __init__(self, status_code, detail):
        self.status_code = status_code
        self.detail = detail
        super().__init__(f"API Error {status_code}: {detail}")

def api_request(client, method, path, **kwargs):
    try:
        response = getattr(client.session, method)(
            f"{client.base_url}{path}",
            **kwargs
        )

        if response.status_code == 401:
            raise NCRAPIError(401, "Session expired. Please login again.")

        if response.status_code == 403:
            raise NCRAPIError(403, "Permission denied")

        if response.status_code == 404:
            raise NCRAPIError(404, "Resource not found")

        if response.status_code == 429:
            retry_after = response.headers.get('Retry-After', 60)
            raise NCRAPIError(429, f"Rate limited. Retry after {retry_after}s")

        response.raise_for_status()
        return response.json()

    except RequestException as e:
        raise NCRAPIError(0, f"Network error: {e}")

# Usage
try:
    vms = api_request(client, 'get', '/api/v1/vms')
except NCRAPIError as e:
    if e.status_code == 401:
        # Re-authenticate
        client.login(username, password)
        vms = api_request(client, 'get', '/api/v1/vms')
    elif e.status_code == 429:
        # Wait and retry
        time.sleep(60)
        vms = api_request(client, 'get', '/api/v1/vms')
    else:
        print(f"Error: {e}")
```

### JavaScript Error Handling

```javascript
class NCRAPIError extends Error {
  constructor(statusCode, detail) {
    super(`API Error ${statusCode}: ${detail}`);
    this.statusCode = statusCode;
    this.detail = detail;
  }
}

async function apiRequest(client, method, path, options = {}) {
  try {
    const response = await fetch(`${client.baseUrl}${path}`, {
      method,
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...options.headers },
      body: options.body ? JSON.stringify(options.body) : undefined
    });

    if (response.status === 401) {
      throw new NCRAPIError(401, 'Session expired');
    }

    if (response.status === 403) {
      throw new NCRAPIError(403, 'Permission denied');
    }

    if (response.status === 429) {
      const retryAfter = response.headers.get('Retry-After') || 60;
      throw new NCRAPIError(429, `Rate limited. Retry after ${retryAfter}s`);
    }

    if (!response.ok) {
      const error = await response.json();
      throw new NCRAPIError(response.status, error.detail);
    }

    return response.json();
  } catch (error) {
    if (error instanceof NCRAPIError) throw error;
    throw new NCRAPIError(0, `Network error: ${error.message}`);
  }
}

// Usage with retry
async function fetchWithRetry(client, path, maxRetries = 3) {
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await apiRequest(client, 'GET', path);
    } catch (error) {
      if (error.statusCode === 429) {
        await new Promise(r => setTimeout(r, 60000));
        continue;
      }
      if (error.statusCode === 401) {
        window.location.href = '/login';
        return;
      }
      throw error;
    }
  }
  throw new Error('Max retries exceeded');
}
```

---

## Complete Script Examples

### Python: Assignment Grading Script

```python
#!/usr/bin/env python3
"""Batch grade assignments from a CSV file."""

import csv
import sys
from ncr_client import NCRClient  # Using client from setup

def main():
    if len(sys.argv) < 3:
        print("Usage: grade_assignments.py <assignment_id> <grades.csv>")
        sys.exit(1)

    assignment_id = int(sys.argv[1])
    grades_file = sys.argv[2]

    client = NCRClient()
    client.login("instructor@example.edu", "password")

    # Read grades from CSV
    grades = []
    with open(grades_file, 'r') as f:
        reader = csv.DictReader(f)
        for row in reader:
            grades.append({
                'student_email': row['email'],
                'score': float(row['score']),
                'feedback': row.get('feedback', '')
            })

    # Get submissions
    submissions = client.get(f"/api/v1/assignments/{assignment_id}/submissions").json()
    sub_by_email = {s['student_email']: s for s in submissions}

    # Apply grades
    graded = 0
    errors = 0
    for grade in grades:
        email = grade['student_email']
        if email not in sub_by_email:
            print(f"Warning: No submission found for {email}")
            continue

        sub_id = sub_by_email[email]['id']
        try:
            client.post(f"/api/v1/submissions/{sub_id}/grade", json={
                'score': grade['score'],
                'feedback': grade['feedback']
            })
            print(f"Graded {email}: {grade['score']}")
            graded += 1
        except Exception as e:
            print(f"Error grading {email}: {e}")
            errors += 1

    print(f"\nCompleted: {graded} graded, {errors} errors")

if __name__ == "__main__":
    main()
```

### JavaScript: VM Status Monitor

```javascript
// vm-monitor.js - Real-time VM status monitoring

import WebSocket from 'ws';

const WS_URL = 'wss://ncr.example.edu/api/v1/ws';
const TOKEN = process.env.NCR_TOKEN;

const ws = new WebSocket(`${WS_URL}?token=${TOKEN}`);

ws.on('open', () => {
  console.log('Connected to NCR WebSocket');
  setInterval(() => {
    ws.send(JSON.stringify({ type: 'ping' }));
  }, 30000);
});

ws.on('message', (data) => {
  const message = JSON.parse(data);

  if (message.type === 'vm_status_update') {
    const vm = message.data;
    console.log(`[${new Date().toISOString()}] VM ${vm.vm_id}: ${vm.status}`);
    console.log(`  CPU: ${vm.cpu_usage}% | Memory: ${vm.memory_usage}%`);

    if (vm.status === 'stopped') {
      console.log('  ⚠️  VM stopped unexpectedly');
    }
  }

  if (message.type === 'alert') {
    console.log(`⚠️  ALERT: ${message.data.message}`);
  }
});

ws.on('close', () => {
  console.log('Disconnected');
  process.exit(0);
});

ws.on('error', (error) => {
  console.error('WebSocket error:', error);
  process.exit(1);
});
```

---

*Documentation Version: 1.0*
