# NCR Frontend Refactor - Comprehensive Codebase Analysis

## Project Overview
This is a Nevada Cyber Range (NCR) platform with a React TypeScript frontend and Python FastAPI backend for managing virtual machines and cyber lab environments in Proxmox.

---

## 1. CURRENT DASHBOARD IMPLEMENTATIONS

### 1.1 Student Dashboard
**File:** `/home/user/NCR-Frontend-Refactor/frontend/src/pages/dashboard/StudentDashboard.tsx`

**Features Implemented:**
- Virtual machine list display with environment selector
- Lab task management with progress tracking
- Resource materials/links section
- VM console access
- Multi-tab interface (VMs, Tasks, Resources)

**Key Components Used:**
```tsx
- useAuth() - Get authenticated user info
- useVMList(selectedEnvironmentId) - Fetch VMs by environment
- VMEnvironmentSelector - Select lab environment
- VMList - Display available VMs
- VMConsole - Connect to VM via noVNC
- Task tracking with progress bar
```

**Data Flow:**
1. Student selects environment from dropdown
2. System fetches VMs for that environment
3. Student can start/stop VMs or open console
4. Tasks display with completion tracking

---

### 1.2 Instructor Dashboard
**File:** `/home/user/NCR-Frontend-Refactor/frontend/src/pages/dashboard/InstructorDashboard.tsx`

**Features Implemented:**
- Overview statistics (students, active VMs, courses)
- Student VM management with expandable list
- Individual course management
- Batch controls for VMs

**Statistics Displayed:**
```tsx
- Total Students (count)
- Active VMs / Total VMs (count)
- Courses (count)
```

**Key Actions:**
- View student VMs grouped by student ID
- See VM status badges for each student
- Manage courses (view details)
- Open individual student VM consoles

---

### 1.3 Admin Dashboard
**File:** `/home/user/NCR-Frontend-Refactor/frontend/src/pages/dashboard/AdminDashboard.tsx`

**Features Implemented:**
- Overview statistics (courses, students, instructors, nodes)
- Course management (create, edit, delete)
- VM provisioning interface
- Recent activity log

**Admin Capabilities:**
```tsx
- Create/Edit/Delete Courses
- Manage instructors and students
- Provision VMs for courses
- Configure nodes and environments
- View system-wide activity
```

**Modal Forms:**
1. **Course Creation Modal:**
   - Course name, semester, year
   - Node selection
   - Instructor assignment

2. **VM Provisioning Modal:**
   - Course selection
   - Student list input
   - Environment configuration (templates, types)

---

## 2. PROXMOX API INTEGRATION

### 2.1 Backend Proxmox Connection
**Files:**
- `/home/user/NCR-Frontend-Refactor/backend/app/api/v1/vm_operations.py`
- `/home/user/NCR-Frontend-Refactor/backend/app/api/v1/instructor_vm.py`

**ProxmoxAPI Library Setup:**
```python
from proxmoxer import ProxmoxAPI

class ProxmoxConnection:
    def __init__(self):
        self._connection = None
    
    @property
    def api(self):
        if not self._connection:
            self._connection = ProxmoxAPI(
                settings.PVE_HOST,
                user=settings.PVE_USER,
                password=settings.PVE_PASSWORD.get_secret_value(),
                verify_ssl=False
            )
        return self._connection
```

**Configuration (from `/home/user/NCR-Frontend-Refactor/backend/app/config.py`):**
```python
# Proxmox settings
PVE_HOST: str                           # Proxmox host IP/hostname
PVE_USER: str                           # API user (e.g., "root@pam")
PVE_PASSWORD: SecretStr                 # API password
PVE_VERIFY_SSL: Union[bool, str] = False

# VNC/Console settings
VNC_BASE_PORT: int = 5900               # Base port for VNC connections
```

### 2.2 Available Proxmox Endpoints (via API Library)

