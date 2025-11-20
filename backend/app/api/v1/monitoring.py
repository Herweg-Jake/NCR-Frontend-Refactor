"""
Monitoring and Metrics API
System health, metrics collection, and alerting
"""

from fastapi import APIRouter, Depends, HTTPException, Request, Query
from sqlalchemy.orm import Session
from sqlalchemy import func, and_, or_
from typing import List, Optional
from datetime import datetime, timedelta
from pydantic import BaseModel, Field
import psutil
import os

from app.database import get_db
from app.database.models import User, UserRole, Metric, Alert, AlertRule, Environment, EnvironmentStatus
from app.core.csrf import verify_csrf_token
from app.core.redis_client import RedisCache
import jwt

router = APIRouter()

# ============================================================================
# Pydantic Models
# ============================================================================

class MetricCreate(BaseModel):
    metric_type: str
    entity_id: Optional[int] = None
    entity_type: Optional[str] = None
    metric_name: str
    metric_value: float
    metric_unit: Optional[str] = None
    metadata: dict = {}

class AlertRuleCreate(BaseModel):
    name: str
    description: Optional[str] = None
    metric_type: str
    metric_name: Optional[str] = None
    condition: str
    threshold: float
    severity: str = "warning"
    notification_channels: List[str] = []
    notification_config: dict = {}
    cooldown_minutes: int = 60

# ============================================================================
# Authentication
# ============================================================================

async def get_current_user(request: Request, db: Session) -> User:
    """Get current authenticated user"""
    token = request.cookies.get("access_token")
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")

    try:
        decoded_token = jwt.decode(token, options={"verify_signature": False})
        username = decoded_token.get("preferred_username")
        if not username:
            raise HTTPException(status_code=401, detail="Invalid token")

        user = db.query(User).filter(User.username == username).first()
        if not user:
            raise HTTPException(status_code=404, detail="User not found")
        return user
    except Exception as e:
        raise HTTPException(status_code=401, detail=f"Authentication error: {str(e)}")

def require_admin(user: User):
    """Ensure user is admin"""
    if user.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Admin access required")

# ============================================================================
# System Metrics
# ============================================================================

@router.get("/metrics/system")
async def get_system_metrics(
    request: Request,
    db: Session = Depends(get_db)
):
    """Get current system metrics (CPU, RAM, disk)"""
    user = await get_current_user(request, db)
    require_admin(user)

    # Collect system metrics
    cpu_percent = psutil.cpu_percent(interval=1)
    memory = psutil.virtual_memory()
    disk = psutil.disk_usage('/')

    metrics = {
        "cpu": {
            "percent": cpu_percent,
            "count": psutil.cpu_count(),
            "unit": "percent"
        },
        "memory": {
            "total": memory.total,
            "used": memory.used,
            "available": memory.available,
            "percent": memory.percent,
            "unit": "bytes"
        },
        "disk": {
            "total": disk.total,
            "used": disk.used,
            "free": disk.free,
            "percent": disk.percent,
            "unit": "bytes"
        },
        "timestamp": datetime.now().isoformat()
    }

    # Store metrics in database
    for category, data in metrics.items():
        if category == "timestamp":
            continue

        db.add(Metric(
            metric_type="system",
            entity_type="system",
            metric_name=f"{category}_usage",
            metric_value=data.get("percent", 0),
            metric_unit="percent",
            metadata=data
        ))

    try:
        db.commit()
    except:
        db.rollback()

    return metrics

