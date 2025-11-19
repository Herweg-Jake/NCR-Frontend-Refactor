"""
Audit Logging Utilities
Centralized audit logging for all user actions
"""

from sqlalchemy.orm import Session
from app.database.models import AuditLog
from datetime import datetime
from typing import Optional, Dict, Any
from fastapi import Request


async def log_action(
    db: Session,
    user_id: Optional[int],
    action: str,
    resource_type: Optional[str] = None,
    resource_id: Optional[int] = None,
    resource_name: Optional[str] = None,
    details: Optional[Dict[str, Any]] = None,
    ip_address: Optional[str] = None,
    user_agent: Optional[str] = None,
    success: bool = True,
    error_message: Optional[str] = None
):
    """
    Log a user action to the audit log

    Args:
        db: Database session
        user_id: ID of the user performing the action
        action: Action being performed (e.g., 'login', 'vm_start', 'assignment_create')
        resource_type: Type of resource being acted upon (e.g., 'vm', 'assignment', 'user')
        resource_id: ID of the resource
        resource_name: Name of the resource (for readability)
        details: Additional details about the action (JSON)
        ip_address: IP address of the user
        user_agent: User agent string
        success: Whether the action succeeded
        error_message: Error message if action failed
    """
    from app.database.models import User

    # Get username if user_id provided
    username = None
    if user_id:
        user = db.query(User).filter(User.id == user_id).first()
        if user:
            username = user.username

    audit_entry = AuditLog(
        user_id=user_id,
        username=username,
        action=action,
        resource_type=resource_type,
        resource_id=resource_id,
        resource_name=resource_name,
        details=details,
        ip_address=ip_address,
        user_agent=user_agent,
        success=success,
        error_message=error_message
    )

    db.add(audit_entry)
    try:
        db.commit()
    except Exception as e:
        db.rollback()
        # Log to stderr if we can't write to database
        import sys
        print(f"Failed to write audit log: {e}", file=sys.stderr)


async def log_action_from_request(
    db: Session,
    request: Request,
    user_id: Optional[int],
    action: str,
    resource_type: Optional[str] = None,
    resource_id: Optional[int] = None,
    resource_name: Optional[str] = None,
    details: Optional[Dict[str, Any]] = None,
    success: bool = True,
    error_message: Optional[str] = None
):
    """
    Log action with IP and user agent extracted from request
    """
    # Extract IP address (handle proxies)
    ip_address = None
    if hasattr(request, 'client') and request.client:
        ip_address = request.client.host

    # Get from X-Forwarded-For if behind proxy
    forwarded = request.headers.get('X-Forwarded-For')
    if forwarded:
        ip_address = forwarded.split(',')[0].strip()

    # Get user agent
    user_agent = request.headers.get('User-Agent')

    await log_action(
        db=db,
        user_id=user_id,
        action=action,
        resource_type=resource_type,
        resource_id=resource_id,
        resource_name=resource_name,
        details=details,
        ip_address=ip_address,
        user_agent=user_agent,
        success=success,
        error_message=error_message
    )


def get_audit_logs(
    db: Session,
    user_id: Optional[int] = None,
    action: Optional[str] = None,
    resource_type: Optional[str] = None,
    resource_id: Optional[int] = None,
    limit: int = 100,
    offset: int = 0
):
    """
    Query audit logs with filters
    """
    query = db.query(AuditLog)

    if user_id:
        query = query.filter(AuditLog.user_id == user_id)
    if action:
        query = query.filter(AuditLog.action == action)
    if resource_type:
        query = query.filter(AuditLog.resource_type == resource_type)
    if resource_id:
        query = query.filter(AuditLog.resource_id == resource_id)

    query = query.order_by(AuditLog.timestamp.desc())
    query = query.limit(limit).offset(offset)

    return query.all()


def export_audit_logs(
    db: Session,
    start_date: Optional[datetime] = None,
    end_date: Optional[datetime] = None,
    user_id: Optional[int] = None
):
    """
    Export audit logs for a date range
    Returns list of dicts suitable for CSV/JSON export
    """
    query = db.query(AuditLog)

    if start_date:
        query = query.filter(AuditLog.timestamp >= start_date)
    if end_date:
        query = query.filter(AuditLog.timestamp <= end_date)
    if user_id:
        query = query.filter(AuditLog.user_id == user_id)

    logs = query.order_by(AuditLog.timestamp).all()

    return [{
        'timestamp': log.timestamp.isoformat(),
        'user_id': log.user_id,
        'username': log.username,
        'action': log.action,
        'resource_type': log.resource_type,
        'resource_id': log.resource_id,
        'resource_name': log.resource_name,
        'ip_address': str(log.ip_address) if log.ip_address else None,
        'success': log.success,
        'error_message': log.error_message,
        'details': log.details
    } for log in logs]
