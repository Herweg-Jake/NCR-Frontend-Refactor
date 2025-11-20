-- Phase 2 Database Schema Additions
-- Nevada Cyber Range Platform

-- ============================================================================
-- ASSIGNMENTS AND GRADING
-- ============================================================================

CREATE TABLE IF NOT EXISTS assignments (
    id SERIAL PRIMARY KEY,
    course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    instructions TEXT,
    due_date TIMESTAMP,
    max_points INTEGER DEFAULT 100,
    created_by INTEGER NOT NULL REFERENCES users(id),
    created_date TIMESTAMP DEFAULT NOW(),
    updated_date TIMESTAMP DEFAULT NOW(),
    is_published BOOLEAN DEFAULT FALSE,
    allow_late_submission BOOLEAN DEFAULT FALSE,
    late_penalty_percent INTEGER DEFAULT 0,
    CONSTRAINT valid_penalty CHECK (late_penalty_percent >= 0 AND late_penalty_percent <= 100)
);

CREATE INDEX idx_assignments_course ON assignments(course_id);
CREATE INDEX idx_assignments_due_date ON assignments(due_date);

CREATE TABLE IF NOT EXISTS assignment_tasks (
    id SERIAL PRIMARY KEY,
    assignment_id INTEGER NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
    task_order INTEGER NOT NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    points INTEGER DEFAULT 0,
    is_required BOOLEAN DEFAULT TRUE,
    validation_script TEXT,
    created_date TIMESTAMP DEFAULT NOW(),
    CONSTRAINT valid_points CHECK (points >= 0)
);

CREATE INDEX idx_tasks_assignment ON assignment_tasks(assignment_id, task_order);

CREATE TABLE IF NOT EXISTS submissions (
    id SERIAL PRIMARY KEY,
    assignment_id INTEGER NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
    student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    submitted_date TIMESTAMP DEFAULT NOW(),
    submission_data JSONB,
    files_uploaded JSONB,
    is_late BOOLEAN DEFAULT FALSE,
    status VARCHAR(20) DEFAULT 'submitted', -- 'submitted', 'graded', 'returned'
    UNIQUE(assignment_id, student_id)
);

CREATE INDEX idx_submissions_assignment ON submissions(assignment_id);
CREATE INDEX idx_submissions_student ON submissions(student_id);

CREATE TABLE IF NOT EXISTS grades (
    id SERIAL PRIMARY KEY,
    submission_id INTEGER NOT NULL REFERENCES submissions(id) ON DELETE CASCADE UNIQUE,
    graded_by INTEGER REFERENCES users(id),
    points_earned NUMERIC(5,2) NOT NULL,
    max_points INTEGER NOT NULL,
    percentage NUMERIC(5,2) GENERATED ALWAYS AS (
        CASE WHEN max_points > 0 THEN (points_earned / max_points * 100) ELSE 0 END
    ) STORED,
    feedback TEXT,
    graded_date TIMESTAMP DEFAULT NOW(),
    is_auto_graded BOOLEAN DEFAULT FALSE,
    CONSTRAINT valid_points_earned CHECK (points_earned >= 0)
);

CREATE INDEX idx_grades_submission ON grades(submission_id);

-- ============================================================================
-- METRICS AND MONITORING
-- ============================================================================

