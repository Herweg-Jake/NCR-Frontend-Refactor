from sqlalchemy import Column, Integer, String, Boolean, DateTime, ForeignKey, Table, Enum, Text, Numeric, TIMESTAMP, Index
from sqlalchemy.dialects.postgresql import JSONB, INET
from sqlalchemy.orm import relationship, declarative_base
from sqlalchemy.sql import func
import enum
from datetime import datetime

Base = declarative_base()


# ============================================================================
# PERFORMANCE INDEXES - Create composite and covering indexes
# ============================================================================
# These indexes optimize common query patterns in the application

class UserRole(str, enum.Enum):
    """User role enum - values must match database exactly"""
    STUDENT = "STUDENT"
    ADMIN = "ADMIN"
    INSTRUCTOR = "INSTRUCTOR"

class EnvironmentStatus(str, enum.Enum):
    """Environment status enum - values must match database exactly"""
    UNDEFINED = "UNDEFINED"
    STARTED = "STARTED"
    STOPPED = "STOPPED"
    DELETED = "DELETED"
    ERROR = "ERROR"

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String, unique=True, nullable=False)
    password = Column(String, nullable=False)
    first_name = Column(String, nullable=False)
    last_name = Column(String, nullable=False)
    email = Column(String, unique=True, nullable=False)
    role = Column(Enum(UserRole, native_enum=False, length=20), nullable=False)
    created_date = Column(DateTime, default=func.now())
    is_active = Column(Boolean, default=True)
    
    instructor_courses = relationship("Course", back_populates="instructor")
    enrollments = relationship("Enrollment", back_populates="student", cascade="all, delete-orphan")
    environments = relationship("Environment", back_populates="student", cascade="all, delete-orphan")

class Course(Base):
    __tablename__ = "courses"

    id = Column(Integer, primary_key=True, index=True)
    course_name = Column(String, nullable=False)
    instructor_id = Column(Integer, ForeignKey("users.id"))
    semester = Column(String, nullable=False)
    year = Column(Integer, nullable=False)
    created_date = Column(DateTime, default=func.now())
    is_active = Column(Boolean, default=True)

    instructor = relationship("User", back_populates="instructor_courses")
    enrollments = relationship("Enrollment", back_populates="course", cascade="all, delete-orphan")
    environments = relationship("Environment", back_populates="course")

class Enrollment(Base):
    __tablename__ = "enrollments"
    __table_args__ = (
        # Composite index for common query: find student's active enrollments
        Index('ix_enrollments_student_active', 'student_id', 'is_active'),
        # Composite index for finding course's active students
        Index('ix_enrollments_course_active', 'course_id', 'is_active'),
        # Unique constraint: student can only enroll once per course
        Index('ix_enrollments_student_course_unique', 'student_id', 'course_id', unique=True),
    )

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("users.id"), index=True)
    course_id = Column(Integer, ForeignKey("courses.id"), index=True)
    enrollment_date = Column(DateTime, default=func.now())
    is_active = Column(Boolean, default=True)

    student = relationship("User", back_populates="enrollments")
    course = relationship("Course", back_populates="enrollments")

class Environment(Base):
    __tablename__ = "environments"
    __table_args__ = (
        # Composite index for finding student's environments by course
        Index('ix_environments_student_course', 'student_id', 'course_id'),
        # Index for VM status filtering (monitoring running VMs)
        Index('ix_environments_status', 'status'),
        # Index for node-based queries (finding VMs on a specific node)
        Index('ix_environments_node', 'node'),
        # Composite index for VM lookup by vmid and node
        Index('ix_environments_vmid_node', 'vmid', 'node'),
    )

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    course_id = Column(Integer, ForeignKey("courses.id"), nullable=False, index=True)
    instance_name = Column(String, nullable=False)
    status = Column(Enum(EnvironmentStatus, native_enum=False, length=20), default=EnvironmentStatus.UNDEFINED, nullable=False)
    vm_type = Column(String, nullable=False)  # can be a container or VM
    ip_address = Column(String)
    vmid = Column(Integer, nullable=False)
    node = Column(String, nullable=True)  # to store what node the vm is on
    created_date = Column(DateTime, default=func.now())
    last_accessed = Column(DateTime, default=func.now())

    # Console connection configuration for multi-protocol support (SSH, VNC, RDP)
    connection_type = Column(String(20), default='vnc')  # ssh, vnc, rdp
    ssh_port = Column(Integer, default=22)
    ssh_username = Column(String(100))
    ssh_password = Column(String(255))
    rdp_port = Column(Integer, default=3389)
    vnc_port = Column(Integer, default=5900)

    student = relationship("User", back_populates="environments")
    course = relationship("Course", back_populates="environments")