@router.get("/metrics/vms")
async def get_vm_metrics(
    request: Request,
    course_id: Optional[int] = Query(None),
    db: Session = Depends(get_db)
):
    """Get VM status metrics"""
    user = await get_current_user(request, db)

    # Build query
    query = db.query(Environment)

    if user.role == UserRole.INSTRUCTOR:
        # Filter by instructor's courses
        from app.database.models import Course
        query = query.join(Course).filter(Course.instructor_id == user.id)

        if course_id:
            query = query.filter(Environment.course_id == course_id)
    elif user.role == UserRole.STUDENT:
        # Students only see their own VMs
        query = query.filter(Environment.student_id == user.id)

        if course_id:
            query = query.filter(Environment.course_id == course_id)
    elif user.role == UserRole.ADMIN:
        if course_id:
            query = query.filter(Environment.course_id == course_id)

    vms = query.all()

    # Count by status
    status_counts = {}
    for status in EnvironmentStatus:
        status_counts[status.value] = 0

    for vm in vms:
        status_counts[vm.status.value] += 1

    # Calculate uptime metrics
    total_vms = len(vms)
    running_vms = status_counts.get(EnvironmentStatus.STARTED.value, 0)
    stopped_vms = status_counts.get(EnvironmentStatus.STOPPED.value, 0)

    return {
        "total_vms": total_vms,
        "running_vms": running_vms,
        "stopped_vms": stopped_vms,
        "status_breakdown": status_counts,
        "uptime_percent": (running_vms / total_vms * 100) if total_vms > 0 else 0,
        "timestamp": datetime.now().isoformat()
    }

@router.get("/metrics/users")
async def get_user_metrics(
    request: Request,
    db: Session = Depends(get_db)
):
    """Get user activity metrics"""
    user = await get_current_user(request, db)
    require_admin(user)

    # Count users by role
    role_counts = {}
    for role in UserRole:
        count = db.query(func.count(User.id)).filter(User.role == role).scalar()
        role_counts[role.value] = count

    # Count active users (last 24 hours)
    from app.database.models import StudentActivity
    twenty_four_hours_ago = datetime.now() - timedelta(hours=24)
    active_users = db.query(func.count(func.distinct(StudentActivity.student_id))).filter(
        StudentActivity.timestamp >= twenty_four_hours_ago
    ).scalar()

    return {
        "total_users": sum(role_counts.values()),
        "users_by_role": role_counts,
        "active_last_24h": active_users,
        "timestamp": datetime.now().isoformat()
    }

@router.get("/metrics/history")
async def get_metrics_history(
    request: Request,
    metric_type: str = Query(...),
    metric_name: Optional[str] = Query(None),
    hours: int = Query(24, ge=1, le=168),  # 1 hour to 1 week
    db: Session = Depends(get_db)
):
    """Get historical metrics"""
    user = await get_current_user(request, db)
    require_admin(user)

    start_time = datetime.now() - timedelta(hours=hours)

    query = db.query(Metric).filter(
        Metric.metric_type == metric_type,
        Metric.timestamp >= start_time
    )

    if metric_name:
        query = query.filter(Metric.metric_name == metric_name)

    metrics = query.order_by(Metric.timestamp).all()

    return {
        "metrics": [{
            "timestamp": m.timestamp.isoformat(),
            "metric_name": m.metric_name,
            "value": float(m.metric_value) if m.metric_value else None,
            "unit": m.metric_unit,
            "metadata": m.metric_metadata
        } for m in metrics]
    }

# ============================================================================
# Alerts
# ============================================================================

@router.get("/alerts")
async def get_alerts(
    request: Request,
    status: Optional[str] = Query(None),
    severity: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db)
):
    """Get alerts"""
    user = await get_current_user(request, db)

    query = db.query(Alert)

    if status:
        query = query.filter(Alert.status == status)
    if severity:
        query = query.filter(Alert.severity == severity)

    # Order by severity and date
    query = query.order_by(
        func.case(
            (Alert.severity == 'critical', 1),
            (Alert.severity == 'warning', 2),
            else_=3
        ),
        Alert.triggered_date.desc()
    )

    alerts = query.limit(limit).all()

    return {
        "alerts": [{
            "id": alert.id,
            "severity": alert.severity,
            "message": alert.message,
            "entity_type": alert.entity_type,
            "entity_id": alert.entity_id,
            "triggered_date": alert.triggered_date.isoformat(),
            "status": alert.status,
            "is_acknowledged": alert.is_acknowledged,
            "resolved_date": alert.resolved_date.isoformat() if alert.resolved_date else None
        } for alert in alerts]
    }

