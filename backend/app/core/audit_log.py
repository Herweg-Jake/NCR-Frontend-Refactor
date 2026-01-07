"""
Audit Logging System
Logs security-relevant events for compliance and forensics
"""

import json
import logging
from datetime import datetime
from enum import Enum
from typing import Optional, Any
from fastapi import Request
from app.config import settings

# Configure audit logger
audit_logger = logging.getLogger("ncr.audit")
audit_logger.setLevel(logging.INFO)

# Create file handler for audit logs
if not audit_logger.handlers:
    handler = logging.FileHandler("audit.log")
    handler.setLevel(logging.INFO)
    formatter = logging.Formatter(
        "%(asctime)s - %(levelname)s - %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S"
    )
    handler.setFormatter(formatter)
    audit_logger.addHandler(handler)

    # Also log to console in development
    if settings.ENVIRONMENT.lower() in ("development", "local"):
        console_handler = logging.StreamHandler()
        console_handler.setLevel(logging.INFO)
        console_handler.setFormatter(formatter)
        audit_logger.addHandler(console_handler)


class AuditEventType(str, Enum):
    """Types of security-relevant events"""
    # Authentication events
    LOGIN_SUCCESS = "LOGIN_SUCCESS"
    LOGIN_FAILURE = "LOGIN_FAILURE"
    LOGOUT = "LOGOUT"
    TOKEN_REFRESH = "TOKEN_REFRESH"
    ACCOUNT_LOCKED = "ACCOUNT_LOCKED"
    PASSWORD_CHANGE = "PASSWORD_CHANGE"

    # Authorization events
    ACCESS_DENIED = "ACCESS_DENIED"
    PRIVILEGE_ESCALATION = "PRIVILEGE_ESCALATION"
    ROLE_CHANGE = "ROLE_CHANGE"

    # Data access events
    DATA_ACCESS = "DATA_ACCESS"
    DATA_CREATE = "DATA_CREATE"
    DATA_UPDATE = "DATA_UPDATE"
    DATA_DELETE = "DATA_DELETE"
    DATA_EXPORT = "DATA_EXPORT"

    # VM operations
    VM_START = "VM_START"
    VM_STOP = "VM_STOP"
    VM_DELETE = "VM_DELETE"
    VM_ACCESS = "VM_ACCESS"
    VM_SNAPSHOT = "VM_SNAPSHOT"

    # Admin actions
    ADMIN_ACTION = "ADMIN_ACTION"
    CONFIG_CHANGE = "CONFIG_CHANGE"
    USER_CREATE = "USER_CREATE"
    USER_DELETE = "USER_DELETE"

    # Security events
    RATE_LIMIT_HIT = "RATE_LIMIT_HIT"
    CSRF_FAILURE = "CSRF_FAILURE"
    SUSPICIOUS_ACTIVITY = "SUSPICIOUS_ACTIVITY"