**Node Operations:**
```python
# Get all nodes
proxmox_conn.api.nodes.get()

# Access specific node
node = proxmox_conn.api.nodes(node_name)
```

**QEMU/KVM Virtual Machines:**
```python
# List VMs on node
node.qemu.get()

# VM Operations
node.qemu(vmid).status.start.post()      # Start VM
node.qemu(vmid).status.shutdown.post()   # Stop VM
node.qemu(vmid).status.reboot.post()     # Restart VM
node.qemu(vmid).status.suspend.post()    # Suspend
node.qemu(vmid).status.resume.post()     # Resume
```

**LXC Containers:**
```python
# List containers on node
node.lxc.get()

# Container Operations
node.lxc(vmid).status.start.post()
node.lxc(vmid).status.shutdown.post()
node.lxc(vmid).status.reboot.post()
```

### 2.3 Implemented VM Management Features

**File:** `/home/user/NCR-Frontend-Refactor/backend/app/api/v1/vm_operations.py`

**Endpoints:**
```
POST   /api/v1/vm/start/{env_id}        - Start a VM
POST   /api/v1/vm/stop/{env_id}         - Stop a VM
GET    /api/v1/vm/status/{env_id}       - Get VM status (cached)
GET    /api/v1/vm/user-vm               - Get user's single VM
GET    /api/v1/vm/user-environments     - Get all user environments by course
```

**Features:**
1. **VM Start/Stop with Caching:**
   - Redis caching for status (60-second expiry)
   - Automatic node discovery if not stored
   - Real-time updates via Redis pub/sub

2. **Status Mapping:**
```python
def map_status_to_frontend(status: EnvironmentStatus) -> str:
    status_map = {
        EnvironmentStatus.STARTED: "running",
        EnvironmentStatus.STOPPED: "stopped",
        EnvironmentStatus.UNDEFINED: "stopped",
        EnvironmentStatus.DELETED: "stopped",
        EnvironmentStatus.ERROR: "error"
    }
```

3. **Error Handling:**
   - Automatic reconnection on API failure
   - Node search fallback if not stored in database
   - Proper exception handling with descriptive messages

**File:** `/home/user/NCR-Frontend-Refactor/backend/app/api/v1/instructor_vm.py`

**Instructor-Specific Endpoints:**
```
GET    /api/v1/instructor/courses                          - Get instructor's courses
GET    /api/v1/instructor/course/{course_id}/students      - Get students & their VMs
GET    /api/v1/instructor/environment/{env_id}             - Get VM details
POST   /api/v1/instructor/environment/{env_id}/control     - Control student VM
GET    /api/v1/instructor/course/{course_id}/stats         - Get course statistics
POST   /api/v1/instructor/course/{course_id}/batch-control - Batch start/stop VMs
```

**Proxmox Operations in Instructor Module:**
```python
# Control student VM (from instructor_vm.py)
if environment.node:
    node = proxmox_conn.api.nodes(environment.node)
    
    if action == "start":
        if environment.vm_type == "lxc":
            node.lxc(environment.vmid).status.start.post()
        else:
            node.qemu(environment.vmid).status.start.post()
        environment.status = EnvironmentStatus.STARTED

    elif action == "stop":
        if environment.vm_type == "lxc":
            node.lxc(environment.vmid).status.shutdown.post()
        else:
            node.qemu(environment.vmid).status.shutdown.post()
        environment.status = EnvironmentStatus.STOPPED

    elif action == "restart":
        if environment.vm_type == "lxc":
            node.lxc(environment.vmid).status.reboot.post()
        else:
            node.qemu(environment.vmid).status.reboot.post()
```

---

## 3. AUTHENTICATION AND ROLES

### 3.1 Role System
**File:** `/home/user/NCR-Frontend-Refactor/backend/app/database/models.py`

