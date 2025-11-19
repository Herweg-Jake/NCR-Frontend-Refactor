# Phase 2 - Core Features Implementation Plan

**Nevada Cyber Range Platform - Phase 2**

**Status:** 🚧 In Progress
**Started:** 2025-11-19
**Target Completion:** TBD

---

## Overview

Phase 2 builds upon the MVP foundation from Phase 1, adding critical features for instructors, comprehensive monitoring, security hardening, and a robust testing framework.

---

## Phase 2 Requirements

### 1. Instructor Dashboard ⏳
**Priority:** HIGH
**Estimated Effort:** 2-3 days

**Features:**
- [ ] View all students in instructor's courses
- [ ] Monitor student VM status and activity
- [ ] Remote view/access student VMs (with permission)
- [ ] Resource usage analytics per student
- [ ] Course-wide statistics dashboard
- [ ] Student activity logs
- [ ] VM snapshot management
- [ ] Bulk VM operations (start/stop multiple VMs)

**Technical Components:**
- New frontend page: `InstructorDashboard.tsx`
- New API endpoints: `/api/v1/instructor/*`
- Enhanced database queries for course analytics
- Real-time monitoring of student VMs
- Permission system for instructor VM access

---

### 2. Assignment Management 📝
**Priority:** HIGH
**Estimated Effort:** 3-4 days

**Features:**
- [ ] Create and distribute lab assignments
- [ ] Define assignment tasks with descriptions
- [ ] Set due dates and deadlines
- [ ] Student submission interface
- [ ] Automated grading scripts (optional)
- [ ] Manual grading interface
- [ ] Grade export functionality
- [ ] Assignment templates
- [ ] Progress tracking per student
- [ ] Late submission handling

**Technical Components:**
- Database tables: `assignments`, `assignment_tasks`, `submissions`, `grades`
- API endpoints: `/api/v1/assignments/*`
- Frontend components: AssignmentCreator, AssignmentList, SubmissionView
- Grading engine (Python scripts)
- File upload for submissions
- Notification system for deadlines

---

### 3. Monitoring and Alerting 📊
**Priority:** MEDIUM
**Estimated Effort:** 2-3 days

**Features:**
- [ ] System health dashboard
- [ ] Resource utilization graphs (CPU, RAM, disk)
- [ ] VM uptime tracking
- [ ] Proxmox cluster status
- [ ] Database performance metrics
- [ ] Redis connection monitoring
- [ ] Alert system for critical issues
- [ ] Email/webhook notifications
- [ ] Usage reports (daily/weekly/monthly)
- [ ] Historical data retention

**Technical Components:**
- Monitoring service: Prometheus + Grafana (or custom)
- Database table: `metrics`, `alerts`, `alert_rules`
- API endpoints: `/api/v1/metrics/*`, `/api/v1/alerts/*`
- Background worker for metric collection
- Alert manager for notifications
- Frontend monitoring dashboard
- Integration with existing WebSocket system

---

### 4. Security Hardening 🔒
**Priority:** HIGH
**Estimated Effort:** 2-3 days

**Features:**
- [ ] Rate limiting on API endpoints
- [ ] IP whitelisting for admin endpoints
- [ ] Audit logging for all actions
- [ ] Token rotation mechanism
- [ ] Session timeout configuration
- [ ] Password complexity requirements
- [ ] Two-factor authentication (2FA)
- [ ] SQL injection prevention review
- [ ] XSS protection enhancement
- [ ] HTTPS enforcement
- [ ] Security headers (CSP, HSTS, etc.)
- [ ] Input validation strengthening
- [ ] File upload restrictions
- [ ] API key management for integrations

**Technical Components:**
- Rate limiter middleware (FastAPI)
- Audit log database table
- Security middleware enhancements
- 2FA library integration (pyotp)
- Session management improvements
- Security testing suite
- Dependency vulnerability scanning

---

### 5. Testing Framework 🧪
**Priority:** HIGH
**Estimated Effort:** 3-4 days

**Features:**
- [ ] Unit tests for backend (pytest)
- [ ] Unit tests for frontend (Vitest)
- [ ] Integration tests for API
- [ ] End-to-end tests (Playwright)
- [ ] Load testing scripts
- [ ] Database migration tests
- [ ] Mock Proxmox server for testing
- [ ] CI/CD pipeline configuration
- [ ] Code coverage reporting
- [ ] Automated test runs on PR
- [ ] Performance regression tests

