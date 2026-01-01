"""
Webhook API Endpoints

Provides endpoints for:
- Managing webhook endpoints (CRUD)
- Viewing delivery history
- Testing webhook endpoints
- Admin management and statistics
"""

import secrets
from fastapi import APIRouter, Depends, HTTPException, status, BackgroundTasks
from sqlalchemy.orm import Session
from pydantic import BaseModel, HttpUrl
from typing import Optional, List, Dict, Any
from datetime import datetime

from app.database import get_db
from app.database.models import (
    User, UserRole, WebhookEndpoint, WebhookDelivery,
    WebhookEventType, WebhookDeliveryStatus
)
from app.api.v1.auth import get_current_user
from app.core.webhook_service import webhook_service
from app.core.csrf import verify_csrf_token

router = APIRouter(prefix="/webhooks", tags=["Webhooks"])


# ============================================================================
# Pydantic Models
# ============================================================================

class WebhookEndpointCreate(BaseModel):
    """Create a webhook endpoint"""
    name: str
    description: Optional[str] = None
    url: str
    subscribed_events: List[str]
    course_id: Optional[int] = None
    secret_key: Optional[str] = None  # If not provided, will be generated
    auth_header: Optional[str] = None
    auth_token: Optional[str] = None
    max_retries: int = 3
    retry_delay_seconds: int = 60
    timeout_seconds: int = 30
    custom_headers: Optional[Dict[str, str]] = None


class WebhookEndpointUpdate(BaseModel):
    """Update a webhook endpoint"""
    name: Optional[str] = None
    description: Optional[str] = None
    url: Optional[str] = None
    subscribed_events: Optional[List[str]] = None
    course_id: Optional[int] = None
    auth_header: Optional[str] = None
    auth_token: Optional[str] = None
    max_retries: Optional[int] = None
    retry_delay_seconds: Optional[int] = None
    timeout_seconds: Optional[int] = None
    custom_headers: Optional[Dict[str, str]] = None
    is_active: Optional[bool] = None


class WebhookEndpointResponse(BaseModel):
    """Webhook endpoint response"""
    id: int
    name: str
    description: Optional[str]
    url: str
    subscribed_events: List[str]
    course_id: Optional[int]
    is_active: bool
    max_retries: int
    retry_delay_seconds: int
    timeout_seconds: int
    total_deliveries: int
    successful_deliveries: int
    failed_deliveries: int
    last_delivery_at: Optional[datetime]
    last_success_at: Optional[datetime]
    last_failure_at: Optional[datetime]
    last_error: Optional[str]
    created_date: datetime

    class Config:
        from_attributes = True


class WebhookSecretResponse(BaseModel):
    """Response containing webhook secret"""
    id: int
    name: str
    secret_key: str
    message: str


class WebhookDeliveryResponse(BaseModel):
    """Webhook delivery response"""
    id: int
    endpoint_id: int
    event_type: str
    event_id: str
    status: str
    attempt_count: int
    max_attempts: int
    response_status: Optional[int]
    response_time_ms: Optional[int]
    error_message: Optional[str]
    created_at: datetime
    completed_at: Optional[datetime]
    next_retry_at: Optional[datetime]

    class Config:
        from_attributes = True


class WebhookDeliveryDetailResponse(WebhookDeliveryResponse):
    """Detailed delivery response including payload"""
    payload: Dict[str, Any]
    response_body: Optional[str]
    request_headers: Optional[Dict[str, Any]]


class WebhookStatsResponse(BaseModel):
    """Webhook statistics"""
    total_endpoints: int
    active_endpoints: int
    total_deliveries: int
    pending_deliveries: int
    successful_deliveries: int
    failed_deliveries: int
    by_event_type: Dict[str, int]


class WebhookTestResponse(BaseModel):
    """Webhook test response"""
    success: bool
    delivery_id: int
    message: str


class EventTypesResponse(BaseModel):
    """Available event types"""
    event_types: List[Dict[str, str]]


# ============================================================================
# Helper Functions
# ============================================================================

def validate_event_types(event_types: List[str]) -> List[str]:
    """Validate event types against allowed values"""
    valid_types = {e.value for e in WebhookEventType}
    invalid = [e for e in event_types if e not in valid_types]

    if invalid:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid event types: {', '.join(invalid)}"
        )

    return event_types