```python
class UserRole(str, enum.Enum):
    STUDENT = "STUDENT"
    ADMIN = "ADMIN"
    INSTRUCTOR = "INSTRUCTOR"

class User(Base):
    __tablename__ = "users"
    
    id = Column(Integer, primary_key=True, index=True)
    username = Column(String, unique=True, nullable=False)
    password = Column(String, nullable=False)
    first_name = Column(String, nullable=False)
    last_name = Column(String, nullable=False)
    email = Column(String, unique=True, nullable=False)
    role = Column(Enum(UserRole, native_enum=False, length=20), nullable=False)
    is_active = Column(Boolean, default=True)
```

### 3.2 Frontend Authentication Context
**File:** `/home/user/NCR-Frontend-Refactor/frontend/src/context/AuthContext.tsx`

**AuthContext Interface:**
```tsx
interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isAdmin: boolean;
  isInstructor: boolean;
  isStudent: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  checkAuth: () => Promise<void>;
  error: string | null;
}
```

**Authentication Modes:**
1. **Development Mode (Mock):** Uses localStorage-stored mock users
2. **Production Mode:** Uses Keycloak or real backend authentication

**Login Flow (Development):**
```tsx
if (username === 'admin') {
  mockUser = {
    id: '1',
    username: 'admin',
    email: 'admin@unr.edu',
    role: 'admin',
    first_name: 'Admin',
    last_name: 'User',
  };
} else if (username === 'instructor') {
  // instructor user
} else {
  // student user
}

navigate('/admin');      // Admin users
navigate('/instructor'); // Instructor users
navigate('/dashboard');  // Student users
```

### 3.3 Protected Routes
**File:** `/home/user/NCR-Frontend-Refactor/frontend/src/components/ProtectedRoute.tsx`

```tsx
export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ 
  children, 
  requiredRole 
}) => {
  const { isAuthenticated, isLoading, user } = useAuth();

  if (isLoading) {
    return <LoadingSpinner fullScreen text="Loading..." />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (requiredRole && user?.role !== requiredRole) {
    // Redirect based on actual role
    if (user?.role === 'admin') {
      return <Navigate to="/admin" replace />;
    } else if (user?.role === 'instructor') {
      return <Navigate to="/instructor" replace />;
    } else {
      return <Navigate to="/dashboard" replace />;
    }
  }

  return <>{children}</>;
};
```

**Routes with Role Protection:**
```tsx
// Student routes - any authenticated user
<Route path="/dashboard" element={
  <ProtectedRoute>
    <StudentDashboard />
  </ProtectedRoute>
}/>

// Instructor routes - requires instructor role
<Route path="/instructor/*" element={
  <ProtectedRoute requiredRole="instructor">
    <InstructorDashboard />
  </ProtectedRoute>
}/>

// Admin routes - requires admin role
<Route path="/admin/*" element={
  <ProtectedRoute requiredRole="admin">
    <AdminDashboard />
  </ProtectedRoute>
}/>
```

### 3.4 Backend Authentication
**File:** `/home/user/NCR-Frontend-Refactor/backend/app/api/v1/auth.py`

**Keycloak Integration:**
```python
# Login with Keycloak
keycloak_response = await client.post(
    f"{KEYCLOAK_URL}/realms/{REALM}/protocol/openid-connect/token",
    data={
        "grant_type": "password",
        "client_id": CLIENT_ID,
        "client_secret": CLIENT_SECRET,
        "username": username,
        "password": password,
    }
)

# Extract user info from JWT
decoded_token = jwt.decode(token_data["access_token"], options={"verify_signature": False})
user_info = {
    "sub": decoded_token.get("sub"),
    "preferred_username": decoded_token.get("preferred_username"),
    "email": decoded_token.get("email", ""),
    "name": decoded_token.get("name", ""),
}

# Get user role from database
db_user = db.query(User).filter(User.username == user_info["preferred_username"]).first()
user_role = db_user.role if db_user else None
```

