# API Documentation

## Overview

Our API is built with FastAPI, it provides a modern, fast, and secure way for the frontend to interact with the database, control VMs, and manage real-time updates. The API follows RESTful principles while also supporting WebSocket connections for live updates.

## Authentication Architecture

### The Authentication Flow

When a user logs in, several things happen behind the scenes:

1. The frontend sends credentials to our API
2. We forward these to Keycloak (our identity provider)
3. Keycloak validates the credentials and returns a token
4. We create a session and set secure cookies
5. The frontend can now make authenticated requests

This flow provides several benefits:
- We don't manage passwords directly
- Keycloak handles password policies, account lockouts, and MFA
- Sessions are stateless - we can scale horizontally
- Cookies are more secure than storing tokens in JavaScript

### Cookie Strategy

We use multiple cookies for different purposes:

- **access_token**: The main authentication cookie, marked as HttpOnly so JavaScript can't read it
- **ws_token**: A separate token for WebSocket authentication (WebSockets can't easily send HttpOnly cookies)
- **csrf_token**: Part of our CSRF protection system

All cookies are set with security flags:
- HttpOnly (where appropriate) to prevent XSS attacks
- Secure flag for HTTPS-only transmission
- SameSite to prevent CSRF attacks
- Expiration times to limit exposure

## CSRF Protection

### Our Protection Strategy

We implement the double submit cookie pattern:

1. When users log in, we generate a random token
2. We store this token in two places: a cookie and must be sent as a header
3. For state-changing requests (POST, PUT, DELETE), both must match
4. Attackers can't read the cookie value to put it in the header


## API Design Principles

### RESTful Resources

The API is organized around resources:
- `/auth/*` - Authentication operations
- `/vm/*` - Virtual machine operations
- `/instructor/*` - Instructor-specific features
- `/admin/*` - Administrative functions

Each resource supports standard HTTP methods:
- GET for retrieving data
- POST for creating new resources
- PUT/PATCH for updates
- DELETE for removal


### Role-Based Endpoints

Rather than having one endpoint with complex permission logic, we separate endpoints by role:
- Students use `/vm/*` endpoints
- Instructors have additional `/instructor/*` endpoints
- Admins access `/admin/*` endpoints


## Real-Time Features

### WebSocket Integration

Traditional REST APIs require polling to get updates. Our WebSocket integration provides instant updates when VM statuses change. Here's how it works:

1. After authentication, the frontend opens a WebSocket connection
2. The backend subscribes to Redis channels for that user
3. When a VM status changes, we publish to Redis
4. The WebSocket handler receives the update and forwards it to the browser
5. The UI updates immediately without refreshing

### Message Protocol

WebSocket messages use a simple JSON protocol:
- Each message has a `type` field indicating what kind of update it is
- The `data` field contains the actual update information
- Clients can send ping messages to keep the connection alive
- The server responds with "pong" to confirm connectivity

## Caching Strategy

### Why Caching Matters

Checking VM status requires calling the Proxmox API, which can be slow. If every student refreshes their page simultaneously, it could overwhelm Proxmox. Caching solves this problem.

### Cache Layers

We implement multiple cache layers:

1. **VM Status Cache**: When we check a VM's status, we cache it for 60 seconds
2. **User Session Cache**: User permissions are cached for 5 minutes
3. **Course Data Cache**: Course information changes rarely, so we cache it longer

### Cache Invalidation

The hardest part of caching is knowing when to clear it. We use several strategies:
- Time-based expiration for data that changes predictably
- Event-based invalidation when users perform actions
- Background refresh for critical data

## Performance Optimizations

### Batch Operations

Instead of checking each VM individually, we group them by Proxmox node and check all VMs on a node in one API call. This reduces a potential 100 API calls to maybe 5-10.

### Asynchronous Processing

FastAPI's async support allows us to handle multiple requests concurrently. While waiting for a database query, we can process other requests.

### Connection Pooling

We maintain pools of connections to both the database and Redis. Creating new connections is expensive, so reusing them provides significant performance benefits.


## Security Measures

### Input Validation

Every piece of data from users is validated:
- Type checking (is this really a number?)
- Range validation (is the VM ID reasonable?)
- Pattern matching (does the username contain only allowed characters?)
- Business logic validation (does this user own this VM?)

Pydantic models handle this automatically, providing helpful error messages when validation fails.

### Rate Limiting

While not yet implemented, we've designed the API to support rate limiting:
- Authentication attempts: 5 per minute
- VM operations: 10 per minute
- General API calls: 100 per minute


### Audit Logging

Security-relevant actions are logged:
- Login attempts (successful and failed)
- VM control operations
- Administrative actions
- Permission failures

These logs help with both security investigations and debugging.


## Integration Points

### Keycloak Integration

Keycloak handles user authentication, but we still need to:
- Validate tokens
- Map Keycloak users to our database
- Handle role synchronization
- Manage session lifecycle

### Proxmox Integration

The API acts as a security layer between users and Proxmox:
- We validate permissions before forwarding commands
- VM IDs are mapped to ensure users only control their VMs
- Errors from Proxmox are translated to user-friendly messages

### Redis Integration

Redis serves multiple purposes:
- Caching frequently accessed data
- Publishing real-time updates
- Coordinating between multiple API servers
- Storing temporary data like rate limit counters