def check_endpoint_access(
    endpoint: WebhookEndpoint,
    user: User,
    require_owner: bool = False
) -> bool:
    """Check if user can access the endpoint"""
    if user.role == UserRole.ADMIN:
        return True

    if require_owner and endpoint.created_by != user.id:
        return False

    # Instructors can manage their own webhooks
    if user.role == UserRole.INSTRUCTOR and endpoint.created_by == user.id:
        return True

    return False


# ============================================================================
# Event Types Endpoint
# ============================================================================

@router.get("/event-types", response_model=EventTypesResponse)
async def get_event_types(
    current_user: User = Depends(get_current_user),
):
    """Get all available webhook event types"""
    event_types = [
        {
            "value": e.value,
            "name": e.name,
            "category": e.value.split('.')[0]
        }
        for e in WebhookEventType
    ]

    return EventTypesResponse(event_types=event_types)


# ============================================================================
# Webhook Endpoint CRUD
# ============================================================================

@router.get("", response_model=List[WebhookEndpointResponse])
async def list_webhooks(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List webhook endpoints for the current user"""
    if current_user.role == UserRole.ADMIN:
        # Admins see all webhooks
        endpoints = db.query(WebhookEndpoint).all()
    else:
        # Users only see their own webhooks
        endpoints = db.query(WebhookEndpoint).filter(
            WebhookEndpoint.created_by == current_user.id
        ).all()

    return endpoints


@router.post(
    "",
    response_model=WebhookSecretResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(verify_csrf_token)]
)
async def create_webhook(
    webhook: WebhookEndpointCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Create a new webhook endpoint.

    Only instructors and admins can create webhooks.
    Returns the secret key (only shown once).
    """
    if current_user.role not in [UserRole.INSTRUCTOR, UserRole.ADMIN]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only instructors and admins can create webhooks"
        )

    # Validate event types
    validate_event_types(webhook.subscribed_events)

    # Generate secret if not provided
    secret_key = webhook.secret_key or secrets.token_urlsafe(32)

    # Create endpoint
    endpoint = WebhookEndpoint(
        name=webhook.name,
        description=webhook.description,
        url=webhook.url,
        secret_key=secret_key,
        subscribed_events=webhook.subscribed_events,
        course_id=webhook.course_id,
        auth_header=webhook.auth_header,
        auth_token=webhook.auth_token,
        max_retries=webhook.max_retries,
        retry_delay_seconds=webhook.retry_delay_seconds,
        timeout_seconds=webhook.timeout_seconds,
        custom_headers=webhook.custom_headers,
        created_by=current_user.id,
    )

    db.add(endpoint)
    db.commit()
    db.refresh(endpoint)

    return WebhookSecretResponse(
        id=endpoint.id,
        name=endpoint.name,
        secret_key=secret_key,
        message="Webhook created. Save the secret key - it won't be shown again."
    )


@router.get("/{webhook_id}", response_model=WebhookEndpointResponse)
async def get_webhook(
    webhook_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get a specific webhook endpoint"""
    endpoint = db.query(WebhookEndpoint).filter(
        WebhookEndpoint.id == webhook_id
    ).first()

    if not endpoint:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Webhook not found"
        )

    if not check_endpoint_access(endpoint, current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied"
        )

    return endpoint


@router.put(
    "/{webhook_id}",
    response_model=WebhookEndpointResponse,
    dependencies=[Depends(verify_csrf_token)]
)
async def update_webhook(
    webhook_id: int,
    updates: WebhookEndpointUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Update a webhook endpoint"""
    endpoint = db.query(WebhookEndpoint).filter(
        WebhookEndpoint.id == webhook_id
    ).first()

    if not endpoint:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Webhook not found"
        )

    if not check_endpoint_access(endpoint, current_user, require_owner=True):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the owner can modify this webhook"
        )

    # Validate event types if provided
    if updates.subscribed_events:
        validate_event_types(updates.subscribed_events)

    # Update fields
    update_data = updates.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(endpoint, field, value)

    db.commit()
    db.refresh(endpoint)

    return endpoint