class AuditLog:
    """Centralized audit logging"""

    @staticmethod
    def _get_client_info(request: Optional[Request]) -> dict:
        """Extract client information from request"""
        if not request:
            return {}

        client_ip = request.client.host if request.client else "unknown"

        # Check for forwarded IP (if behind proxy)
        forwarded_for = request.headers.get("X-Forwarded-For")
        if forwarded_for:
            client_ip = forwarded_for.split(",")[0].strip()

        return {
            "ip": client_ip,
            "user_agent": request.headers.get("User-Agent", "unknown"),
            "path": str(request.url.path),
            "method": request.method,
        }

    @staticmethod
    def log(
        event_type: AuditEventType,
        username: Optional[str] = None,
        user_id: Optional[int] = None,
        request: Optional[Request] = None,
        resource_type: Optional[str] = None,
        resource_id: Optional[str] = None,
        action: Optional[str] = None,
        details: Optional[dict] = None,
        severity: str = "INFO",
        success: bool = True
    ) -> None:
        """
        Log an audit event.

        Args:
            event_type: Type of event from AuditEventType enum
            username: Username of the actor
            user_id: User ID of the actor
            request: FastAPI request object for client info
            resource_type: Type of resource affected (e.g., "vm", "user", "course")
            resource_id: ID of the affected resource
            action: Specific action performed
            details: Additional context as dict
            severity: Log level (INFO, WARNING, ERROR, CRITICAL)
            success: Whether the action succeeded
        """
        client_info = AuditLog._get_client_info(request)

        log_entry = {
            "timestamp": datetime.utcnow().isoformat() + "Z",
            "event_type": event_type.value,
            "username": username,
            "user_id": user_id,
            "success": success,
            "client": client_info,
            "resource": {
                "type": resource_type,
                "id": resource_id,
            } if resource_type else None,
            "action": action,
            "details": details,
            "environment": settings.ENVIRONMENT,
        }

        # Remove None values for cleaner logs
        log_entry = {k: v for k, v in log_entry.items() if v is not None}

        log_message = json.dumps(log_entry)

        if severity == "CRITICAL":
            audit_logger.critical(log_message)
        elif severity == "ERROR":
            audit_logger.error(log_message)
        elif severity == "WARNING":
            audit_logger.warning(log_message)
        else:
            audit_logger.info(log_message)

    # Convenience methods for common events

    @staticmethod
    def login_success(username: str, user_id: int, request: Request) -> None:
        """Log successful login"""
        AuditLog.log(
            event_type=AuditEventType.LOGIN_SUCCESS,
            username=username,
            user_id=user_id,
            request=request,
            action="User logged in successfully"
        )

    @staticmethod
    def login_failure(username: str, request: Request, reason: str = None) -> None:
        """Log failed login attempt"""
        AuditLog.log(
            event_type=AuditEventType.LOGIN_FAILURE,
            username=username,
            request=request,
            success=False,
            severity="WARNING",
            details={"reason": reason} if reason else None
        )

    @staticmethod
    def account_locked(username: str, request: Request, attempts: int) -> None:
        """Log account lockout"""
        AuditLog.log(
            event_type=AuditEventType.ACCOUNT_LOCKED,
            username=username,
            request=request,
            success=False,
            severity="WARNING",
            details={"failed_attempts": attempts}
        )

    @staticmethod
    def logout(username: str, user_id: int, request: Request) -> None:
        """Log user logout"""
        AuditLog.log(
            event_type=AuditEventType.LOGOUT,
            username=username,
            user_id=user_id,
            request=request
        )

    @staticmethod
    def access_denied(
        username: str,
        request: Request,
        resource_type: str,
        resource_id: str = None,
        reason: str = None
    ) -> None:
        """Log access denied event"""
        AuditLog.log(
            event_type=AuditEventType.ACCESS_DENIED,
            username=username,
            request=request,
            resource_type=resource_type,
            resource_id=resource_id,
            success=False,
            severity="WARNING",
            details={"reason": reason} if reason else None
        )

    @staticmethod
    def vm_operation(
        username: str,
        user_id: int,
        request: Request,
        operation: str,
        vm_id: str,
        success: bool = True,
        details: dict = None
    ) -> None:
        """Log VM operation"""
        event_map = {
            "start": AuditEventType.VM_START,
            "stop": AuditEventType.VM_STOP,
            "delete": AuditEventType.VM_DELETE,
            "access": AuditEventType.VM_ACCESS,
            "snapshot": AuditEventType.VM_SNAPSHOT,
        }
        event_type = event_map.get(operation.lower(), AuditEventType.VM_ACCESS)

        AuditLog.log(
            event_type=event_type,
            username=username,
            user_id=user_id,
            request=request,
            resource_type="vm",
            resource_id=vm_id,
            action=f"VM {operation}",
            success=success,
            details=details,
            severity="INFO" if success else "WARNING"
        )

    @staticmethod
    def admin_action(
        username: str,
        user_id: int,
        request: Request,
        action: str,
        resource_type: str = None,
        resource_id: str = None,
        details: dict = None
    ) -> None:
        """Log administrative action"""
        AuditLog.log(
            event_type=AuditEventType.ADMIN_ACTION,
            username=username,
            user_id=user_id,
            request=request,
            resource_type=resource_type,
            resource_id=resource_id,
            action=action,
            details=details,
            severity="INFO"
        )

    @staticmethod
    def rate_limit_hit(request: Request, username: str = None) -> None:
        """Log rate limit hit"""
        AuditLog.log(
            event_type=AuditEventType.RATE_LIMIT_HIT,
            username=username,
            request=request,
            success=False,
            severity="WARNING"
        )

    @staticmethod
    def suspicious_activity(
        request: Request,
        username: str = None,
        description: str = None,
        details: dict = None
    ) -> None:
        """Log suspicious activity"""
        AuditLog.log(
            event_type=AuditEventType.SUSPICIOUS_ACTIVITY,
            username=username,
            request=request,
            success=False,
            severity="ERROR",
            action=description,
            details=details
        )
