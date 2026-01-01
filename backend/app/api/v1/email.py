"""
Email Notification API Endpoints

Provides endpoints for:
- Managing email preferences
- Testing email delivery
- Admin email queue management
"""

from fastapi import APIRouter, Depends, HTTPException, status, BackgroundTasks
from sqlalchemy.orm import Session
from pydantic import BaseModel, EmailStr
from typing import Optional, List, Dict, Any
from datetime import datetime

from app.database import get_db
from app.database.models import (
    User, UserRole, EmailPreference, EmailQueue, EmailQueueStatus, EmailTemplate
)
from app.api.v1.auth import get_current_user
from app.core.email_service import email_service, DEFAULT_TEMPLATES
from app.core.email_queue import get_email_queue_processor

router = APIRouter(prefix="/email", tags=["Email"])


# ============================================================================
# Pydantic Models
# ============================================================================

class EmailPreferenceResponse(BaseModel):
    """Email preferences response"""
    id: int
    user_id: int
    assignment_created: bool
    assignment_due_reminder: bool
    assignment_graded: bool
    submission_received: bool
    vm_ready: bool
    vm_error: bool
    system_alerts: bool
    weekly_summary: bool
    due_reminder_hours: int
    digest_enabled: bool
    digest_frequency: str
    email_enabled: bool

    class Config:
        from_attributes = True


class EmailPreferenceUpdate(BaseModel):
    """Update email preferences"""
    assignment_created: Optional[bool] = None
    assignment_due_reminder: Optional[bool] = None
    assignment_graded: Optional[bool] = None
    submission_received: Optional[bool] = None
    vm_ready: Optional[bool] = None
    vm_error: Optional[bool] = None
    system_alerts: Optional[bool] = None
    weekly_summary: Optional[bool] = None
    due_reminder_hours: Optional[int] = None
    digest_enabled: Optional[bool] = None
    digest_frequency: Optional[str] = None
    email_enabled: Optional[bool] = None


class TestEmailRequest(BaseModel):
    """Test email request"""
    email_type: str = "system_alert"


class EmailQueueResponse(BaseModel):
    """Email queue item response"""
    id: int
    recipient_email: str
    recipient_name: Optional[str]
    subject: str
    email_type: str
    status: str
    retry_count: int
    scheduled_at: datetime
    created_at: datetime
    sent_at: Optional[datetime]
    last_error: Optional[str]

    class Config:
        from_attributes = True


class EmailQueueStatsResponse(BaseModel):
    """Email queue statistics"""
    pending: int
    sending: int
    sent: int
    failed: int
    cancelled: int


class EmailTemplateResponse(BaseModel):
    """Email template response"""
    id: int
    name: str
    description: Optional[str]
    email_type: str
    subject_template: str
    is_active: bool
    is_system: bool

    class Config:
        from_attributes = True


class EmailTemplateCreate(BaseModel):
    """Create email template"""
    name: str
    description: Optional[str] = None
    email_type: str
    subject_template: str
    body_html_template: str
    body_text_template: Optional[str] = None
    available_variables: Optional[List[str]] = None


class EmailTemplateUpdate(BaseModel):
    """Update email template"""
    name: Optional[str] = None
    description: Optional[str] = None
    subject_template: Optional[str] = None
    body_html_template: Optional[str] = None
    body_text_template: Optional[str] = None
    available_variables: Optional[List[str]] = None
    is_active: Optional[bool] = None


# ============================================================================
# Email Preferences Endpoints
# ============================================================================