@router.delete(
    "/{webhook_id}",
    dependencies=[Depends(verify_csrf_token)]
)
async def delete_webhook(
    webhook_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Delete a webhook endpoint"""
    endpoint = db.query(WebhookEndpoint).filter(
        WebhookEndpoint.id == webhook_id
    ).first()

    if not endpoint:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Webhook not found"
        )

    if not check_endpoint_access(endpoint, current_user, require_owner=True):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the owner can delete this webhook"
        )

    db.delete(endpoint)
    db.commit()

    return {"success": True, "message": "Webhook deleted"}


@router.post(
    "/{webhook_id}/regenerate-secret",
    response_model=WebhookSecretResponse,
    dependencies=[Depends(verify_csrf_token)]
)
async def regenerate_secret(
    webhook_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Regenerate the secret key for a webhook"""
    endpoint = db.query(WebhookEndpoint).filter(
        WebhookEndpoint.id == webhook_id
    ).first()

    if not endpoint:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Webhook not found"
        )

    if not check_endpoint_access(endpoint, current_user, require_owner=True):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the owner can regenerate the secret"
        )

    new_secret = secrets.token_urlsafe(32)
    endpoint.secret_key = new_secret
    db.commit()

    return WebhookSecretResponse(
        id=endpoint.id,
        name=endpoint.name,
        secret_key=new_secret,
        message="Secret key regenerated. Save it - it won't be shown again."
    )


# ============================================================================
# Webhook Testing
# ============================================================================

@router.post(
    "/{webhook_id}/test",
    response_model=WebhookTestResponse,
    dependencies=[Depends(verify_csrf_token)]
)
async def test_webhook(
    webhook_id: int,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Send a test event to a webhook endpoint"""
    endpoint = db.query(WebhookEndpoint).filter(
        WebhookEndpoint.id == webhook_id
    ).first()

    if not endpoint:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Webhook not found"
        )

    if not check_endpoint_access(endpoint, current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied"
        )

    # Generate test payload
    test_payload = webhook_service.test_endpoint(endpoint)

    # Create delivery record
    delivery = WebhookDelivery(
        endpoint_id=endpoint.id,
        event_type="webhook.test",
        event_id=test_payload["id"],
        payload=test_payload,
        status=WebhookDeliveryStatus.PENDING,
        max_attempts=1,  # No retries for test
    )

    db.add(delivery)
    db.commit()
    db.refresh(delivery)

    # Deliver in background
    async def deliver():
        await webhook_service.deliver_webhook(db, delivery.id)

    background_tasks.add_task(deliver)

    return WebhookTestResponse(
        success=True,
        delivery_id=delivery.id,
        message="Test webhook queued for delivery"
    )


# ============================================================================
# Delivery History
# ============================================================================

@router.get(
    "/{webhook_id}/deliveries",
    response_model=List[WebhookDeliveryResponse]
)
async def list_deliveries(
    webhook_id: int,
    status_filter: Optional[str] = None,
    limit: int = 50,
    offset: int = 0,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List delivery history for a webhook"""
    endpoint = db.query(WebhookEndpoint).filter(
        WebhookEndpoint.id == webhook_id
    ).first()

    if not endpoint:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Webhook not found"
        )

    if not check_endpoint_access(endpoint, current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied"
        )

    query = db.query(WebhookDelivery).filter(
        WebhookDelivery.endpoint_id == webhook_id
    )

    if status_filter:
        query = query.filter(WebhookDelivery.status == status_filter)

    deliveries = query.order_by(
        WebhookDelivery.created_at.desc()
    ).offset(offset).limit(limit).all()

    return deliveries