CREATE TABLE IF NOT EXISTS metrics (
    id SERIAL PRIMARY KEY,
    metric_type VARCHAR(50) NOT NULL, -- 'vm_status', 'api_response', 'resource_usage', 'user_activity'
    entity_id INTEGER, -- VM ID, user ID, course ID, etc.
    entity_type VARCHAR(50), -- 'vm', 'user', 'course', 'system'
    metric_name VARCHAR(100) NOT NULL,
    metric_value NUMERIC,
    metric_unit VARCHAR(20), -- 'percent', 'bytes', 'seconds', 'count'
    metric_metadata JSONB, -- Renamed from 'metadata' (reserved in SQLAlchemy)
    timestamp TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_metrics_type_time ON metrics(metric_type, timestamp DESC);
CREATE INDEX idx_metrics_entity ON metrics(entity_id, entity_type, timestamp DESC);
CREATE INDEX idx_metrics_name_time ON metrics(metric_name, timestamp DESC);

CREATE TABLE IF NOT EXISTS alert_rules (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    metric_type VARCHAR(50) NOT NULL,
    metric_name VARCHAR(100),
    condition VARCHAR(255) NOT NULL, -- e.g., 'value > 90', 'value < 10'
    threshold NUMERIC,
    severity VARCHAR(20) DEFAULT 'warning', -- 'info', 'warning', 'critical'
    notification_channels JSONB, -- ['email', 'webhook', 'dashboard']
    notification_config JSONB, -- email addresses, webhook URLs, etc.
    is_active BOOLEAN DEFAULT TRUE,
    cooldown_minutes INTEGER DEFAULT 60, -- Prevent alert spam
    created_by INTEGER REFERENCES users(id),
    created_date TIMESTAMP DEFAULT NOW(),
    updated_date TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_alert_rules_active ON alert_rules(is_active, metric_type);

CREATE TABLE IF NOT EXISTS alerts (
    id SERIAL PRIMARY KEY,
    rule_id INTEGER REFERENCES alert_rules(id) ON DELETE SET NULL,
    entity_id INTEGER,
    entity_type VARCHAR(50),
    severity VARCHAR(20) NOT NULL,
    message TEXT NOT NULL,
    details JSONB,
    triggered_date TIMESTAMP DEFAULT NOW(),
    resolved_date TIMESTAMP,
    is_acknowledged BOOLEAN DEFAULT FALSE,
    acknowledged_by INTEGER REFERENCES users(id),
    acknowledged_date TIMESTAMP,
    status VARCHAR(20) DEFAULT 'active' -- 'active', 'acknowledged', 'resolved'
);

CREATE INDEX idx_alerts_status ON alerts(status, severity, triggered_date DESC);
CREATE INDEX idx_alerts_entity ON alerts(entity_id, entity_type);

-- ============================================================================
-- AUDIT LOGGING
-- ============================================================================

CREATE TABLE IF NOT EXISTS audit_logs (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    username VARCHAR(255), -- Denormalized for historical record
    action VARCHAR(100) NOT NULL, -- 'login', 'logout', 'vm_start', 'vm_stop', 'assignment_create', etc.
    resource_type VARCHAR(50), -- 'vm', 'assignment', 'user', 'course'
    resource_id INTEGER,
    resource_name VARCHAR(255),
    details JSONB,
    ip_address INET,
    user_agent TEXT,
    success BOOLEAN DEFAULT TRUE,
    error_message TEXT,
    timestamp TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_audit_user_time ON audit_logs(user_id, timestamp DESC);
CREATE INDEX idx_audit_action ON audit_logs(action, timestamp DESC);
CREATE INDEX idx_audit_resource ON audit_logs(resource_type, resource_id, timestamp DESC);
CREATE INDEX idx_audit_timestamp ON audit_logs(timestamp DESC);

-- ============================================================================
-- VM SNAPSHOTS
-- ============================================================================

CREATE TABLE IF NOT EXISTS vm_snapshots (
    id SERIAL PRIMARY KEY,
    environment_id INTEGER NOT NULL REFERENCES environments(id) ON DELETE CASCADE,
    snapshot_name VARCHAR(255) NOT NULL,
    description TEXT,
    proxmox_snapshot_name VARCHAR(255), -- Name in Proxmox
    created_by INTEGER NOT NULL REFERENCES users(id),
    created_date TIMESTAMP DEFAULT NOW(),
    size_bytes BIGINT,
    is_automatic BOOLEAN DEFAULT FALSE, -- Manual vs automatic snapshot
    retention_days INTEGER, -- Auto-delete after N days
    UNIQUE(environment_id, snapshot_name)
);

CREATE INDEX idx_snapshots_env ON vm_snapshots(environment_id, created_date DESC);

-- ============================================================================
-- STUDENT ACTIVITY TRACKING
-- ============================================================================

CREATE TABLE IF NOT EXISTS student_activity (
    id SERIAL PRIMARY KEY,
    student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    environment_id INTEGER REFERENCES environments(id) ON DELETE CASCADE,
    activity_type VARCHAR(50) NOT NULL, -- 'vm_start', 'vm_stop', 'console_access', 'assignment_submit'
    activity_data JSONB,
    duration_seconds INTEGER, -- For session-based activities
    timestamp TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_activity_student ON student_activity(student_id, timestamp DESC);
CREATE INDEX idx_activity_course ON student_activity(course_id, timestamp DESC);
CREATE INDEX idx_activity_type ON student_activity(activity_type, timestamp DESC);

-- ============================================================================
-- NOTIFICATION SYSTEM
-- ============================================================================

CREATE TABLE IF NOT EXISTS notifications (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    notification_type VARCHAR(50) NOT NULL, -- 'assignment_due', 'vm_ready', 'grade_posted', 'alert'
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    related_type VARCHAR(50), -- 'assignment', 'vm', 'grade'
    related_id INTEGER,
    is_read BOOLEAN DEFAULT FALSE,
    read_date TIMESTAMP,
    created_date TIMESTAMP DEFAULT NOW(),
    expires_date TIMESTAMP -- Auto-delete old notifications
);

CREATE INDEX idx_notifications_user ON notifications(user_id, is_read, created_date DESC);
CREATE INDEX idx_notifications_type ON notifications(notification_type, created_date DESC);

-- ============================================================================
-- RATE LIMITING
-- ============================================================================

CREATE TABLE IF NOT EXISTS rate_limits (
    id SERIAL PRIMARY KEY,
    identifier VARCHAR(255) NOT NULL, -- IP address or user ID
    endpoint VARCHAR(255) NOT NULL,
    request_count INTEGER DEFAULT 1,
    window_start TIMESTAMP DEFAULT NOW(),
    UNIQUE(identifier, endpoint)
);

CREATE INDEX idx_rate_limits_window ON rate_limits(identifier, endpoint, window_start);

-- ============================================================================
-- API KEYS (for integrations)
-- ============================================================================

CREATE TABLE IF NOT EXISTS api_keys (
    id SERIAL PRIMARY KEY,
    key_hash VARCHAR(255) NOT NULL UNIQUE,
    key_prefix VARCHAR(20) NOT NULL, -- First few chars for identification
    name VARCHAR(255) NOT NULL,
    description TEXT,
    created_by INTEGER NOT NULL REFERENCES users(id),
    created_date TIMESTAMP DEFAULT NOW(),
    last_used_date TIMESTAMP,
    expires_date TIMESTAMP,
    is_active BOOLEAN DEFAULT TRUE,
    permissions JSONB, -- List of allowed endpoints/actions
    rate_limit INTEGER DEFAULT 1000 -- Requests per hour
);

CREATE INDEX idx_api_keys_active ON api_keys(is_active, key_hash);

-- ============================================================================
-- SYSTEM SETTINGS
-- ============================================================================

CREATE TABLE IF NOT EXISTS system_settings (
    id SERIAL PRIMARY KEY,
    setting_key VARCHAR(100) NOT NULL UNIQUE,
    setting_value JSONB NOT NULL,
    description TEXT,
    category VARCHAR(50), -- 'security', 'monitoring', 'notifications'
    is_public BOOLEAN DEFAULT FALSE, -- Can non-admin users see this?
    updated_by INTEGER REFERENCES users(id),
    updated_date TIMESTAMP DEFAULT NOW()
);

-- Insert default settings
INSERT INTO system_settings (setting_key, setting_value, description, category, is_public) VALUES
('session_timeout_minutes', '480', 'Session timeout in minutes (8 hours)', 'security', false),
('max_login_attempts', '5', 'Maximum failed login attempts before lockout', 'security', false),
('lockout_duration_minutes', '30', 'Account lockout duration after max failed attempts', 'security', false),
('password_min_length', '8', 'Minimum password length', 'security', true),
('require_password_complexity', 'true', 'Require mixed case, numbers, and symbols', 'security', true),
('enable_2fa', 'false', 'Enable two-factor authentication', 'security', true),
('alert_email_enabled', 'true', 'Send email alerts', 'monitoring', false),
('metric_retention_days', '90', 'Days to retain metrics data', 'monitoring', false),
('audit_log_retention_days', '365', 'Days to retain audit logs', 'security', false)
ON CONFLICT (setting_key) DO NOTHING;

-- ============================================================================
-- VIEWS FOR REPORTING
-- ============================================================================

-- Course statistics view
CREATE OR REPLACE VIEW course_statistics AS
SELECT
    c.id AS course_id,
    c.course_name,
    c.semester,
    c.year,
    COUNT(DISTINCT e.student_id) AS total_students,
    COUNT(DISTINCT env.id) AS total_vms,
    COUNT(DISTINCT a.id) AS total_assignments,
    COUNT(DISTINCT CASE WHEN env.status = 'STARTED' THEN env.id END) AS running_vms,
    AVG(CASE WHEN g.percentage IS NOT NULL THEN g.percentage END) AS average_grade
FROM courses c
LEFT JOIN enrollments e ON c.id = e.course_id AND e.is_active = true
LEFT JOIN environments env ON c.id = env.course_id
LEFT JOIN assignments a ON c.id = a.course_id AND a.is_published = true
LEFT JOIN submissions s ON a.id = s.assignment_id
LEFT JOIN grades g ON s.id = g.submission_id
GROUP BY c.id, c.course_name, c.semester, c.year;

-- Student performance view
CREATE OR REPLACE VIEW student_performance AS
SELECT
    u.id AS student_id,
    u.username,
    u.email,
    c.id AS course_id,
    c.course_name,
    COUNT(DISTINCT s.id) AS assignments_submitted,
    COUNT(DISTINCT a.id) AS total_assignments,
    AVG(g.percentage) AS average_grade,
    MAX(s.submitted_date) AS last_submission_date
FROM users u
JOIN enrollments e ON u.id = e.student_id AND e.is_active = true
JOIN courses c ON e.course_id = c.id
LEFT JOIN assignments a ON c.id = a.course_id AND a.is_published = true
LEFT JOIN submissions s ON a.id = s.assignment_id AND u.id = s.student_id
LEFT JOIN grades g ON s.id = g.submission_id
WHERE u.role = 'STUDENT'
GROUP BY u.id, u.username, u.email, c.id, c.course_name;

-- Active alerts view
CREATE OR REPLACE VIEW active_alerts AS
SELECT
    a.id,
    a.severity,
    a.message,
    a.entity_type,
    a.entity_id,
    a.triggered_date,
    a.is_acknowledged,
    ar.name AS rule_name,
    u.username AS acknowledged_by_username
FROM alerts a
LEFT JOIN alert_rules ar ON a.rule_id = ar.id
LEFT JOIN users u ON a.acknowledged_by = u.id
WHERE a.status = 'active' OR (a.status = 'acknowledged' AND a.resolved_date IS NULL)
ORDER BY
    CASE a.severity
        WHEN 'critical' THEN 1
        WHEN 'warning' THEN 2
        ELSE 3
    END,
    a.triggered_date DESC;

COMMENT ON TABLE assignments IS 'Lab assignments created by instructors';
COMMENT ON TABLE assignment_tasks IS 'Individual tasks within an assignment';
COMMENT ON TABLE submissions IS 'Student assignment submissions';
COMMENT ON TABLE grades IS 'Grades for submitted assignments';
COMMENT ON TABLE metrics IS 'System and resource metrics for monitoring';
COMMENT ON TABLE alert_rules IS 'Rules for triggering alerts';
COMMENT ON TABLE alerts IS 'Triggered alerts based on rules';
COMMENT ON TABLE audit_logs IS 'Audit trail of all user actions';
COMMENT ON TABLE vm_snapshots IS 'VM snapshots created by instructors';
COMMENT ON TABLE student_activity IS 'Detailed student activity tracking';
COMMENT ON TABLE notifications IS 'User notifications';
COMMENT ON TABLE rate_limits IS 'Rate limiting tracking';
COMMENT ON TABLE api_keys IS 'API keys for third-party integrations';
COMMENT ON TABLE system_settings IS 'Global system configuration';