**Technical Components:**
- pytest setup and fixtures
- Vitest configuration
- Playwright test suite
- Mock services (Proxmox, Keycloak)
- GitHub Actions workflow
- Coverage tools (pytest-cov, c8)
- Load testing (Locust or k6)
- Test documentation

---

## Implementation Order

### Week 1: Foundation & Instructor Features
1. **Day 1-2:** Instructor Dashboard
   - Backend: Instructor API endpoints
   - Frontend: Dashboard layout and components
   - Database: Course analytics queries

2. **Day 3-4:** Assignment Management (Part 1)
   - Database schema for assignments
   - Assignment creation interface
   - Basic task management

3. **Day 5:** Assignment Management (Part 2)
   - Submission system
   - Grading interface

### Week 2: Monitoring, Security & Testing
4. **Day 1-2:** Monitoring and Alerting
   - Metrics collection system
   - Alert rules engine
   - Monitoring dashboard

5. **Day 3-4:** Security Hardening
   - Rate limiting
   - Audit logging
   - Security enhancements

6. **Day 5-7:** Testing Framework
   - Unit tests
   - Integration tests
   - E2E tests
   - CI/CD setup

---

## Database Schema Additions

### Assignments Table
```sql
CREATE TABLE assignments (
    id SERIAL PRIMARY KEY,
    course_id INTEGER REFERENCES courses(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    due_date TIMESTAMP,
    max_points INTEGER DEFAULT 100,
    created_by INTEGER REFERENCES users(id),
    created_date TIMESTAMP DEFAULT NOW(),
    is_published BOOLEAN DEFAULT FALSE,
    allow_late_submission BOOLEAN DEFAULT FALSE,
    late_penalty_percent INTEGER DEFAULT 0
);

CREATE TABLE assignment_tasks (
    id SERIAL PRIMARY KEY,
    assignment_id INTEGER REFERENCES assignments(id) ON DELETE CASCADE,
    task_order INTEGER NOT NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    points INTEGER DEFAULT 0,
    is_required BOOLEAN DEFAULT TRUE,
    validation_script TEXT
);

CREATE TABLE submissions (
    id SERIAL PRIMARY KEY,
    assignment_id INTEGER REFERENCES assignments(id) ON DELETE CASCADE,
    student_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    submitted_date TIMESTAMP DEFAULT NOW(),
    submission_data JSONB,
    files_uploaded JSONB,
    is_late BOOLEAN DEFAULT FALSE,
    UNIQUE(assignment_id, student_id)
);

CREATE TABLE grades (
    id SERIAL PRIMARY KEY,
    submission_id INTEGER REFERENCES submissions(id) ON DELETE CASCADE,
    graded_by INTEGER REFERENCES users(id),
    points_earned NUMERIC(5,2),
    feedback TEXT,
    graded_date TIMESTAMP DEFAULT NOW(),
    is_auto_graded BOOLEAN DEFAULT FALSE
);
```

### Metrics & Alerts Tables
```sql
CREATE TABLE metrics (
    id SERIAL PRIMARY KEY,
    metric_type VARCHAR(50) NOT NULL, -- 'vm_status', 'api_response', 'resource_usage'
    entity_id INTEGER, -- VM ID, user ID, etc.
    metric_name VARCHAR(100) NOT NULL,
    metric_value NUMERIC,
    metadata JSONB,
    timestamp TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_metrics_type_time ON metrics(metric_type, timestamp DESC);
CREATE INDEX idx_metrics_entity ON metrics(entity_id, timestamp DESC);

CREATE TABLE alert_rules (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    metric_type VARCHAR(50) NOT NULL,
    condition VARCHAR(255) NOT NULL, -- e.g., 'cpu_usage > 90'
    severity VARCHAR(20) DEFAULT 'warning', -- 'info', 'warning', 'critical'
    notification_channels JSONB, -- ['email', 'webhook']
    is_active BOOLEAN DEFAULT TRUE,
    created_date TIMESTAMP DEFAULT NOW()
);

CREATE TABLE alerts (
    id SERIAL PRIMARY KEY,
    rule_id INTEGER REFERENCES alert_rules(id) ON DELETE CASCADE,
    entity_id INTEGER,
    severity VARCHAR(20),
    message TEXT NOT NULL,
    triggered_date TIMESTAMP DEFAULT NOW(),
    resolved_date TIMESTAMP,
    is_acknowledged BOOLEAN DEFAULT FALSE,
    acknowledged_by INTEGER REFERENCES users(id)
);
```