**Token Storage (HttpOnly Cookies):**
```python
# HttpOnly access token (secure, not accessible to JS)
response.set_cookie(
    key="access_token",
    value=token_data["access_token"],
    httponly=True,
    secure=False,
    samesite="lax",
)

# Readable WS token for WebSocket connections
response.set_cookie(
    key="ws_token",
    value=token_data["access_token"],
    httponly=False,  # JavaScript readable
)

# CSRF protection
response.set_cookie(
    key=csrf_protection.cookie_name,
    value=csrf_cookie,
    httponly=True,
)
```

**Development Login Endpoint:**
**File:** `/home/user/NCR-Frontend-Refactor/backend/app/api/v1/auth_dev.py`

```python
@router.post("/login-dev")
async def dev_login(request: Request, response: Response, db: Session = Depends(get_db)):
    # Simplified login for development
    # Uses any username/password combination
```

---

## 4. BACKEND API STRUCTURE

### 4.1 API Routes Organization
**Main Entry Point:** `/home/user/NCR-Frontend-Refactor/backend/app_main.py`

```python
# Routes included in this order:
app.include_router(auth.router, prefix="/api/v1/auth", tags=["Authentication"])
app.include_router(auth_dev.router, prefix="/api/v1/auth", tags=["Authentication (Dev)"])
app.include_router(vm.router, prefix="/api/v1/vm", tags=["Virtual Machines"])
app.include_router(vm_operations.router, prefix="/api/v1/vm", tags=["VM Operations"])
app.include_router(instructor_vm.router, prefix="/api/v1/instructor", tags=["Instructor"])
app.include_router(admin.router, prefix="/api/v1/admin", tags=["Admin"])
app.include_router(websocket.router, prefix="/api/v1", tags=["WebSocket"])
```

### 4.2 Student/User VM Endpoints
**File:** `/home/user/NCR-Frontend-Refactor/backend/app/api/v1/vm.py`

```
GET    /api/v1/vm/user-vm                  - Get single user VM
GET    /api/v1/vm/user-environments        - Get all user environments by course
POST   /api/v1/vm/start/{env_id}           - Start environment (see vm_operations)
POST   /api/v1/vm/stop/{env_id}            - Stop environment (see vm_operations)
GET    /api/v1/vm/status/{env_id}          - Get environment status
```

**Response Example (user-environments):**
```json
{
  "courses": [
    {
      "id": 1,
      "name": "CS 302 - Network Security",
      "semester": "Spring",
      "year": 2024,
      "environments": [
        {
          "id": 10,
          "name": "Kali Linux Lab",
          "status": "running",
          "vm_type": "qemu",
          "ip_address": "192.168.1.100",
          "vmid": 100,
          "console_url": "/api/v1/vm/console/10",
          "node": "node1",
          "last_accessed": "2024-11-13T12:30:00"
        }
      ]
    }
  ]
}
```

### 4.3 Instructor Management Endpoints
**File:** `/home/user/NCR-Frontend-Refactor/backend/app/api/v1/instructor_vm.py`

```
GET    /api/v1/instructor/courses                          - List instructor's courses
GET    /api/v1/instructor/course/{course_id}/students      - Get course students and VMs
GET    /api/v1/instructor/environment/{env_id}             - Get VM details
POST   /api/v1/instructor/environment/{env_id}/control     - Control VM (start/stop/restart)
GET    /api/v1/instructor/course/{course_id}/stats         - Get course statistics
POST   /api/v1/instructor/course/{course_id}/batch-control - Batch control VMs
```

**Control VM Request:**
```json
{
  "action": "start" | "stop" | "restart"
}
```

**Course Statistics Response:**
```json
{
  "course": {
    "id": 1,
    "name": "CS 302 - Network Security",
    "semester": "Spring",
    "year": 2024
  },
  "stats": {
    "student_count": 25,
    "environment_count": 50,
    "environment_status": {
      "STARTED": 15,
      "STOPPED": 30,
      "ERROR": 5
    },
    "recent_activity": [
      {
        "environment_id": 10,
        "environment_name": "Kali Linux Lab",
        "student_name": "John Smith",
        "last_accessed": "2024-11-13T12:30:00",
        "status": "STARTED"
      }
    ]
  }
}
```