@router.get(
    "/{webhook_id}/deliveries/{delivery_id}",
    response_model=WebhookDeliveryDetailResponse
)
async def get_delivery(
    webhook_id: int,
    delivery_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get detailed delivery information"""
    endpoint = db.query(WebhookEndpoint).filter(
        WebhookEndpoint.id == webhook_id
    ).first()

    if not endpoint:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Webhook not found"
        )

    if not check_endpoint_access(endpoint, current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied"
        )

    delivery = db.query(WebhookDelivery).filter(
        WebhookDelivery.id == delivery_id,
        WebhookDelivery.endpoint_id == webhook_id
    ).first()

    if not delivery:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Delivery not found"
        )

    return WebhookDeliveryDetailResponse(
        id=delivery.id,
        endpoint_id=delivery.endpoint_id,
        event_type=delivery.event_type,
        event_id=delivery.event_id,
        status=delivery.status.value,
        attempt_count=delivery.attempt_count,
        max_attempts=delivery.max_attempts,
        response_status=delivery.response_status,
        response_time_ms=delivery.response_time_ms,
        error_message=delivery.error_message,
        created_at=delivery.created_at,
        completed_at=delivery.completed_at,
        next_retry_at=delivery.next_retry_at,
        payload=delivery.payload,
        response_body=delivery.response_body,
        request_headers=delivery.request_headers
    )


@router.post(
    "/{webhook_id}/deliveries/{delivery_id}/retry",
    dependencies=[Depends(verify_csrf_token)]
)
async def retry_delivery(
    webhook_id: int,
    delivery_id: int,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Manually retry a failed delivery"""
    endpoint = db.query(WebhookEndpoint).filter(
        WebhookEndpoint.id == webhook_id
    ).first()

    if not endpoint:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Webhook not found"
        )

    if not check_endpoint_access(endpoint, current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied"
        )

    delivery = db.query(WebhookDelivery).filter(
        WebhookDelivery.id == delivery_id,
        WebhookDelivery.endpoint_id == webhook_id
    ).first()

    if not delivery:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Delivery not found"
        )

    if delivery.status not in [WebhookDeliveryStatus.FAILED, WebhookDeliveryStatus.RETRYING]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Can only retry failed or retrying deliveries"
        )

    # Reset for retry
    delivery.status = WebhookDeliveryStatus.PENDING
    delivery.scheduled_at = datetime.utcnow()
    delivery.attempt_count = 0
    delivery.max_attempts = endpoint.max_retries + 1
    db.commit()

    # Deliver in background
    async def deliver():
        await webhook_service.deliver_webhook(db, delivery.id)

    background_tasks.add_task(deliver)

    return {"success": True, "message": "Delivery queued for retry"}


# ============================================================================
# Admin Endpoints
# ============================================================================

@router.get("/admin/stats", response_model=WebhookStatsResponse)
async def get_webhook_stats(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get webhook statistics (admin only)"""
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required"
        )

    from sqlalchemy import func

    # Endpoint stats
    total_endpoints = db.query(func.count(WebhookEndpoint.id)).scalar()
    active_endpoints = db.query(func.count(WebhookEndpoint.id)).filter(
        WebhookEndpoint.is_active == True
    ).scalar()

    # Delivery stats
    total_deliveries = db.query(func.count(WebhookDelivery.id)).scalar()

    status_counts = db.query(
        WebhookDelivery.status,
        func.count(WebhookDelivery.id)
    ).group_by(WebhookDelivery.status).all()

    status_dict = {s.value: c for s, c in status_counts}

    # By event type
    event_counts = db.query(
        WebhookDelivery.event_type,
        func.count(WebhookDelivery.id)
    ).group_by(WebhookDelivery.event_type).all()

    return WebhookStatsResponse(
        total_endpoints=total_endpoints,
        active_endpoints=active_endpoints,
        total_deliveries=total_deliveries,
        pending_deliveries=status_dict.get('pending', 0) + status_dict.get('retrying', 0),
        successful_deliveries=status_dict.get('success', 0),
        failed_deliveries=status_dict.get('failed', 0),
        by_event_type={e: c for e, c in event_counts}
    )


@router.post("/admin/process", dependencies=[Depends(verify_csrf_token)])
async def process_pending(
    limit: int = 50,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Process pending webhook deliveries (admin only)"""
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required"
        )

    stats = await webhook_service.process_pending_deliveries(db, limit)

    return {
        "success": True,
        "stats": stats,
        "message": f"Processed {stats['processed']} deliveries"
    }


@router.post("/admin/cleanup", dependencies=[Depends(verify_csrf_token)])
async def cleanup_deliveries(
    days: int = 30,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Clean up old delivery records (admin only)"""
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required"
        )

    deleted = webhook_service.cleanup_old_deliveries(db, days)

    return {
        "success": True,
        "deleted": deleted,
        "message": f"Removed {deleted} deliveries older than {days} days"
    }


# ============================================================================
# Webhook Status
# ============================================================================

@router.get("/status")
async def get_webhook_status(
    current_user: User = Depends(get_current_user),
):
    """Get webhook service status"""
    return {
        "enabled": webhook_service.enabled,
        "max_payload_size": webhook_service.max_payload_size,
        "default_timeout": webhook_service.default_timeout,
    }
