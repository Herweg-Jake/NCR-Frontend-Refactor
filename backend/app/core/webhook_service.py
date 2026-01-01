"""
Webhook Service

Provides webhook functionality with:
- HMAC signature generation and verification
- Async webhook delivery with retry logic
- Event dispatch to subscribed endpoints
- Delivery logging and statistics
"""

import hmac
import hashlib
import uuid
import json
import logging
import asyncio
from datetime import datetime, timedelta
from typing import Optional, Dict, Any, List
import httpx

from sqlalchemy.orm import Session
from sqlalchemy import and_, or_

from app.config import settings
from app.database.models import (
    WebhookEndpoint, WebhookDelivery, WebhookEventType, WebhookDeliveryStatus
)

logger = logging.getLogger(__name__)


class WebhookService:
    """Service for managing webhook deliveries"""

    def __init__(self):
        self.enabled = getattr(settings, 'WEBHOOKS_ENABLED', True)
        self.max_payload_size = getattr(settings, 'WEBHOOK_MAX_PAYLOAD_SIZE', 1024 * 1024)  # 1MB
        self.default_timeout = getattr(settings, 'WEBHOOK_DEFAULT_TIMEOUT', 30)
        self.user_agent = "NCR-Platform-Webhook/1.0"

    def generate_signature(
        self,
        payload: str,
        secret_key: str,
        algorithm: str = 'sha256'
    ) -> str:
        """
        Generate HMAC signature for webhook payload.

        Args:
            payload: JSON payload string
            secret_key: Secret key for HMAC
            algorithm: Hash algorithm (sha256, sha1)

        Returns:
            Signature string in format: "sha256=<hex_digest>"
        """
        if algorithm == 'sha256':
            mac = hmac.new(
                secret_key.encode('utf-8'),
                payload.encode('utf-8'),
                hashlib.sha256
            )
        elif algorithm == 'sha1':
            mac = hmac.new(
                secret_key.encode('utf-8'),
                payload.encode('utf-8'),
                hashlib.sha1
            )
        else:
            raise ValueError(f"Unsupported algorithm: {algorithm}")

        return f"{algorithm}={mac.hexdigest()}"

    def verify_signature(
        self,
        payload: str,
        signature: str,
        secret_key: str
    ) -> bool:
        """
        Verify HMAC signature of incoming webhook.

        Args:
            payload: JSON payload string
            signature: Signature from header (format: "sha256=<hex>")
            secret_key: Secret key for HMAC

        Returns:
            True if signature is valid
        """
        if '=' not in signature:
            return False

        algorithm, _ = signature.split('=', 1)
        expected_signature = self.generate_signature(payload, secret_key, algorithm)

        return hmac.compare_digest(signature, expected_signature)

    def generate_event_id(self) -> str:
        """Generate unique event ID"""
        return f"evt_{uuid.uuid4().hex}"

    def build_payload(
        self,
        event_type: WebhookEventType,
        event_id: str,
        data: Dict[str, Any],
        timestamp: Optional[datetime] = None
    ) -> Dict[str, Any]:
        """
        Build standardized webhook payload.

        Args:
            event_type: Type of event
            event_id: Unique event ID
            data: Event-specific data
            timestamp: Event timestamp (defaults to now)

        Returns:
            Standardized payload dict
        """
        return {
            "id": event_id,
            "type": event_type.value if isinstance(event_type, WebhookEventType) else event_type,
            "created_at": (timestamp or datetime.utcnow()).isoformat() + "Z",
            "data": data,
            "api_version": "1.0",
        }

    async def dispatch_event(
        self,
        db: Session,
        event_type: WebhookEventType,
        data: Dict[str, Any],
        course_id: Optional[int] = None
    ) -> List[int]:
        """
        Dispatch an event to all subscribed webhook endpoints.

        Args:
            db: Database session
            event_type: Type of event to dispatch
            data: Event data
            course_id: Optional course ID for filtering

        Returns:
            List of created delivery IDs
        """
        if not self.enabled:
            logger.debug("Webhooks disabled, skipping dispatch")
            return []

        event_type_str = event_type.value if isinstance(event_type, WebhookEventType) else event_type

        # Find subscribed endpoints
        query = db.query(WebhookEndpoint).filter(
            WebhookEndpoint.is_active == True
        )

        # Filter by course if specified
        if course_id:
            query = query.filter(
                or_(
                    WebhookEndpoint.course_id == None,
                    WebhookEndpoint.course_id == course_id
                )
            )

        endpoints = query.all()

        # Filter by subscribed events
        subscribed_endpoints = [
            ep for ep in endpoints
            if event_type_str in (ep.subscribed_events or [])
        ]

        if not subscribed_endpoints:
            logger.debug(f"No endpoints subscribed to {event_type_str}")
            return []

        # Generate event details
        event_id = self.generate_event_id()
        payload = self.build_payload(event_type, event_id, data)

        delivery_ids = []

        for endpoint in subscribed_endpoints:
            # Create delivery record
            delivery = WebhookDelivery(
                endpoint_id=endpoint.id,
                event_type=event_type_str,
                event_id=event_id,
                payload=payload,
                status=WebhookDeliveryStatus.PENDING,
                max_attempts=endpoint.max_retries + 1,
            )
            db.add(delivery)
            db.flush()
            delivery_ids.append(delivery.id)

            # Update endpoint stats
            endpoint.total_deliveries += 1

        db.commit()

        logger.info(
            f"Dispatched event {event_type_str} (ID: {event_id}) "
            f"to {len(delivery_ids)} endpoints"
        )

        return delivery_ids

    async def deliver_webhook(
        self,
        db: Session,
        delivery_id: int
    ) -> bool:
        """
        Attempt to deliver a single webhook.

        Args:
            db: Database session
            delivery_id: ID of delivery to attempt

        Returns:
            True if delivery succeeded
        """
        delivery = db.query(WebhookDelivery).filter(
            WebhookDelivery.id == delivery_id
        ).first()

        if not delivery:
            logger.error(f"Delivery {delivery_id} not found")
            return False

        endpoint = delivery.endpoint
        if not endpoint or not endpoint.is_active:
            delivery.status = WebhookDeliveryStatus.FAILED
            delivery.error_message = "Endpoint not found or inactive"
            db.commit()
            return False

        # Prepare payload
        payload_str = json.dumps(delivery.payload, default=str)

        # Check payload size
        if len(payload_str) > self.max_payload_size:
            delivery.status = WebhookDeliveryStatus.FAILED
            delivery.error_message = "Payload too large"
            db.commit()
            return False

        # Build headers
        headers = {
            "Content-Type": "application/json",
            "User-Agent": self.user_agent,
            "X-Webhook-Event": delivery.event_type,
            "X-Webhook-ID": delivery.event_id,
            "X-Webhook-Delivery": str(delivery.id),
        }

        # Add signature if secret key is configured
        if endpoint.secret_key:
            signature = self.generate_signature(payload_str, endpoint.secret_key)
            headers["X-Webhook-Signature"] = signature
            delivery.request_signature = signature

        # Add custom auth header if configured
        if endpoint.auth_header and endpoint.auth_token:
            headers[endpoint.auth_header] = endpoint.auth_token
        elif endpoint.auth_token:
            headers["Authorization"] = f"Bearer {endpoint.auth_token}"

        # Add custom headers
        if endpoint.custom_headers:
            headers.update(endpoint.custom_headers)

        delivery.request_headers = headers
        delivery.status = WebhookDeliveryStatus.SENDING
        delivery.attempt_count += 1
        delivery.started_at = datetime.utcnow()
        db.commit()

        # Make the request
        start_time = datetime.utcnow()
        try:
            async with httpx.AsyncClient() as client:
                response = await client.post(
                    endpoint.url,
                    content=payload_str,
                    headers=headers,
                    timeout=endpoint.timeout_seconds or self.default_timeout
                )

            elapsed_ms = int((datetime.utcnow() - start_time).total_seconds() * 1000)

            # Store response
            delivery.response_status = response.status_code
            delivery.response_time_ms = elapsed_ms
            delivery.response_body = response.text[:10240]  # First 10KB
            delivery.completed_at = datetime.utcnow()

            # Check for success (2xx status)
            if 200 <= response.status_code < 300:
                delivery.status = WebhookDeliveryStatus.SUCCESS
                endpoint.successful_deliveries += 1
                endpoint.last_success_at = datetime.utcnow()
                endpoint.last_delivery_at = datetime.utcnow()
                db.commit()

                logger.info(
                    f"Webhook delivered successfully: {delivery.event_id} "
                    f"to {endpoint.url} ({elapsed_ms}ms)"
                )
                return True
            else:
                # Non-2xx response
                delivery.error_message = f"HTTP {response.status_code}"
                self._handle_failure(db, delivery, endpoint)
                return False

        except httpx.TimeoutException:
            delivery.error_message = "Request timeout"
            delivery.completed_at = datetime.utcnow()
            self._handle_failure(db, delivery, endpoint)
            return False

        except httpx.ConnectError as e:
            delivery.error_message = f"Connection failed: {str(e)}"
            delivery.completed_at = datetime.utcnow()
            self._handle_failure(db, delivery, endpoint)
            return False

        except Exception as e:
            delivery.error_message = f"Unexpected error: {str(e)}"
            delivery.completed_at = datetime.utcnow()
            self._handle_failure(db, delivery, endpoint)
            logger.exception(f"Webhook delivery error: {e}")
            return False

    def _handle_failure(
        self,
        db: Session,
        delivery: WebhookDelivery,
        endpoint: WebhookEndpoint
    ):
        """Handle delivery failure, scheduling retry if applicable"""
        if delivery.attempt_count < delivery.max_attempts:
            # Schedule retry with exponential backoff
            delay_seconds = endpoint.retry_delay_seconds * (2 ** (delivery.attempt_count - 1))
            delivery.next_retry_at = datetime.utcnow() + timedelta(seconds=delay_seconds)
            delivery.status = WebhookDeliveryStatus.RETRYING
            delivery.scheduled_at = delivery.next_retry_at

            logger.info(
                f"Scheduling retry {delivery.attempt_count}/{delivery.max_attempts} "
                f"for {delivery.event_id} in {delay_seconds}s"
            )
        else:
            # Max retries exceeded
            delivery.status = WebhookDeliveryStatus.FAILED
            endpoint.failed_deliveries += 1
            endpoint.last_failure_at = datetime.utcnow()
            endpoint.last_error = delivery.error_message

            logger.warning(
                f"Webhook delivery failed after {delivery.attempt_count} attempts: "
                f"{delivery.event_id} to {endpoint.url}"
            )

        endpoint.last_delivery_at = datetime.utcnow()
        db.commit()

    async def process_pending_deliveries(
        self,
        db: Session,
        limit: int = 50
    ) -> Dict[str, int]:
        """
        Process pending webhook deliveries.

        Args:
            db: Database session
            limit: Maximum deliveries to process

        Returns:
            Dict with processing stats
        """
        stats = {"processed": 0, "successful": 0, "failed": 0, "retrying": 0}

        # Find deliveries ready to send
        now = datetime.utcnow()
        deliveries = db.query(WebhookDelivery).filter(
            or_(
                WebhookDelivery.status == WebhookDeliveryStatus.PENDING,
                and_(
                    WebhookDelivery.status == WebhookDeliveryStatus.RETRYING,
                    WebhookDelivery.scheduled_at <= now
                )
            )
        ).order_by(
            WebhookDelivery.scheduled_at
        ).limit(limit).all()

        for delivery in deliveries:
            stats["processed"] += 1
            success = await self.deliver_webhook(db, delivery.id)

            if success:
                stats["successful"] += 1
            else:
                # Check current status after delivery attempt
                db.refresh(delivery)
                if delivery.status == WebhookDeliveryStatus.RETRYING:
                    stats["retrying"] += 1
                else:
                    stats["failed"] += 1

        return stats

    def get_delivery_stats(
        self,
        db: Session,
        endpoint_id: Optional[int] = None
    ) -> Dict[str, Any]:
        """
        Get delivery statistics.

        Args:
            db: Database session
            endpoint_id: Optional endpoint to filter by

        Returns:
            Stats dict
        """
        from sqlalchemy import func

        query = db.query(
            WebhookDelivery.status,
            func.count(WebhookDelivery.id)
        )

        if endpoint_id:
            query = query.filter(WebhookDelivery.endpoint_id == endpoint_id)

        status_counts = query.group_by(WebhookDelivery.status).all()

        return {
            status.value: count
            for status, count in status_counts
        }

    def cleanup_old_deliveries(
        self,
        db: Session,
        days: int = 30
    ) -> int:
        """
        Delete old delivery records.

        Args:
            db: Database session
            days: Delete deliveries older than this

        Returns:
            Number of records deleted
        """
        cutoff = datetime.utcnow() - timedelta(days=days)

        deleted = db.query(WebhookDelivery).filter(
            WebhookDelivery.created_at < cutoff,
            WebhookDelivery.status.in_([
                WebhookDeliveryStatus.SUCCESS,
                WebhookDeliveryStatus.FAILED
            ])
        ).delete(synchronize_session=False)

        db.commit()

        logger.info(f"Cleaned up {deleted} old webhook deliveries")
        return deleted

    def test_endpoint(
        self,
        endpoint: WebhookEndpoint
    ) -> Dict[str, Any]:
        """
        Generate a test payload for an endpoint.

        Returns:
            Test payload that can be used to verify endpoint
        """
        event_id = self.generate_event_id()
        return self.build_payload(
            event_type="webhook.test",
            event_id=event_id,
            data={
                "message": "This is a test webhook from NCR Platform",
                "endpoint_id": endpoint.id,
                "endpoint_name": endpoint.name,
            }
        )


# Singleton instance
webhook_service = WebhookService()


# Convenience function for dispatching events
async def dispatch_webhook_event(
    db: Session,
    event_type: WebhookEventType,
    data: Dict[str, Any],
    course_id: Optional[int] = None
) -> List[int]:
    """
    Convenience function to dispatch a webhook event.

    Args:
        db: Database session
        event_type: Type of event
        data: Event data
        course_id: Optional course ID for filtering

    Returns:
        List of created delivery IDs
    """
    return await webhook_service.dispatch_event(db, event_type, data, course_id)
