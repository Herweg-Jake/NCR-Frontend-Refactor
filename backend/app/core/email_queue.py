"""
Email Queue Processor

Handles asynchronous email sending with:
- Queue management
- Retry logic with exponential backoff
- Priority-based processing
- Failed email handling
"""

import logging
import asyncio
from datetime import datetime, timedelta
from typing import Optional, Dict, Any, List
from sqlalchemy.orm import Session
from sqlalchemy import and_

from app.database.models import (
    EmailQueue, EmailQueueStatus, EmailPreference,
    EmailTemplate, User
)
from app.core.email_service import email_service, DEFAULT_TEMPLATES

logger = logging.getLogger(__name__)


class EmailQueueProcessor:
    """Processes emails from the queue with retry logic"""

    def __init__(self, db: Session):
        self.db = db
        self.max_batch_size = 50
        self.retry_delays = [60, 300, 900]  # 1 min, 5 min, 15 min

    def enqueue_email(
        self,
        recipient_id: int,
        email_type: str,
        context: Dict[str, Any],
        priority: int = 5,
        scheduled_at: Optional[datetime] = None,
        related_type: Optional[str] = None,
        related_id: Optional[int] = None,
    ) -> Optional[EmailQueue]:
        """
        Add an email to the queue.

        Args:
            recipient_id: User ID of the recipient
            email_type: Type of email (e.g., 'assignment_created')
            context: Template variables
            priority: Priority (1-10, lower is higher)
            scheduled_at: When to send (None = immediately)
            related_type: Related entity type
            related_id: Related entity ID

        Returns:
            EmailQueue entry or None if user has opted out
        """
        # Get user and check preferences
        user = self.db.query(User).filter(User.id == recipient_id).first()
        if not user:
            logger.warning(f"User {recipient_id} not found")
            return None

        # Check email preferences
        preferences = self.db.query(EmailPreference).filter(
            EmailPreference.user_id == recipient_id
        ).first()

        if preferences:
            # Check global opt-out
            if not preferences.email_enabled:
                logger.debug(f"User {recipient_id} has opted out of emails")
                return None

            # Check specific email type preference
            pref_attr = getattr(preferences, email_type, None)
            if pref_attr is False:
                logger.debug(f"User {recipient_id} has opted out of {email_type}")
                return None

            # Check digest preference
            if preferences.digest_enabled and preferences.digest_frequency != 'immediate':
                # Defer to digest processing
                logger.debug(f"Email for {recipient_id} deferred to digest")
                # Could implement digest collection here
                pass

        # Get template
        template = self._get_template(email_type)
        if not template:
            logger.error(f"No template found for email type: {email_type}")
            return None

        # Render email content
        try:
            subject = email_service.render_template(template['subject'], {
                'recipient_name': f"{user.first_name} {user.last_name}",
                **context
            })
            body_html = email_service.render_template(template['body_html'], {
                'recipient_name': f"{user.first_name} {user.last_name}",
                **context
            })
            body_text = None
            if template.get('body_text'):
                body_text = email_service.render_template(template['body_text'], {
                    'recipient_name': f"{user.first_name} {user.last_name}",
                    **context
                })
        except Exception as e:
            logger.error(f"Failed to render email template: {e}")
            return None

        # Create queue entry
        email_entry = EmailQueue(
            recipient_id=recipient_id,
            recipient_email=user.email,
            recipient_name=f"{user.first_name} {user.last_name}",
            subject=subject,
            body_html=body_html,
            body_text=body_text,
            email_type=email_type,
            related_type=related_type,
            related_id=related_id,
            status=EmailQueueStatus.PENDING,
            scheduled_at=scheduled_at or datetime.utcnow(),
            priority=priority,
        )

        self.db.add(email_entry)
        self.db.commit()
        self.db.refresh(email_entry)

        logger.info(f"Email queued: {email_entry.id} for {user.email}")
        return email_entry

    def _get_template(self, email_type: str) -> Optional[Dict[str, Any]]:
        """Get email template from database or defaults"""
        # First check database for custom template
        db_template = self.db.query(EmailTemplate).filter(
            and_(
                EmailTemplate.email_type == email_type,
                EmailTemplate.is_active == True
            )
        ).first()

        if db_template:
            return {
                'subject': db_template.subject_template,
                'body_html': db_template.body_html_template,
                'body_text': db_template.body_text_template,
            }

        # Fall back to default templates
        if email_type in DEFAULT_TEMPLATES:
            default = DEFAULT_TEMPLATES[email_type]
            return {
                'subject': default['subject'],
                'body_html': default['body_html'],
                'body_text': default.get('body_text'),
            }

        return None

    def process_queue(self, limit: int = None) -> Dict[str, int]:
        """
        Process pending emails in the queue.

        Args:
            limit: Maximum number of emails to process

        Returns:
            Dict with counts: {'sent': N, 'failed': N, 'skipped': N}
        """
        limit = limit or self.max_batch_size

        # Get pending emails that are ready to send
        now = datetime.utcnow()
        pending_emails = self.db.query(EmailQueue).filter(
            and_(
                EmailQueue.status == EmailQueueStatus.PENDING,
                EmailQueue.scheduled_at <= now,
            )
        ).order_by(
            EmailQueue.priority.asc(),
            EmailQueue.scheduled_at.asc()
        ).limit(limit).all()

        results = {'sent': 0, 'failed': 0, 'skipped': 0}

        for email_entry in pending_emails:
            try:
                result = self._process_single_email(email_entry)
                if result == 'sent':
                    results['sent'] += 1
                elif result == 'failed':
                    results['failed'] += 1
                else:
                    results['skipped'] += 1
            except Exception as e:
                logger.error(f"Error processing email {email_entry.id}: {e}")
                results['failed'] += 1

        logger.info(f"Queue processed: {results}")
        return results

    def _process_single_email(self, email_entry: EmailQueue) -> str:
        """Process a single email from the queue"""
        # Mark as sending
        email_entry.status = EmailQueueStatus.SENDING
        self.db.commit()

        try:
            # Send the email
            success = email_service.send_email(
                to_email=email_entry.recipient_email,
                to_name=email_entry.recipient_name or '',
                subject=email_entry.subject,
                body_html=email_entry.body_html,
                body_text=email_entry.body_text,
            )

            if success:
                email_entry.status = EmailQueueStatus.SENT
                email_entry.sent_at = datetime.utcnow()
                self.db.commit()
                return 'sent'
            else:
                raise Exception("Email service returned False")

        except Exception as e:
            error_msg = str(e)
            logger.error(f"Failed to send email {email_entry.id}: {error_msg}")

            email_entry.retry_count += 1
            email_entry.last_error = error_msg

            if email_entry.retry_count >= email_entry.max_retries:
                # Max retries reached, mark as failed
                email_entry.status = EmailQueueStatus.FAILED
            else:
                # Schedule retry with exponential backoff
                delay_index = min(email_entry.retry_count - 1, len(self.retry_delays) - 1)
                delay_seconds = self.retry_delays[delay_index]
                email_entry.scheduled_at = datetime.utcnow() + timedelta(seconds=delay_seconds)
                email_entry.status = EmailQueueStatus.PENDING

            self.db.commit()
            return 'failed'

    def cancel_email(self, email_id: int) -> bool:
        """Cancel a pending email"""
        email_entry = self.db.query(EmailQueue).filter(
            and_(
                EmailQueue.id == email_id,
                EmailQueue.status == EmailQueueStatus.PENDING
            )
        ).first()

        if email_entry:
            email_entry.status = EmailQueueStatus.CANCELLED
            self.db.commit()
            return True
        return False

    def get_queue_stats(self) -> Dict[str, int]:
        """Get statistics about the email queue"""
        from sqlalchemy import func

        stats = {}
        for status in EmailQueueStatus:
            count = self.db.query(func.count(EmailQueue.id)).filter(
                EmailQueue.status == status
            ).scalar()
            stats[status.value] = count

        return stats

    def cleanup_old_emails(self, days: int = 30) -> int:
        """Remove old sent/failed emails from the queue"""
        cutoff = datetime.utcnow() - timedelta(days=days)

        deleted = self.db.query(EmailQueue).filter(
            and_(
                EmailQueue.status.in_([EmailQueueStatus.SENT, EmailQueueStatus.FAILED]),
                EmailQueue.created_at < cutoff
            )
        ).delete(synchronize_session=False)

        self.db.commit()
        logger.info(f"Cleaned up {deleted} old emails")
        return deleted


