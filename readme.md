# Nevada Cyber Range (NCR)

## What is NCR?

The Nevada Cyber Range is a virtualization platform that gives cybersecurity students hands-on experience with real systems in a safe, isolated environment. Think of it as a virtual computer lab that students can access from anywhere, at any time, through just their web browser.

Students log in, see their assigned virtual machines, and can start, stop, and connect to them instantly. No VPN required, no software to install - everything runs in the browser using modern web technologies.

NCR solves these problems by providing on-demand, isolated virtual machines accessible through any web browser.

## Who Uses NCR?

The platform serves three distinct user groups:

**Students** use NCR to:
- Access pre-configured VMs for lab assignments
- Practice with security tools in a safe environment
- Complete hands-on cybersecurity exercises
- Work on projects from anywhere with internet

**Instructors** use NCR to:
- Monitor student progress and VM usage
- Provide assistance by viewing student VMs
- Distribute standardized lab environments
- Track resource utilization for their courses

**Administrators** use NCR to:
- Create new courses and assign instructors
- Manage VM templates and resource allocation
- Monitor system health and usage

## System Architecture

NCR consists of several integrated components:

**Frontend (Next.js)**: A modern React application that provides the user interface. It handles authentication, displays VM status, and embeds the noVNC client for console access.

**API Backend (FastAPI)**: A Python service that manages all business logic. It authenticates users, validates permissions, controls VMs, and coordinates real-time updates.

**Database (PostgreSQL)**: Stores all persistent data including user accounts, course enrollments, and VM assignments.

**Cache Layer (Redis)**: Provides high-speed caching and message distribution. VM statuses are cached to reduce load, and real-time updates flow through Redis pub/sub.

**Identity Provider (Keycloak)**: Manages user authentication and will integrate with CILogon and LDAP.

**Virtualization (Proxmox)**: The actual VMs run on Proxmox clusters. NCR communicates with Proxmox APIs to start, stop, and monitor virtual machines.

**Message Queue (Redis Pub/Sub)**: Distributes real-time updates to connected users. When VM status changes, updates flow through Redis to all relevant WebSocket connections.

## How It Works

Here's what happens when a student uses NCR:

1. **Login**: Student enters credentials, which are validated against Keycloak
2. **Dashboard**: The system shows their enrolled courses and assigned VMs
3. **Start VM**: Clicking "start" sends a command through the API to Proxmox
4. **Status Updates**: The VM status changes to "starting" immediately
5. **Background Monitoring**: A worker process checks VM status every 30 seconds
6. **Real-time Push**: When the VM is ready, WebSockets push the update
7. **Console Access**: The noVNC client connects to the VM's console
8. **Work Session**: Student completes their lab work in the browser
9. **Auto-save**: Work is saved within the VM's persistent storage
10. **Shutdown**: Student stops the VM when done, freeing resources

## Documentation Structure

For detailed information about specific aspects of the system:

- **[Database Architecture](docs/database-architecture.md)**: Understanding the data model, relationships, and design decisions
- **[API Documentation](docs/api-documentation.md)**: How the backend works, endpoints available, and integration patterns
- **[Real-time Architecture](docs/realtime-architecture.md)**: Deep dive into WebSockets, Redis pub/sub, and live updates
- **[Security Implementation](docs/security.md)**: Comprehensive coverage of authentication, authorization, and security measures
- **[Frontend Architecture](docs/frontend-architecture.md)**: React components, state management, and UI patterns
- **[Deployment Guide](docs/deployment.md)**: Step-by-step production deployment, monitoring, and maintenance