@router.post("/alerts/{alert_id}/acknowledge", dependencies=[Depends(verify_csrf_token)])
async def acknowledge_alert(
    alert_id: int,
    request: Request,
    db: Session = Depends(get_db)
):
    """Acknowledge an alert"""
    user = await get_current_user(request, db)

    alert = db.query(Alert).filter(Alert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")

    alert.is_acknowledged = True
    alert.acknowledged_by = user.id
    alert.acknowledged_date = datetime.now()
    alert.status = "acknowledged"

    db.commit()

    return {"message": "Alert acknowledged"}

@router.post("/alerts/{alert_id}/resolve", dependencies=[Depends(verify_csrf_token)])
async def resolve_alert(
    alert_id: int,
    request: Request,
    db: Session = Depends(get_db)
):
    """Resolve an alert"""
    user = await get_current_user(request, db)

    alert = db.query(Alert).filter(Alert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")

    alert.resolved_date = datetime.now()
    alert.status = "resolved"

    db.commit()

    return {"message": "Alert resolved"}

# ============================================================================
# Alert Rules
# ============================================================================

@router.get("/alerts/rules")
async def get_alert_rules(
    request: Request,
    db: Session = Depends(get_db)
):
    """Get all alert rules"""
    user = await get_current_user(request, db)
    require_admin(user)

    rules = db.query(AlertRule).filter(AlertRule.is_active == True).all()

    return {
        "rules": [{
            "id": rule.id,
            "name": rule.name,
            "description": rule.description,
            "metric_type": rule.metric_type,
            "metric_name": rule.metric_name,
            "condition": rule.condition,
            "threshold": float(rule.threshold) if rule.threshold else None,
            "severity": rule.severity,
            "notification_channels": rule.notification_channels,
            "cooldown_minutes": rule.cooldown_minutes
        } for rule in rules]
    }

@router.post("/alerts/rules", dependencies=[Depends(verify_csrf_token)])
async def create_alert_rule(
    rule_data: AlertRuleCreate,
    request: Request,
    db: Session = Depends(get_db)
):
    """Create a new alert rule"""
    user = await get_current_user(request, db)
    require_admin(user)

    rule = AlertRule(
        name=rule_data.name,
        description=rule_data.description,
        metric_type=rule_data.metric_type,
        metric_name=rule_data.metric_name,
        condition=rule_data.condition,
        threshold=rule_data.threshold,
        severity=rule_data.severity,
        notification_channels=rule_data.notification_channels,
        notification_config=rule_data.notification_config,
        cooldown_minutes=rule_data.cooldown_minutes,
        created_by=user.id
    )

    db.add(rule)
    db.commit()
    db.refresh(rule)

    return {
        "id": rule.id,
        "message": "Alert rule created successfully"
    }

# ============================================================================
# Health Check
# ============================================================================

@router.get("/health")
async def health_check(db: Session = Depends(get_db)):
    """System health check"""
    checks = {
        "database": False,
        "redis": False,
        "disk_space": False
    }

    # Database check
    try:
        db.execute("SELECT 1")
        checks["database"] = True
    except:
        pass

    # Redis check
    try:
        RedisCache.set("health_check", "ok", ex=5)
        checks["redis"] = RedisCache.get("health_check") == "ok"
    except:
        pass

    # Disk space check (> 10% free)
    try:
        disk = psutil.disk_usage('/')
        checks["disk_space"] = disk.percent < 90
    except:
        pass

    all_healthy = all(checks.values())

    return {
        "status": "healthy" if all_healthy else "degraded",
        "checks": checks,
        "timestamp": datetime.now().isoformat()
    }