# ============================================================================
# PHASE 2 MODELS - Assignments and Grading
# ============================================================================

class Assignment(Base):
    __tablename__ = "assignments"

    id = Column(Integer, primary_key=True, index=True)
    course_id = Column(Integer, ForeignKey("courses.id", ondelete="CASCADE"), nullable=False)
    title = Column(String(255), nullable=False)
    description = Column(Text)
    instructions = Column(Text)
    due_date = Column(DateTime)
    max_points = Column(Integer, default=100)
    created_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_date = Column(DateTime, default=func.now())
    updated_date = Column(DateTime, default=func.now(), onupdate=func.now())
    is_published = Column(Boolean, default=False)
    allow_late_submission = Column(Boolean, default=False)
    late_penalty_percent = Column(Integer, default=0)

    # Relationships
    course = relationship("Course")
    creator = relationship("User", foreign_keys=[created_by])
    tasks = relationship("AssignmentTask", back_populates="assignment", cascade="all, delete-orphan")
    submissions = relationship("Submission", back_populates="assignment", cascade="all, delete-orphan")


class AssignmentTask(Base):
    __tablename__ = "assignment_tasks"

    id = Column(Integer, primary_key=True, index=True)
    assignment_id = Column(Integer, ForeignKey("assignments.id", ondelete="CASCADE"), nullable=False)
    task_order = Column(Integer, nullable=False)
    title = Column(String(255), nullable=False)
    description = Column(Text)
    points = Column(Integer, default=0)
    is_required = Column(Boolean, default=True)
    validation_script = Column(Text)
    created_date = Column(DateTime, default=func.now())

    # Relationships
    assignment = relationship("Assignment", back_populates="tasks")


class Submission(Base):
    __tablename__ = "submissions"
    __table_args__ = (
        # Composite index for finding student's submissions for an assignment
        Index('ix_submissions_assignment_student', 'assignment_id', 'student_id'),
        # Index for status filtering (grading queue)
        Index('ix_submissions_status', 'status'),
        # Unique constraint: one submission per student per assignment
        Index('ix_submissions_assignment_student_unique', 'assignment_id', 'student_id', unique=True),
    )

    id = Column(Integer, primary_key=True, index=True)
    assignment_id = Column(Integer, ForeignKey("assignments.id", ondelete="CASCADE"), nullable=False, index=True)
    student_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    submitted_date = Column(DateTime, default=func.now())
    submission_data = Column(JSONB)
    files_uploaded = Column(JSONB)
    is_late = Column(Boolean, default=False)
    status = Column(String(20), default='submitted')  # submitted, graded, returned

    # Relationships
    assignment = relationship("Assignment", back_populates="submissions")
    student = relationship("User")
    grade = relationship("Grade", back_populates="submission", uselist=False, cascade="all, delete-orphan")


