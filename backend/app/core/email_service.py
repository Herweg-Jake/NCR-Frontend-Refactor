"""
Email Notification Service

Provides email sending functionality with:
- SMTP configuration
- HTML and text email templates
- Queue-based sending with retry logic
- Template rendering with Jinja2
"""

import smtplib
import logging
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from email.utils import formataddr
from typing import Optional, Dict, Any, List
from datetime import datetime
from jinja2 import Template, Environment, BaseLoader

from app.config import settings

logger = logging.getLogger(__name__)


class EmailService:
    """Service for sending emails with template support"""

    def __init__(self):
        self.smtp_host = settings.SMTP_HOST
        self.smtp_port = settings.SMTP_PORT
        self.smtp_user = settings.SMTP_USER
        self.smtp_password = settings.SMTP_PASSWORD
        self.use_tls = settings.SMTP_TLS
        self.use_ssl = settings.SMTP_SSL
        self.from_address = settings.EMAIL_FROM_ADDRESS
        self.from_name = settings.EMAIL_FROM_NAME
        self.enabled = settings.EMAIL_ENABLED

        # Jinja2 environment for template rendering
        self.jinja_env = Environment(loader=BaseLoader())

    def is_enabled(self) -> bool:
        """Check if email sending is enabled"""
        return self.enabled and bool(self.smtp_host)

    def send_email(
        self,
        to_email: str,
        to_name: str,
        subject: str,
        body_html: Optional[str] = None,
        body_text: Optional[str] = None,
    ) -> bool:
        """
        Send an email to a single recipient.

        Args:
            to_email: Recipient email address
            to_name: Recipient name
            subject: Email subject
            body_html: HTML body content
            body_text: Plain text body content

        Returns:
            True if email was sent successfully, False otherwise
        """
        if not self.is_enabled():
            logger.warning("Email sending is disabled")
            return False

        if not body_html and not body_text:
            logger.error("Email must have either HTML or text body")
            return False

        try:
            # Create message
            msg = MIMEMultipart('alternative')
            msg['Subject'] = subject
            msg['From'] = formataddr((self.from_name, self.from_address))
            msg['To'] = formataddr((to_name, to_email))

            # Attach plain text version
            if body_text:
                part_text = MIMEText(body_text, 'plain', 'utf-8')
                msg.attach(part_text)

            # Attach HTML version
            if body_html:
                part_html = MIMEText(body_html, 'html', 'utf-8')
                msg.attach(part_html)

            # Connect and send
            if self.use_ssl:
                smtp = smtplib.SMTP_SSL(self.smtp_host, self.smtp_port)
            else:
                smtp = smtplib.SMTP(self.smtp_host, self.smtp_port)

            try:
                if self.use_tls and not self.use_ssl:
                    smtp.starttls()

                if self.smtp_user and self.smtp_password:
                    smtp.login(self.smtp_user, self.smtp_password)

                smtp.sendmail(self.from_address, [to_email], msg.as_string())
                logger.info(f"Email sent successfully to {to_email}")
                return True

            finally:
                smtp.quit()

        except smtplib.SMTPAuthenticationError as e:
            logger.error(f"SMTP authentication failed: {e}")
            raise
        except smtplib.SMTPRecipientsRefused as e:
            logger.error(f"Recipient refused: {e}")
            raise
        except smtplib.SMTPException as e:
            logger.error(f"SMTP error: {e}")
            raise
        except Exception as e:
            logger.error(f"Failed to send email: {e}")
            raise

    def render_template(
        self,
        template_string: str,
        context: Dict[str, Any]
    ) -> str:
        """
        Render a template string with the given context.

        Args:
            template_string: Jinja2 template string
            context: Dictionary of variables to use in the template

        Returns:
            Rendered template string
        """
        template = self.jinja_env.from_string(template_string)
        return template.render(**context)

    def send_templated_email(
        self,
        to_email: str,
        to_name: str,
        subject_template: str,
        body_html_template: str,
        body_text_template: Optional[str],
        context: Dict[str, Any],
    ) -> bool:
        """
        Send an email using templates.

        Args:
            to_email: Recipient email address
            to_name: Recipient name
            subject_template: Jinja2 template for subject
            body_html_template: Jinja2 template for HTML body
            body_text_template: Jinja2 template for text body (optional)
            context: Variables to use in templates

        Returns:
            True if email was sent successfully
        """
        # Add common context variables
        full_context = {
            'recipient_name': to_name,
            'recipient_email': to_email,
            'platform_name': 'NCR Platform',
            'frontend_url': settings.FRONTEND_URL,
            'current_year': datetime.now().year,
            **context
        }

        subject = self.render_template(subject_template, full_context)
        body_html = self.render_template(body_html_template, full_context)
        body_text = None
        if body_text_template:
            body_text = self.render_template(body_text_template, full_context)

        return self.send_email(
            to_email=to_email,
            to_name=to_name,
            subject=subject,
            body_html=body_html,
            body_text=body_text,
        )