### 4.4 Admin Management Endpoints
**File:** `/home/user/NCR-Frontend-Refactor/backend/app/api/v1/admin.py`

```
GET    /api/v1/admin/courses                              - List all courses
POST   /api/v1/admin/courses                              - Create course
DELETE /api/v1/admin/courses/{course_id}                  - Delete course
POST   /api/v1/admin/courses/{course_id}/students         - Add students to course
POST   /api/v1/admin/courses/{course_id}/environments     - Configure course environments
```

**Create Course Request:**
```json
{
  "course_name": "CS 302 - Network Security",
  "semester": "Spring",
  "year": 2024,
  "instructor_id": 5,
  "node": "node1"
}
```

**Configure Environments Request:**
```json
{
  "node": "node1",
  "environments": [
    {
      "name": "Kali Linux Lab",
      "amount": 25,
      "template": "kali-2024",
      "type": "qemu"
    },
    {
      "name": "Windows Server",
      "amount": 25,
      "template": "windows-2022",
      "type": "qemu"
    }
  ]
}
```

---

## 5. PROJECT STRUCTURE

### 5.1 Frontend Structure
**Location:** `/home/user/NCR-Frontend-Refactor/frontend/`

```
src/
├── App.tsx                              # Main app with routing
├── main.tsx                             # Entry point
├── components/
│   ├── ProtectedRoute.tsx              # Route protection component
│   ├── common/
│   │   ├── Header/
│   │   ├── Table/
│   │   ├── Tabs/
│   │   ├── Card/
│   │   ├── Button/
│   │   ├── Modal/
│   │   ├── LoadingSpinner/
│   │   ├── StatusBadge/
│   │   ├── NotificationToast/
│   │   └── ErrorBoundary/
│   └── vm/
│       ├── VMList/
│       ├── VMCard/
│       ├── VMControls/
│       ├── VMConsole/      # noVNC integration
│       └── VMEnvironmentSelector/
├── pages/
│   ├── dashboard/
│   │   ├── StudentDashboard.tsx
│   │   ├── InstructorDashboard.tsx
│   │   └── AdminDashboard.tsx
│   └── login/
│       └── Login.tsx
├── context/
│   ├── AuthContext.tsx                 # Auth state management
│   ├── NotificationContext.tsx
│   ├── AppProviders.tsx
│   └── ...
├── services/
│   ├── api/
│   │   ├── client.ts                   # Axios instance
│   │   ├── auth.ts                     # Auth service
│   │   ├── vm.ts                       # VM service
│   │   ├── admin.ts                    # Admin service
│   │   ├── proxy.ts                    # Proxy service
│   │   ├── course.ts
│   │   └── index.ts
│   └── websocket/
│       ├── WebSocketManager.ts
│       └── subscriptions.ts
├── hooks/
│   ├── useAuth.ts
│   ├── useVM.ts
│   ├── useVMList.ts
│   ├── useCourse.ts
│   └── ...
├── types/
│   ├── vm.ts                           # VM types
│   ├── user.ts                         # User types
│   ├── admin.ts                        # Admin types
│   ├── course.ts                       # Course types
│   ├── proxy.ts                        # Proxy types
│   └── ...
├── utils/
│   ├── helpers.ts
│   ├── storage.ts
│   ├── constants.ts
│   └── validators.ts
└── styles/
    └── globals.css
```

**Frontend Framework:**
- **React 18.2.0** with TypeScript
- **Vite** - Build tool
- **Tailwind CSS** - Styling
- **React Router v6** - Routing
- **Axios** - HTTP client
- **TanStack React Query** - Data fetching & caching
- **Radix UI** - Component library
- **noVNC 1.5.0** - VNC console access
- **Lucide React** - Icons
- **Zustand** - State management (alternative to Redux)