class Grade(Base):
    __tablename__ = "grades"

    id = Column(Integer, primary_key=True, index=True)
    submission_id = Column(Integer, ForeignKey("submissions.id", ondelete="CASCADE"), nullable=False, unique=True)
    graded_by = Column(Integer, ForeignKey("users.id"))
    points_earned = Column(Numeric(5, 2), nullable=False)
    max_points = Column(Integer, nullable=False)
    # percentage is calculated in database as generated column
    feedback = Column(Text)
    graded_date = Column(DateTime, default=func.now())
    is_auto_graded = Column(Boolean, default=False)

    # Relationships
    submission = relationship("Submission", back_populates="grade")
    grader = relationship("User")

    @property
    def percentage(self):
        """Calculate percentage grade"""
        if self.max_points > 0:
            return (float(self.points_earned) / self.max_points) * 100
        return 0.0


# ============================================================================
# PHASE 2 MODELS - Monitoring and Alerting
# ============================================================================

class Metric(Base):
    __tablename__ = "metrics"

    id = Column(Integer, primary_key=True, index=True)
    metric_type = Column(String(50), nullable=False)  # vm_status, api_response, resource_usage, user_activity
    entity_id = Column(Integer)
    entity_type = Column(String(50))  # vm, user, course, system
    metric_name = Column(String(100), nullable=False)
    metric_value = Column(Numeric)
    metric_unit = Column(String(20))  # percent, bytes, seconds, count
    metric_metadata = Column(JSONB)  # Renamed from 'metadata' (reserved in SQLAlchemy)
    timestamp = Column(DateTime, default=func.now(), index=True)


class AlertRule(Base):
    __tablename__ = "alert_rules"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(255), nullable=False)
    description = Column(Text)
    metric_type = Column(String(50), nullable=False)
    metric_name = Column(String(100))
    condition = Column(String(255), nullable=False)  # e.g., 'value > 90'
    threshold = Column(Numeric)
    severity = Column(String(20), default='warning')  # info, warning, critical
    notification_channels = Column(JSONB)  # ['email', 'webhook', 'dashboard']
    notification_config = Column(JSONB)
    is_active = Column(Boolean, default=True)
    cooldown_minutes = Column(Integer, default=60)
    created_by = Column(Integer, ForeignKey("users.id"))
    created_date = Column(DateTime, default=func.now())
    updated_date = Column(DateTime, default=func.now(), onupdate=func.now())

    # Relationships
    creator = relationship("User")
    alerts = relationship("Alert", back_populates="rule")


class Alert(Base):
    __tablename__ = "alerts"
    __table_args__ = (
        # Index for finding active alerts by status
        Index('ix_alerts_status', 'status'),
        # Index for severity-based filtering (critical alerts first)
        Index('ix_alerts_severity_status', 'severity', 'status'),
        # Index for triggered date range queries
        Index('ix_alerts_triggered_date', 'triggered_date'),
    )

    id = Column(Integer, primary_key=True, index=True)
    rule_id = Column(Integer, ForeignKey("alert_rules.id", ondelete="SET NULL"))
    entity_id = Column(Integer)
    entity_type = Column(String(50))
    severity = Column(String(20), nullable=False)
    message = Column(Text, nullable=False)
    details = Column(JSONB)
    triggered_date = Column(DateTime, default=func.now())
    resolved_date = Column(DateTime)
    is_acknowledged = Column(Boolean, default=False)
    acknowledged_by = Column(Integer, ForeignKey("users.id"))
    acknowledged_date = Column(DateTime)
    status = Column(String(20), default='active')  # active, acknowledged, resolved

    # Relationships
    rule = relationship("AlertRule", back_populates="alerts")
    acknowledger = relationship("User")


# ============================================================================
# PHASE 2 MODELS - Audit Logging
# ============================================================================

class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"))
    username = Column(String(255))  # Denormalized for historical record
    action = Column(String(100), nullable=False)
    resource_type = Column(String(50))
    resource_id = Column(Integer)
    resource_name = Column(String(255))
    details = Column(JSONB)
    ip_address = Column(INET)
    user_agent = Column(Text)
    success = Column(Boolean, default=True)
    error_message = Column(Text)
    timestamp = Column(DateTime, default=func.now(), index=True)

    # Relationships
    user = relationship("User")


# ============================================================================
# PHASE 2 MODELS - Additional Features
# ============================================================================