@router.get("/preferences", response_model=EmailPreferenceResponse)
async def get_email_preferences(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get current user's email notification preferences"""
    preferences = db.query(EmailPreference).filter(
        EmailPreference.user_id == current_user.id
    ).first()

    if not preferences:
        # Create default preferences
        preferences = EmailPreference(user_id=current_user.id)
        db.add(preferences)
        db.commit()
        db.refresh(preferences)

    return preferences


@router.put("/preferences", response_model=EmailPreferenceResponse)
async def update_email_preferences(
    updates: EmailPreferenceUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Update current user's email notification preferences"""
    preferences = db.query(EmailPreference).filter(
        EmailPreference.user_id == current_user.id
    ).first()

    if not preferences:
        preferences = EmailPreference(user_id=current_user.id)
        db.add(preferences)

    # Update fields
    update_data = updates.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(preferences, field, value)

    db.commit()
    db.refresh(preferences)
    return preferences


@router.post("/test")
async def send_test_email(
    request: TestEmailRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Send a test email to the current user"""
    if not email_service.is_enabled():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Email service is not configured"
        )

    # Queue a test email
    processor = get_email_queue_processor(db)

    try:
        email_entry = processor.enqueue_email(
            recipient_id=current_user.id,
            email_type=request.email_type,
            context={
                'severity': 'info',
                'alert_title': 'Test Email',
                'alert_message': 'This is a test email to verify your email settings are working correctly.',
                'timestamp': datetime.utcnow().isoformat(),
            },
            priority=1,  # High priority for test
        )

        if email_entry:
            # Process immediately
            results = processor.process_queue(limit=1)
            return {
                "success": True,
                "message": f"Test email sent to {current_user.email}",
                "email_id": email_entry.id,
            }
        else:
            return {
                "success": False,
                "message": "Email was not queued - check your email preferences",
            }

    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to send test email: {str(e)}"
        )


# ============================================================================
# Admin Email Queue Endpoints
# ============================================================================

@router.get("/queue", response_model=List[EmailQueueResponse])
async def get_email_queue(
    status_filter: Optional[str] = None,
    limit: int = 50,
    offset: int = 0,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get email queue (admin only)"""
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required"
        )

    query = db.query(EmailQueue)

    if status_filter:
        query = query.filter(EmailQueue.status == status_filter)

    emails = query.order_by(
        EmailQueue.scheduled_at.desc()
    ).offset(offset).limit(limit).all()

    return emails


@router.get("/queue/stats", response_model=EmailQueueStatsResponse)
async def get_email_queue_stats(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get email queue statistics (admin only)"""
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required"
        )

    processor = get_email_queue_processor(db)
    stats = processor.get_queue_stats()

    return EmailQueueStatsResponse(
        pending=stats.get('pending', 0),
        sending=stats.get('sending', 0),
        sent=stats.get('sent', 0),
        failed=stats.get('failed', 0),
        cancelled=stats.get('cancelled', 0),
    )


@router.post("/queue/process")
async def process_email_queue(
    limit: int = 50,
    background_tasks: BackgroundTasks = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Process pending emails in the queue (admin only)"""
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required"
        )

    processor = get_email_queue_processor(db)
    results = processor.process_queue(limit=limit)

    return {
        "success": True,
        "results": results,
    }


@router.delete("/queue/{email_id}")
async def cancel_queued_email(
    email_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Cancel a pending email (admin only)"""
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required"
        )

    processor = get_email_queue_processor(db)
    if processor.cancel_email(email_id):
        return {"success": True, "message": "Email cancelled"}
    else:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Email not found or not in pending status"
        )


@router.post("/queue/cleanup")
async def cleanup_email_queue(
    days: int = 30,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Clean up old emails from the queue (admin only)"""
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required"
        )

    processor = get_email_queue_processor(db)
    deleted = processor.cleanup_old_emails(days=days)

    return {
        "success": True,
        "deleted": deleted,
        "message": f"Removed {deleted} emails older than {days} days",
    }


# ============================================================================
# Email Templates Endpoints
# ============================================================================

@router.get("/templates", response_model=List[EmailTemplateResponse])
async def get_email_templates(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get all email templates (admin only)"""
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required"
        )

    templates = db.query(EmailTemplate).all()
    return templates


@router.get("/templates/defaults")
async def get_default_templates(
    current_user: User = Depends(get_current_user),
):
    """Get default email template definitions"""
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required"
        )

    return {
        name: {
            'name': data['name'],
            'description': data['description'],
            'variables': data.get('variables', []),
        }
        for name, data in DEFAULT_TEMPLATES.items()
    }


@router.post("/templates", response_model=EmailTemplateResponse)
async def create_email_template(
    template: EmailTemplateCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Create a custom email template (admin only)"""
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required"
        )

    # Check if name already exists
    existing = db.query(EmailTemplate).filter(
        EmailTemplate.name == template.name
    ).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Template with this name already exists"
        )

    db_template = EmailTemplate(
        name=template.name,
        description=template.description,
        email_type=template.email_type,
        subject_template=template.subject_template,
        body_html_template=template.body_html_template,
        body_text_template=template.body_text_template,
        available_variables=template.available_variables,
        created_by=current_user.id,
    )

    db.add(db_template)
    db.commit()
    db.refresh(db_template)

    return db_template


@router.put("/templates/{template_id}", response_model=EmailTemplateResponse)
async def update_email_template(
    template_id: int,
    updates: EmailTemplateUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Update an email template (admin only)"""
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required"
        )

    template = db.query(EmailTemplate).filter(
        EmailTemplate.id == template_id
    ).first()

    if not template:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Template not found"
        )

    # Update fields
    update_data = updates.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(template, field, value)

    db.commit()
    db.refresh(template)

    return template


@router.delete("/templates/{template_id}")
async def delete_email_template(
    template_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Delete an email template (admin only)"""
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required"
        )

    template = db.query(EmailTemplate).filter(
        EmailTemplate.id == template_id
    ).first()

    if not template:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Template not found"
        )

    if template.is_system:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete system templates"
        )

    db.delete(template)
    db.commit()

    return {"success": True, "message": "Template deleted"}


# ============================================================================
# Email Service Status
# ============================================================================

@router.get("/status")
async def get_email_service_status(
    current_user: User = Depends(get_current_user),
):
    """Get email service status"""
    return {
        "enabled": email_service.is_enabled(),
        "smtp_host": email_service.smtp_host if current_user.role == UserRole.ADMIN else None,
        "from_address": email_service.from_address,
    }