### 5.2 Backend Structure
**Location:** `/home/user/NCR-Frontend-Refactor/backend/`

```
app/
├── __init__.py
├── config.py                           # Configuration & settings
├── api/
│   └── v1/
│       ├── __init__.py
│       ├── auth.py                     # Keycloak auth
│       ├── auth_dev.py                 # Development auth
│       ├── vm.py                       # Student VM endpoints
│       ├── vm_operations.py            # VM start/stop/status
│       ├── instructor_vm.py            # Instructor management
│       ├── admin.py                    # Admin management
│       └── websocket.py                # WebSocket connections
├── database/
│   ├── __init__.py
│   ├── models.py                       # SQLAlchemy models
│   ├── schemas.py                      # Pydantic schemas
│   └── create_user.py                  # User creation utility
└── core/
    ├── websocket_manager.py            # WebSocket connection management
    ├── csrf.py                         # CSRF token protection
    ├── vm_status.py                    # VM status utilities
    ├── keygen.py                       # Key generation
    └── redis_client.py                 # Redis client wrapper
```

**Backend Framework:**
- **FastAPI 0.115.8** - Web framework
- **SQLAlchemy** - ORM
- **PostgreSQL** (psycopg2) - Database
- **Proxmoxer 2.2.0** - Proxmox API client
- **PyJWT** - JWT token handling
- **Pydantic 2.10.6** - Data validation
- **Redis 5.2.1** - Caching & pub/sub
- **python-keycloak 3.9.0** - Keycloak integration
- **Uvicorn** - ASGI server
- **WebSockets 15.0.1** - WebSocket support

### 5.3 Database Schema
**File:** `/home/user/NCR-Frontend-Refactor/backend/app/database/models.py`

**Key Tables:**

1. **Users**
   - id (PK)
   - username (unique)
   - password
   - first_name, last_name
   - email (unique)
   - role (STUDENT, INSTRUCTOR, ADMIN)
   - is_active
   - created_date

2. **Courses**
   - id (PK)
   - course_name
   - instructor_id (FK to Users)
   - semester
   - year
   - is_active
   - created_date

3. **Enrollments**
   - id (PK)
   - student_id (FK to Users)
   - course_id (FK to Courses)
   - is_active
   - enrollment_date

4. **Environments**
   - id (PK)
   - student_id (FK to Users)
   - course_id (FK to Courses)
   - instance_name
   - status (UNDEFINED, STARTED, STOPPED, DELETED, ERROR)
   - vm_type (qemu, lxc)
   - ip_address
   - vmid (Proxmox VM ID)
   - node (Proxmox node name)
   - created_date
   - last_accessed

### 5.4 Type Definitions

**User Type (Frontend):**
```tsx
interface User {
  id?: string;
  username: string;
  email: string;
  name: string;
  role: 'student' | 'instructor' | 'admin';
}
```

**VM Type (Frontend):**
```tsx
interface VM {
  id: string;
  vmid: number;
  name: string;
  status: 'running' | 'stopped' | 'starting' | 'stopping' | 'error';
  type: 'vm' | 'container' | 'lxc' | 'qemu';
  node: string;
  env_id?: number;
  console_url?: string;
  ip_address?: string;
  cpu?: number;
  memory?: number;
}
```

**Course Type (Frontend):**
```tsx
interface Course {
  id: number;
  name: string;
  semester: string;
  year: number;
  node?: string;
  instructorId?: string;
  studentCount?: number;
  environments: CourseEnvironment[];
}
```

---

## 6. KEY INTEGRATION POINTS

### 6.1 Frontend-to-Backend Communication

**API Client Setup:**
**File:** `/home/user/NCR-Frontend-Refactor/frontend/src/services/api/client.ts`

- Axios-based HTTP client with interceptors
- Automatic token refresh on 401 errors
- Request/response logging in development
- CSRF token handling
- File upload/download methods