class VMSnapshot(Base):
    __tablename__ = "vm_snapshots"

    id = Column(Integer, primary_key=True, index=True)
    environment_id = Column(Integer, ForeignKey("environments.id", ondelete="CASCADE"), nullable=False)
    snapshot_name = Column(String(255), nullable=False)
    description = Column(Text)
    proxmox_snapshot_name = Column(String(255))
    created_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_date = Column(DateTime, default=func.now())
    size_bytes = Column(Integer)
    is_automatic = Column(Boolean, default=False)
    retention_days = Column(Integer)

    # Relationships
    environment = relationship("Environment")
    creator = relationship("User")


class StudentActivity(Base):
    __tablename__ = "student_activity"

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    course_id = Column(Integer, ForeignKey("courses.id", ondelete="CASCADE"), nullable=False)
    environment_id = Column(Integer, ForeignKey("environments.id", ondelete="CASCADE"))
    activity_type = Column(String(50), nullable=False)  # vm_start, vm_stop, console_access, assignment_submit
    activity_data = Column(JSONB)
    duration_seconds = Column(Integer)
    timestamp = Column(DateTime, default=func.now(), index=True)

    # Relationships
    student = relationship("User")
    course = relationship("Course")
    environment = relationship("Environment")


class Notification(Base):
    __tablename__ = "notifications"
    __table_args__ = (
        # Composite index for user's unread notifications (notification bell query)
        Index('ix_notifications_user_unread', 'user_id', 'is_read'),
        # Index for chronological ordering
        Index('ix_notifications_created', 'created_date'),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    notification_type = Column(String(50), nullable=False)  # assignment_due, vm_ready, grade_posted, alert
    title = Column(String(255), nullable=False)
    message = Column(Text, nullable=False)
    related_type = Column(String(50))  # assignment, vm, grade
    related_id = Column(Integer)
    is_read = Column(Boolean, default=False)
    read_date = Column(DateTime)
    created_date = Column(DateTime, default=func.now())
    expires_date = Column(DateTime)

    # Relationships
    user = relationship("User")


class RateLimit(Base):
    __tablename__ = "rate_limits"

    id = Column(Integer, primary_key=True, index=True)
    identifier = Column(String(255), nullable=False)  # IP address or user ID
    endpoint = Column(String(255), nullable=False)
    request_count = Column(Integer, default=1)
    window_start = Column(DateTime, default=func.now())


class APIKey(Base):
    __tablename__ = "api_keys"

    id = Column(Integer, primary_key=True, index=True)
    key_hash = Column(String(255), nullable=False, unique=True)
    key_prefix = Column(String(20), nullable=False)
    name = Column(String(255), nullable=False)
    description = Column(Text)
    created_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_date = Column(DateTime, default=func.now())
    last_used_date = Column(DateTime)
    expires_date = Column(DateTime)
    is_active = Column(Boolean, default=True)
    permissions = Column(JSONB)
    rate_limit = Column(Integer, default=1000)

    # Relationships
    creator = relationship("User")


class SystemSetting(Base):
    __tablename__ = "system_settings"

    id = Column(Integer, primary_key=True, index=True)
    setting_key = Column(String(100), nullable=False, unique=True)
    setting_value = Column(JSONB, nullable=False)
    description = Column(Text)
    category = Column(String(50))  # security, monitoring, notifications
    is_public = Column(Boolean, default=False)
    updated_by = Column(Integer, ForeignKey("users.id"))
    updated_date = Column(DateTime, default=func.now(), onupdate=func.now())

    # Relationships
    updater = relationship("User")


# ============================================================================
# EMAIL NOTIFICATION SYSTEM
# ============================================================================

class EmailPreference(Base):
    """User email notification preferences"""
    __tablename__ = "email_preferences"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True)

    # Notification type preferences (True = send email)
    assignment_created = Column(Boolean, default=True)
    assignment_due_reminder = Column(Boolean, default=True)
    assignment_graded = Column(Boolean, default=True)
    submission_received = Column(Boolean, default=True)  # For instructors
    vm_ready = Column(Boolean, default=True)
    vm_error = Column(Boolean, default=True)
    system_alerts = Column(Boolean, default=True)
    weekly_summary = Column(Boolean, default=False)

    # Reminder timing preferences
    due_reminder_hours = Column(Integer, default=24)  # Hours before due date

    # Email digest preferences
    digest_enabled = Column(Boolean, default=False)
    digest_frequency = Column(String(20), default='daily')  # immediate, daily, weekly

    # Global email opt-out
    email_enabled = Column(Boolean, default=True)

    created_date = Column(DateTime, default=func.now())
    updated_date = Column(DateTime, default=func.now(), onupdate=func.now())

    # Relationships
    user = relationship("User")


