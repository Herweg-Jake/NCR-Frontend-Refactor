"""
Notification System
Create and manage user notifications
"""

from sqlalchemy.orm import Session
from app.database.models import Notification
from datetime import datetime, timedelta
from typing import Optional
from app.core.redis_client import RedisCache


async def create_notification(
    db: Session,
    user_id: int,
    notification_type: str,
    title: str,
    message: str,
    related_type: Optional[str] = None,
    related_id: Optional[int] = None,
    expires_in_days: Optional[int] = 30
):
    """
    Create a new notification for a user

    Args:
        db: Database session
        user_id: ID of the user to notify
        notification_type: Type of notification (assignment_due, vm_ready, grade_posted, alert)
        title: Notification title
        message: Notification message
        related_type: Type of related resource (assignment, vm, grade)
        related_id: ID of related resource
        expires_in_days: Days until notification expires (default 30)
    """
    expires_date = None
    if expires_in_days:
        expires_date = datetime.now() + timedelta(days=expires_in_days)

    notification = Notification(
        user_id=user_id,
        notification_type=notification_type,
        title=title,
        message=message,
        related_type=related_type,
        related_id=related_id,
        expires_date=expires_date
    )

    db.add(notification)
    db.commit()
    db.refresh(notification)

    # Publish to Redis for real-time delivery via WebSocket
    try:
        RedisCache.publish(f"notifications:{user_id}", {
            'type': 'notification',
            'notification_id': notification.id,
            'notification_type': notification_type,
            'title': title,
            'message': message,
            'related_type': related_type,
            'related_id': related_id
        })
    except Exception as e:
        # Don't fail if Redis is unavailable
        import sys
        print(f"Failed to publish notification to Redis: {e}", file=sys.stderr)

    return notification


async def get_user_notifications(
    db: Session,
    user_id: int,
    include_read: bool = False,
    limit: int = 50,
    offset: int = 0
):
    """
    Get notifications for a user
    """
    query = db.query(Notification).filter(Notification.user_id == user_id)

    if not include_read:
        query = query.filter(Notification.is_read == False)

    # Filter out expired notifications
    query = query.filter(
        (Notification.expires_date.is_(None)) |
        (Notification.expires_date > datetime.now())
    )

    query = query.order_by(Notification.created_date.desc())
    query = query.limit(limit).offset(offset)

    return query.all()


async def mark_notification_read(
    db: Session,
    notification_id: int,
    user_id: int
):
    """
    Mark a notification as read
    """
    notification = db.query(Notification).filter(
        Notification.id == notification_id,
        Notification.user_id == user_id
    ).first()

    if notification and not notification.is_read:
        notification.is_read = True
        notification.read_date = datetime.now()
        db.commit()
        return True

    return False


async def mark_all_read(
    db: Session,
    user_id: int
):
    """
    Mark all notifications as read for a user
    """
    db.query(Notification).filter(
        Notification.user_id == user_id,
        Notification.is_read == False
    ).update({
        'is_read': True,
        'read_date': datetime.now()
    })
    db.commit()


async def delete_notification(
    db: Session,
    notification_id: int,
    user_id: int
):
    """
    Delete a notification
    """
    notification = db.query(Notification).filter(
        Notification.id == notification_id,
        Notification.user_id == user_id
    ).first()

    if notification:
        db.delete(notification)
        db.commit()
        return True

    return False


async def cleanup_expired_notifications(db: Session):
    """
    Delete expired notifications (run as periodic task)
    """
    count = db.query(Notification).filter(
        Notification.expires_date.isnot(None),
        Notification.expires_date < datetime.now()
    ).delete()

    db.commit()
    return count


async def get_unread_count(db: Session, user_id: int) -> int:
    """
    Get count of unread notifications for a user
    """
    return db.query(Notification).filter(
        Notification.user_id == user_id,
        Notification.is_read == False,
        (Notification.expires_date.is_(None)) |
        (Notification.expires_date > datetime.now())
    ).count()