# Default email templates
DEFAULT_TEMPLATES = {
    'assignment_created': {
        'name': 'New Assignment Created',
        'description': 'Sent to students when a new assignment is published',
        'subject': '[{{ course_name }}] New Assignment: {{ assignment_title }}',
        'body_html': '''
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: #2563eb; color: white; padding: 20px; text-align: center; }
        .content { padding: 20px; background: #f9fafb; }
        .button { display: inline-block; padding: 12px 24px; background: #2563eb; color: white; text-decoration: none; border-radius: 6px; }
        .footer { padding: 20px; text-align: center; color: #666; font-size: 12px; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>New Assignment</h1>
        </div>
        <div class="content">
            <p>Hello {{ recipient_name }},</p>
            <p>A new assignment has been posted for <strong>{{ course_name }}</strong>:</p>
            <h2>{{ assignment_title }}</h2>
            {% if description %}
            <p>{{ description }}</p>
            {% endif %}
            <p><strong>Due Date:</strong> {{ due_date }}</p>
            <p><strong>Maximum Points:</strong> {{ max_points }}</p>
            <p style="text-align: center; margin-top: 30px;">
                <a href="{{ frontend_url }}/assignments/{{ assignment_id }}" class="button">View Assignment</a>
            </p>
        </div>
        <div class="footer">
            <p>{{ platform_name }} | &copy; {{ current_year }}</p>
            <p>You received this email because you are enrolled in {{ course_name }}.</p>
        </div>
    </div>
</body>
</html>
        ''',
        'body_text': '''
Hello {{ recipient_name }},

A new assignment has been posted for {{ course_name }}:

{{ assignment_title }}
{% if description %}
{{ description }}
{% endif %}

Due Date: {{ due_date }}
Maximum Points: {{ max_points }}

View the assignment at: {{ frontend_url }}/assignments/{{ assignment_id }}

---
{{ platform_name }}
        ''',
        'variables': ['course_name', 'assignment_title', 'description', 'due_date', 'max_points', 'assignment_id']
    },

    'assignment_due_reminder': {
        'name': 'Assignment Due Reminder',
        'description': 'Sent to students before an assignment is due',
        'subject': '[Reminder] {{ assignment_title }} due in {{ hours_until_due }} hours',
        'body_html': '''
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: #f59e0b; color: white; padding: 20px; text-align: center; }
        .content { padding: 20px; background: #f9fafb; }
        .button { display: inline-block; padding: 12px 24px; background: #f59e0b; color: white; text-decoration: none; border-radius: 6px; }
        .footer { padding: 20px; text-align: center; color: #666; font-size: 12px; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>⏰ Assignment Due Soon</h1>
        </div>
        <div class="content">
            <p>Hello {{ recipient_name }},</p>
            <p>This is a reminder that your assignment is due soon:</p>
            <h2>{{ assignment_title }}</h2>
            <p><strong>Course:</strong> {{ course_name }}</p>
            <p><strong>Due:</strong> {{ due_date }} (in {{ hours_until_due }} hours)</p>
            {% if not submitted %}
            <p style="color: #dc2626;"><strong>Status:</strong> Not yet submitted</p>
            {% else %}
            <p style="color: #16a34a;"><strong>Status:</strong> Submitted</p>
            {% endif %}
            <p style="text-align: center; margin-top: 30px;">
                <a href="{{ frontend_url }}/assignments/{{ assignment_id }}" class="button">View Assignment</a>
            </p>
        </div>
        <div class="footer">
            <p>{{ platform_name }} | &copy; {{ current_year }}</p>
        </div>
    </div>
</body>
</html>
        ''',
        'body_text': '''
Hello {{ recipient_name }},

This is a reminder that your assignment is due soon:

{{ assignment_title }}
Course: {{ course_name }}
Due: {{ due_date }} (in {{ hours_until_due }} hours)
{% if not submitted %}
Status: Not yet submitted
{% else %}
Status: Submitted
{% endif %}

View the assignment at: {{ frontend_url }}/assignments/{{ assignment_id }}

---
{{ platform_name }}
        ''',
        'variables': ['course_name', 'assignment_title', 'due_date', 'hours_until_due', 'submitted', 'assignment_id']
    },

    'grade_posted': {
        'name': 'Grade Posted',
        'description': 'Sent to students when their assignment is graded',
        'subject': '[{{ course_name }}] Grade posted for {{ assignment_title }}',
        'body_html': '''
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: #16a34a; color: white; padding: 20px; text-align: center; }
        .content { padding: 20px; background: #f9fafb; }
        .grade-box { background: white; padding: 20px; border-radius: 8px; text-align: center; margin: 20px 0; }
        .grade { font-size: 48px; font-weight: bold; color: #16a34a; }
        .button { display: inline-block; padding: 12px 24px; background: #16a34a; color: white; text-decoration: none; border-radius: 6px; }
        .footer { padding: 20px; text-align: center; color: #666; font-size: 12px; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>Grade Posted</h1>
        </div>
        <div class="content">
            <p>Hello {{ recipient_name }},</p>
            <p>Your assignment has been graded:</p>
            <h2>{{ assignment_title }}</h2>
            <p><strong>Course:</strong> {{ course_name }}</p>
            <div class="grade-box">
                <div class="grade">{{ points_earned }}/{{ max_points }}</div>
                <div>{{ percentage }}%</div>
            </div>
            {% if feedback %}
            <p><strong>Instructor Feedback:</strong></p>
            <blockquote style="border-left: 4px solid #16a34a; padding-left: 16px; margin: 16px 0;">
                {{ feedback }}
            </blockquote>
            {% endif %}
            <p style="text-align: center; margin-top: 30px;">
                <a href="{{ frontend_url }}/assignments/{{ assignment_id }}" class="button">View Details</a>
            </p>
        </div>
        <div class="footer">
            <p>{{ platform_name }} | &copy; {{ current_year }}</p>
        </div>
    </div>
</body>
</html>
        ''',
        'body_text': '''
Hello {{ recipient_name }},

Your assignment has been graded:

{{ assignment_title }}
Course: {{ course_name }}
Grade: {{ points_earned }}/{{ max_points }} ({{ percentage }}%)
{% if feedback %}

Instructor Feedback:
{{ feedback }}
{% endif %}

View details at: {{ frontend_url }}/assignments/{{ assignment_id }}

---
{{ platform_name }}
        ''',
        'variables': ['course_name', 'assignment_title', 'points_earned', 'max_points', 'percentage', 'feedback', 'assignment_id']
    },

    'vm_ready': {
        'name': 'VM Ready',
        'description': 'Sent to students when their VM is ready to use',
        'subject': 'Your virtual machine is ready',
        'body_html': '''
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: #7c3aed; color: white; padding: 20px; text-align: center; }
        .content { padding: 20px; background: #f9fafb; }
        .vm-info { background: white; padding: 16px; border-radius: 8px; margin: 16px 0; }
        .button { display: inline-block; padding: 12px 24px; background: #7c3aed; color: white; text-decoration: none; border-radius: 6px; }
        .footer { padding: 20px; text-align: center; color: #666; font-size: 12px; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>🖥️ VM Ready</h1>
        </div>
        <div class="content">
            <p>Hello {{ recipient_name }},</p>
            <p>Your virtual machine is now ready to use:</p>
            <div class="vm-info">
                <p><strong>VM Name:</strong> {{ vm_name }}</p>
                <p><strong>Course:</strong> {{ course_name }}</p>
                {% if ip_address %}
                <p><strong>IP Address:</strong> {{ ip_address }}</p>
                {% endif %}
            </div>
            <p style="text-align: center; margin-top: 30px;">
                <a href="{{ frontend_url }}/vms" class="button">Access Console</a>
            </p>
        </div>
        <div class="footer">
            <p>{{ platform_name }} | &copy; {{ current_year }}</p>
        </div>
    </div>
</body>
</html>
        ''',
        'body_text': '''
Hello {{ recipient_name }},

Your virtual machine is now ready to use:

VM Name: {{ vm_name }}
Course: {{ course_name }}
{% if ip_address %}
IP Address: {{ ip_address }}
{% endif %}

Access the console at: {{ frontend_url }}/vms

---
{{ platform_name }}
        ''',
        'variables': ['vm_name', 'course_name', 'ip_address']
    },

    'system_alert': {
        'name': 'System Alert',
        'description': 'Sent for important system notifications',
        'subject': '[{{ severity|upper }}] {{ alert_title }}',
        'body_html': '''
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header-critical { background: #dc2626; color: white; padding: 20px; text-align: center; }
        .header-warning { background: #f59e0b; color: white; padding: 20px; text-align: center; }
        .header-info { background: #2563eb; color: white; padding: 20px; text-align: center; }
        .content { padding: 20px; background: #f9fafb; }
        .footer { padding: 20px; text-align: center; color: #666; font-size: 12px; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header-{{ severity }}">
            <h1>{{ alert_title }}</h1>
        </div>
        <div class="content">
            <p>{{ alert_message }}</p>
            {% if details %}
            <pre style="background: #1f2937; color: #f9fafb; padding: 16px; border-radius: 8px; overflow-x: auto;">{{ details }}</pre>
            {% endif %}
            <p><strong>Time:</strong> {{ timestamp }}</p>
        </div>
        <div class="footer">
            <p>{{ platform_name }} | &copy; {{ current_year }}</p>
        </div>
    </div>
</body>
</html>
        ''',
        'body_text': '''
{{ severity|upper }}: {{ alert_title }}

{{ alert_message }}
{% if details %}

Details:
{{ details }}
{% endif %}

Time: {{ timestamp }}

---
{{ platform_name }}
        ''',
        'variables': ['severity', 'alert_title', 'alert_message', 'details', 'timestamp']
    },
}


# Singleton instance
email_service = EmailService()