class EmailQueueStatus(str, enum.Enum):
    """Email queue status enum"""
    PENDING = "pending"
    SENDING = "sending"
    SENT = "sent"
    FAILED = "failed"
    CANCELLED = "cancelled"


class EmailQueue(Base):
    """Email queue for async processing with retry logic"""
    __tablename__ = "email_queue"
    __table_args__ = (
        # Index for processing pending emails
        Index('ix_email_queue_status_scheduled', 'status', 'scheduled_at'),
        # Index for cleanup of old sent emails
        Index('ix_email_queue_sent_date', 'sent_at'),
    )

    id = Column(Integer, primary_key=True, index=True)
    recipient_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"))
    recipient_email = Column(String(255), nullable=False)
    recipient_name = Column(String(255))

    # Email content
    subject = Column(String(500), nullable=False)
    body_html = Column(Text)
    body_text = Column(Text)

    # Email type for tracking
    email_type = Column(String(50), nullable=False)  # assignment_due, grade_posted, etc.
    related_type = Column(String(50))  # assignment, submission, vm
    related_id = Column(Integer)

    # Status tracking
    status = Column(Enum(EmailQueueStatus, native_enum=False, length=20), default=EmailQueueStatus.PENDING)

    # Scheduling
    scheduled_at = Column(DateTime, default=func.now())

    # Retry logic
    retry_count = Column(Integer, default=0)
    max_retries = Column(Integer, default=3)
    last_error = Column(Text)

    # Timestamps
    created_at = Column(DateTime, default=func.now())
    sent_at = Column(DateTime)

    # Priority (lower = higher priority)
    priority = Column(Integer, default=5)

    # Relationships
    recipient = relationship("User")


class EmailTemplate(Base):
    """Customizable email templates"""
    __tablename__ = "email_templates"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False, unique=True)
    description = Column(Text)
    email_type = Column(String(50), nullable=False)  # assignment_due, grade_posted, etc.

    # Template content (supports Jinja2 variables)
    subject_template = Column(String(500), nullable=False)
    body_html_template = Column(Text, nullable=False)
    body_text_template = Column(Text)

    # Template variables documentation
    available_variables = Column(JSONB)  # List of variables that can be used

    is_active = Column(Boolean, default=True)
    is_system = Column(Boolean, default=False)  # System templates can't be deleted

    created_by = Column(Integer, ForeignKey("users.id"))
    created_date = Column(DateTime, default=func.now())
    updated_date = Column(DateTime, default=func.now(), onupdate=func.now())

    # Relationships
    creator = relationship("User")


# ============================================================================
# FILE STORAGE SYSTEM
# ============================================================================

class FileStorageStatus(str, enum.Enum):
    """File storage status enum"""
    PENDING = "pending"       # Upload in progress
    UPLOADED = "uploaded"     # Successfully uploaded
    SCANNING = "scanning"     # Being scanned for viruses
    CLEAN = "clean"           # Passed virus scan
    INFECTED = "infected"     # Failed virus scan
    DELETED = "deleted"       # Soft deleted
    ERROR = "error"           # Upload/processing error