### Audit Log Table
```sql
CREATE TABLE audit_logs (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id),
    action VARCHAR(100) NOT NULL, -- 'login', 'vm_start', 'assignment_create'
    resource_type VARCHAR(50), -- 'vm', 'assignment', 'user'
    resource_id INTEGER,
    details JSONB,
    ip_address INET,
    user_agent TEXT,
    timestamp TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_audit_user_time ON audit_logs(user_id, timestamp DESC);
CREATE INDEX idx_audit_action ON audit_logs(action, timestamp DESC);
```

---

## API Endpoints to Implement

### Instructor Endpoints
```
GET    /api/v1/instructor/dashboard/stats              # Course statistics
GET    /api/v1/instructor/courses/{course_id}/students # List students
GET    /api/v1/instructor/courses/{course_id}/vms      # All course VMs
POST   /api/v1/instructor/vm/{vm_id}/snapshot          # Create snapshot
GET    /api/v1/instructor/student/{student_id}/activity # Student activity log
POST   /api/v1/instructor/vm/{vm_id}/access            # Request VM access
```

### Assignment Endpoints
```
POST   /api/v1/assignments                             # Create assignment
GET    /api/v1/assignments/course/{course_id}          # List assignments
GET    /api/v1/assignments/{assignment_id}             # Get assignment details
PUT    /api/v1/assignments/{assignment_id}             # Update assignment
DELETE /api/v1/assignments/{assignment_id}             # Delete assignment
POST   /api/v1/assignments/{assignment_id}/publish     # Publish assignment
GET    /api/v1/assignments/{assignment_id}/submissions # View submissions
POST   /api/v1/submissions                             # Submit assignment
GET    /api/v1/submissions/{submission_id}             # Get submission
POST   /api/v1/submissions/{submission_id}/grade       # Grade submission
```

### Monitoring Endpoints
```
GET    /api/v1/metrics/system                          # System-wide metrics
GET    /api/v1/metrics/vm/{vm_id}                      # VM-specific metrics
GET    /api/v1/metrics/user/{user_id}                  # User activity metrics
GET    /api/v1/alerts                                  # Active alerts
POST   /api/v1/alerts/{alert_id}/acknowledge           # Acknowledge alert
GET    /api/v1/alerts/rules                            # Alert rules
POST   /api/v1/alerts/rules                            # Create alert rule
```

### Audit Endpoints
```
GET    /api/v1/audit/logs                              # Get audit logs
GET    /api/v1/audit/user/{user_id}                    # User-specific logs
GET    /api/v1/audit/export                            # Export logs (CSV/JSON)
```

---

## Frontend Components to Build

### Instructor Dashboard
```
/frontend/src/pages/instructor/
  ├── InstructorDashboard.tsx           # Main dashboard
  ├── CourseStudents.tsx                # Student list view
  ├── StudentVMMonitor.tsx              # Monitor student VMs
  ├── CourseAnalytics.tsx               # Statistics and charts
  └── components/
      ├── StudentCard.tsx               # Student info card
      ├── VMStatusGrid.tsx              # Grid of VM statuses
      └── ActivityTimeline.tsx          # Student activity feed
```

### Assignment Management
```
/frontend/src/pages/assignments/
  ├── AssignmentList.tsx                # List all assignments
  ├── AssignmentCreator.tsx             # Create/edit assignments
  ├── AssignmentView.tsx                # View assignment details
  ├── SubmissionView.tsx                # View submissions
  ├── GradingInterface.tsx              # Grade submissions
  └── components/
      ├── TaskBuilder.tsx               # Build assignment tasks
      ├── SubmissionCard.tsx            # Submission card
      └── GradeInput.tsx                # Grading form
```

### Monitoring Dashboard
```
/frontend/src/pages/monitoring/
  ├── MonitoringDashboard.tsx           # System health overview
  ├── MetricsView.tsx                   # Detailed metrics
  ├── AlertsPanel.tsx                   # Active alerts
  └── components/
      ├── MetricChart.tsx               # Chart component
      ├── AlertCard.tsx                 # Alert display
      └── ResourceGauge.tsx             # Resource utilization gauge
```