**Base URL:**
- Development: `http://localhost:8000/api/v1` (or VITE_API_URL)
- Production: `/api/v1` (relative path for proxy)

### 6.2 Real-Time Updates

**WebSocket Setup:**
- Redis pub/sub for VM status updates
- Channels: `vm:updates:{user_id}`, `vm:updates:{instructor_id}`
- Message format: `{environment_id, status, action, timestamp}`

**File:** `/home/user/NCR-Frontend-Refactor/backend/app/api/v1/websocket.py`

### 6.3 Caching Strategy

**Redis Cache Keys:**
```
vm:status:{env_id}              - VM status cache (60s expiry)
vm:updates:{user_id}            - User VM updates (pub/sub)
```

**Cache Usage:**
- Check cache before querying Proxmox API
- Reduce API calls to Proxmox
- 30-second cache window for status checks

---

## 7. KEY FILES SUMMARY

| Component | File Path |
|-----------|-----------|
| **Dashboards** |
| Student Dashboard | `/frontend/src/pages/dashboard/StudentDashboard.tsx` |
| Instructor Dashboard | `/frontend/src/pages/dashboard/InstructorDashboard.tsx` |
| Admin Dashboard | `/frontend/src/pages/dashboard/AdminDashboard.tsx` |
| **Authentication** |
| Auth Context | `/frontend/src/context/AuthContext.tsx` |
| Protected Routes | `/frontend/src/components/ProtectedRoute.tsx` |
| Backend Auth (Keycloak) | `/backend/app/api/v1/auth.py` |
| Backend Auth (Dev) | `/backend/app/api/v1/auth_dev.py` |
| **API Services** |
| API Client | `/frontend/src/services/api/client.ts` |
| Auth Service | `/frontend/src/services/api/auth.ts` |
| VM Service | `/frontend/src/services/api/vm.ts` |
| Admin Service | `/frontend/src/services/api/admin.ts` |
| **Backend APIs** |
| VM Operations | `/backend/app/api/v1/vm_operations.py` |
| Instructor APIs | `/backend/app/api/v1/instructor_vm.py` |
| Admin APIs | `/backend/app/api/v1/admin.py` |
| Student APIs | `/backend/app/api/v1/vm.py` |
| **Database** |
| Models | `/backend/app/database/models.py` |
| Config | `/backend/app/config.py` |

---

## 8. CURRENT IMPLEMENTATION STATUS

### Fully Implemented:
✅ Dashboard UI for all three roles
✅ Authentication system with role-based access
✅ Proxmox API integration (start/stop VMs)
✅ Student VM listing and management
✅ Instructor course and student monitoring
✅ Admin course and VM provisioning
✅ Real-time WebSocket updates (framework in place)
✅ VM status caching with Redis
✅ Role-based protected routes

### Partial/To-Be-Implemented:
⚠️ VM console access (noVNC integrated but may need refinement)
⚠️ Batch VM operations (endpoints exist, UI may need enhancement)
⚠️ Advanced monitoring metrics
⚠️ VM template management
⚠️ Lab task evaluation system
⚠️ Resource usage analytics

---

## 9. CONFIGURATION REQUIREMENTS

**Environment Variables Needed (.env):**
```
# Database
DB_USER=postgres
DB_PASSWORD=password
DB_HOST=localhost
DB_PORT=5432
DB_NAME=ncr_platform

# Proxmox
PVE_HOST=192.168.1.100
PVE_USER=root@pam
PVE_PASSWORD=proxmox_password
PVE_VERIFY_SSL=false

# Keycloak
KEYCLOAK_URL=http://localhost:8080
KEYCLOAK_REALM=master
KEYCLOAK_CLIENT_ID=ncr-frontend
KEYCLOAK_CLIENT_SECRET=secret

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379

# Frontend
FRONTEND_URL=http://localhost:3000

# Security
SECRET_KEY=your-secret-key-here
```

---

**Last Updated:** November 13, 2024
**Project Status:** Active Development - Instructor Dashboard Phase