class StoredFile(Base):
    """Track all uploaded files in the system"""
    __tablename__ = "stored_files"
    __table_args__ = (
        # Index for finding files by uploader
        Index('ix_stored_files_uploader', 'uploaded_by'),
        # Index for finding files by status
        Index('ix_stored_files_status', 'status'),
        # Index for finding files by entity (submission, assignment, etc.)
        Index('ix_stored_files_entity', 'entity_type', 'entity_id'),
        # Index for cleanup of orphaned files
        Index('ix_stored_files_orphan', 'entity_type', 'is_orphan'),
    )

    id = Column(Integer, primary_key=True, index=True)

    # File identity - unique key used for storage
    file_key = Column(String(500), nullable=False, unique=True)  # UUID-based path/key

    # Original file info
    original_filename = Column(String(255), nullable=False)
    file_extension = Column(String(50))  # e.g., ".pdf", ".py"
    mime_type = Column(String(100))
    file_size = Column(Integer, nullable=False)  # Size in bytes
    file_hash = Column(String(64))  # SHA-256 hash for deduplication/integrity

    # Storage info
    storage_type = Column(String(20), default='local')  # 'local' or 's3'
    storage_path = Column(String(1000))  # Full local path or S3 key
    bucket_name = Column(String(255))  # S3 bucket if applicable

    # Entity association (what this file is attached to)
    entity_type = Column(String(50))  # 'submission', 'assignment', 'course_material'
    entity_id = Column(Integer)
    is_orphan = Column(Boolean, default=False)  # True if entity deleted but file remains

    # Upload info
    uploaded_by = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"))
    uploaded_at = Column(DateTime, default=func.now())
    upload_ip = Column(INET)

    # Status tracking
    status = Column(Enum(FileStorageStatus, native_enum=False, length=20),
                   default=FileStorageStatus.PENDING)
    status_message = Column(Text)  # Error message or scan result

    # Virus scanning
    virus_scanned_at = Column(DateTime)
    virus_scan_result = Column(Text)

    # Access tracking
    download_count = Column(Integer, default=0)
    last_accessed_at = Column(DateTime)

    # Soft delete
    is_deleted = Column(Boolean, default=False)
    deleted_at = Column(DateTime)
    deleted_by = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"))

    # Metadata
    file_metadata = Column(JSONB)  # Additional file metadata

    # Relationships
    uploader = relationship("User", foreign_keys=[uploaded_by])
    deleter = relationship("User", foreign_keys=[deleted_by])


# ============================================================================
# WEBHOOK INTEGRATION SYSTEM
# ============================================================================

class WebhookEventType(str, enum.Enum):
    """Webhook event types"""
    # Assignment events
    ASSIGNMENT_CREATED = "assignment.created"
    ASSIGNMENT_UPDATED = "assignment.updated"
    ASSIGNMENT_DELETED = "assignment.deleted"
    ASSIGNMENT_PUBLISHED = "assignment.published"

    # Submission events
    SUBMISSION_CREATED = "submission.created"
    SUBMISSION_UPDATED = "submission.updated"

    # Grade events
    GRADE_POSTED = "grade.posted"
    GRADE_UPDATED = "grade.updated"

    # VM events
    VM_STARTED = "vm.started"
    VM_STOPPED = "vm.stopped"
    VM_CREATED = "vm.created"
    VM_DELETED = "vm.deleted"

    # User events
    USER_CREATED = "user.created"
    USER_UPDATED = "user.updated"
    USER_ENROLLED = "user.enrolled"
    USER_UNENROLLED = "user.unenrolled"

    # Course events
    COURSE_CREATED = "course.created"
    COURSE_UPDATED = "course.updated"

    # Alert events
    ALERT_TRIGGERED = "alert.triggered"
    ALERT_RESOLVED = "alert.resolved"


class WebhookDeliveryStatus(str, enum.Enum):
    """Webhook delivery status"""
    PENDING = "pending"
    SENDING = "sending"
    SUCCESS = "success"
    FAILED = "failed"
    RETRYING = "retrying"