def get_email_queue_processor(db: Session) -> EmailQueueProcessor:
    """Factory function to get email queue processor"""
    return EmailQueueProcessor(db)


# Convenience functions for common email types
def queue_assignment_created_email(
    db: Session,
    student_id: int,
    assignment_id: int,
    course_name: str,
    assignment_title: str,
    description: str,
    due_date: str,
    max_points: int,
) -> Optional[EmailQueue]:
    """Queue an assignment created notification"""
    processor = get_email_queue_processor(db)
    return processor.enqueue_email(
        recipient_id=student_id,
        email_type='assignment_created',
        context={
            'course_name': course_name,
            'assignment_title': assignment_title,
            'description': description,
            'due_date': due_date,
            'max_points': max_points,
            'assignment_id': assignment_id,
        },
        related_type='assignment',
        related_id=assignment_id,
    )


def queue_grade_posted_email(
    db: Session,
    student_id: int,
    assignment_id: int,
    course_name: str,
    assignment_title: str,
    points_earned: float,
    max_points: int,
    percentage: float,
    feedback: Optional[str] = None,
) -> Optional[EmailQueue]:
    """Queue a grade posted notification"""
    processor = get_email_queue_processor(db)
    return processor.enqueue_email(
        recipient_id=student_id,
        email_type='grade_posted',
        context={
            'course_name': course_name,
            'assignment_title': assignment_title,
            'points_earned': points_earned,
            'max_points': max_points,
            'percentage': round(percentage, 1),
            'feedback': feedback,
            'assignment_id': assignment_id,
        },
        related_type='assignment',
        related_id=assignment_id,
    )


def queue_assignment_due_reminder(
    db: Session,
    student_id: int,
    assignment_id: int,
    course_name: str,
    assignment_title: str,
    due_date: str,
    hours_until_due: int,
    submitted: bool,
) -> Optional[EmailQueue]:
    """Queue an assignment due reminder"""
    processor = get_email_queue_processor(db)
    return processor.enqueue_email(
        recipient_id=student_id,
        email_type='assignment_due_reminder',
        context={
            'course_name': course_name,
            'assignment_title': assignment_title,
            'due_date': due_date,
            'hours_until_due': hours_until_due,
            'submitted': submitted,
            'assignment_id': assignment_id,
        },
        related_type='assignment',
        related_id=assignment_id,
        priority=3,  # Higher priority for reminders
    )


def queue_vm_ready_email(
    db: Session,
    student_id: int,
    vm_id: int,
    vm_name: str,
    course_name: str,
    ip_address: Optional[str] = None,
) -> Optional[EmailQueue]:
    """Queue a VM ready notification"""
    processor = get_email_queue_processor(db)
    return processor.enqueue_email(
        recipient_id=student_id,
        email_type='vm_ready',
        context={
            'vm_name': vm_name,
            'course_name': course_name,
            'ip_address': ip_address,
        },
        related_type='vm',
        related_id=vm_id,
    )