---

## Testing Strategy

### Unit Tests
- **Backend:** 80%+ coverage
  - Test all API endpoints
  - Test database models
  - Test utility functions
  - Test permission checks

- **Frontend:** 70%+ coverage
  - Test components
  - Test hooks
  - Test services
  - Test utilities

### Integration Tests
- API endpoint flows
- Database transactions
- Authentication flows
- WebSocket connections
- Proxmox integration (with mocks)

### E2E Tests
- Complete user workflows
- Instructor creates assignment
- Student submits assignment
- VM operations
- Dashboard interactions

### Performance Tests
- API response times
- Database query optimization
- WebSocket message throughput
- Concurrent user handling

---

## Security Checklist

- [ ] Rate limiting (100 req/min per IP)
- [ ] CSRF token validation on all POST/PUT/DELETE
- [ ] SQL injection prevention (parameterized queries)
- [ ] XSS protection (input sanitization)
- [ ] File upload validation (size, type, content)
- [ ] Session timeout (configurable)
- [ ] Token rotation (every 24 hours)
- [ ] Audit logging (all sensitive actions)
- [ ] HTTPS enforcement (production)
- [ ] Security headers (CSP, HSTS, X-Frame-Options)
- [ ] Dependency scanning (automated)
- [ ] Password complexity (min 8 chars, mixed case, numbers)
- [ ] 2FA support (optional for users)
- [ ] API key management (for integrations)
- [ ] IP whitelisting (admin endpoints)

---

## Success Criteria

Phase 2 is complete when:

✅ Instructors can view and monitor student VMs
✅ Assignments can be created, distributed, and graded
✅ System metrics are collected and displayed
✅ Alerts trigger on critical events
✅ All security hardening measures implemented
✅ Test coverage > 75% (backend) and > 65% (frontend)
✅ E2E tests pass for critical workflows
✅ CI/CD pipeline runs successfully
✅ Documentation updated
✅ Performance benchmarks met

---

## Dependencies & Tools

### New Backend Dependencies
```txt
# Rate limiting
slowapi==0.1.9

# Monitoring
prometheus-client==0.19.0

# 2FA
pyotp==2.9.0
qrcode==7.4.2

# Testing
pytest==7.4.3
pytest-asyncio==0.21.1
pytest-cov==4.1.0
httpx==0.25.2  # Already installed

# Load testing
locust==2.20.0
```

### New Frontend Dependencies
```json
{
  "devDependencies": {
    "vitest": "^1.0.0",
    "@vitest/ui": "^1.0.0",
    "@playwright/test": "^1.40.0",
    "c8": "^8.0.1"
  },
  "dependencies": {
    "recharts": "^2.10.0",  // Already installed
    "date-fns": "^3.0.0",
    "react-hook-form": "^7.48.0",
    "zod": "^3.22.4"  // Already installed
  }
}
```

---

## Timeline

**Total Estimated Time:** 2-3 weeks

**Week 1:**
- Instructor Dashboard: 2-3 days
- Assignment Management: 3-4 days

**Week 2:**
- Monitoring & Alerting: 2-3 days
- Security Hardening: 2-3 days

**Week 3:**
- Testing Framework: 3-4 days
- Integration & Bug Fixes: 2-3 days
- Documentation: 1-2 days

---

## Risk Assessment

**High Risk:**
- Assignment auto-grading complexity
- Performance impact of monitoring
- Security implementation gaps

**Medium Risk:**
- Frontend complexity for instructor dashboard
- Database query performance
- WebSocket scaling

**Low Risk:**
- Basic CRUD operations
- UI component development
- Documentation

**Mitigation:**
- Start with MVP features
- Incremental testing
- Regular code reviews
- Performance profiling

---

## Next Actions

1. ✅ Create Phase 2 plan (this document)
2. ⏳ Implement instructor dashboard backend
3. ⏳ Create instructor dashboard frontend
4. ⏳ Build assignment management system
5. ⏳ Implement monitoring system
6. ⏳ Apply security hardening
7. ⏳ Build testing framework
8. ⏳ Integration testing
9. ⏳ Documentation
10. ⏳ Deployment

---

**Let's build Phase 2! 🚀**