class WebhookEndpoint(Base):
    """Webhook endpoint configuration"""
    __tablename__ = "webhook_endpoints"
    __table_args__ = (
        # Index for finding active webhooks
        Index('ix_webhook_endpoints_active', 'is_active'),
        # Index for finding webhooks by owner
        Index('ix_webhook_endpoints_owner', 'created_by'),
    )

    id = Column(Integer, primary_key=True, index=True)

    # Endpoint configuration
    name = Column(String(255), nullable=False)
    description = Column(Text)
    url = Column(String(2000), nullable=False)

    # Authentication
    secret_key = Column(String(255))  # For HMAC signature
    auth_header = Column(String(255))  # Optional auth header name
    auth_token = Column(String(500))  # Optional bearer/API token

    # Event subscriptions (stored as JSON array)
    subscribed_events = Column(JSONB, nullable=False)  # List of WebhookEventType values

    # Filtering
    course_id = Column(Integer, ForeignKey("courses.id", ondelete="SET NULL"))  # Optional: only events for this course

    # Status
    is_active = Column(Boolean, default=True)

    # Retry configuration
    max_retries = Column(Integer, default=3)
    retry_delay_seconds = Column(Integer, default=60)  # Initial retry delay
    timeout_seconds = Column(Integer, default=30)

    # Headers (custom headers as JSON)
    custom_headers = Column(JSONB)

    # Ownership
    created_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_date = Column(DateTime, default=func.now())
    updated_date = Column(DateTime, default=func.now(), onupdate=func.now())

    # Stats
    total_deliveries = Column(Integer, default=0)
    successful_deliveries = Column(Integer, default=0)
    failed_deliveries = Column(Integer, default=0)
    last_delivery_at = Column(DateTime)
    last_success_at = Column(DateTime)
    last_failure_at = Column(DateTime)
    last_error = Column(Text)

    # Relationships
    creator = relationship("User")
    course = relationship("Course")
    deliveries = relationship("WebhookDelivery", back_populates="endpoint", cascade="all, delete-orphan")


class WebhookDelivery(Base):
    """Webhook delivery attempt log"""
    __tablename__ = "webhook_deliveries"
    __table_args__ = (
        # Index for finding pending deliveries
        Index('ix_webhook_deliveries_status', 'status'),
        # Index for finding deliveries by endpoint
        Index('ix_webhook_deliveries_endpoint', 'endpoint_id'),
        # Index for scheduled retries
        Index('ix_webhook_deliveries_scheduled', 'status', 'scheduled_at'),
        # Index for cleanup of old deliveries
        Index('ix_webhook_deliveries_created', 'created_at'),
    )

    id = Column(Integer, primary_key=True, index=True)
    endpoint_id = Column(Integer, ForeignKey("webhook_endpoints.id", ondelete="CASCADE"), nullable=False)

    # Event details
    event_type = Column(String(50), nullable=False)
    event_id = Column(String(100), nullable=False)  # Unique ID for this event
    payload = Column(JSONB, nullable=False)

    # Delivery status
    status = Column(Enum(WebhookDeliveryStatus, native_enum=False, length=20),
                   default=WebhookDeliveryStatus.PENDING)

    # Timing
    created_at = Column(DateTime, default=func.now())
    scheduled_at = Column(DateTime, default=func.now())  # When to attempt delivery
    started_at = Column(DateTime)
    completed_at = Column(DateTime)

    # Retry tracking
    attempt_count = Column(Integer, default=0)
    max_attempts = Column(Integer, default=4)  # 1 initial + 3 retries
    next_retry_at = Column(DateTime)

    # Response details
    response_status = Column(Integer)  # HTTP status code
    response_body = Column(Text)  # First 10KB of response
    response_time_ms = Column(Integer)  # Response time in milliseconds
    error_message = Column(Text)

    # Request details (for debugging)
    request_headers = Column(JSONB)
    request_signature = Column(String(255))

    # Relationships
    endpoint = relationship("WebhookEndpoint", back_populates="deliveries")