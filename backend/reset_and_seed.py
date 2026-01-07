#!/usr/bin/env python3
"""
Complete database reset and seed script for development.
This will:
1. Clear all environments, enrollments, courses, and users
2. Create test users (admin, instructor, student)
3. Create CS450 course with kalitest environment for student
"""

import sys
import os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.database import SessionLocal
from app.database.models import User, UserRole, Course, Enrollment, Environment, EnvironmentStatus
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

def reset_database():
    """Clear all relevant tables"""
    db = SessionLocal()

    try:
        logger.info("="*60)
        logger.info("RESETTING DATABASE")
        logger.info("="*60)

        # Delete in order due to foreign key constraints
        env_count = db.query(Environment).delete()
        logger.info(f"  Deleted {env_count} environments")

        enroll_count = db.query(Enrollment).delete()
        logger.info(f"  Deleted {enroll_count} enrollments")

        course_count = db.query(Course).delete()
        logger.info(f"  Deleted {course_count} courses")

        user_count = db.query(User).delete()
        logger.info(f"  Deleted {user_count} users")

        db.commit()
        logger.info("✓ Database reset complete")

    except Exception as e:
        logger.error(f"Error resetting database: {e}")
        db.rollback()
        raise
    finally:
        db.close()

def seed_users():
    """Create test users"""
    db = SessionLocal()

    try:
        logger.info("\n" + "="*60)
        logger.info("CREATING USERS")
        logger.info("="*60)

        # Admin
        admin = User(
            username="admin",
            password="admin",
            email="admin@ncr.edu",
            first_name="Admin",
            last_name="User",
            role=UserRole.ADMIN,
            is_active=True
        )
        db.add(admin)
        logger.info("  ✓ Created admin user")

        # Instructor
        instructor = User(
            username="instructor",
            password="instructor",
            email="instructor@ncr.edu",
            first_name="Jane",
            last_name="Instructor",
            role=UserRole.INSTRUCTOR,
            is_active=True
        )
        db.add(instructor)
        logger.info("  ✓ Created instructor user")

        # Student
        student = User(
            username="student",
            password="student",
            email="student@ncr.edu",
            first_name="John",
            last_name="Student",
            role=UserRole.STUDENT,
            is_active=True
        )
        db.add(student)
        logger.info("  ✓ Created student user")

        db.commit()
        return admin, instructor, student

    except Exception as e:
        logger.error(f"Error creating users: {e}")
        db.rollback()
        raise
    finally:
        db.close()

def seed_course_and_environment():
    """Create CS450 course with kalitest environment"""
    db = SessionLocal()

    try:
        logger.info("\n" + "="*60)
        logger.info("CREATING COURSE AND ENVIRONMENT")
        logger.info("="*60)

        # Get users
        instructor = db.query(User).filter(User.username == "instructor").first()
        student = db.query(User).filter(User.username == "student").first()

        # Create CS450 course
        cs450 = Course(
            course_name="CS450",
            semester="Fall",
            year=2025,
            instructor_id=instructor.id,
            is_active=True
        )
        db.add(cs450)
        db.commit()
        db.refresh(cs450)
        logger.info(f"  ✓ Created course: CS450 (ID: {cs450.id})")

        # Enroll student
        enrollment = Enrollment(
            student_id=student.id,
            course_id=cs450.id,
            is_active=True
        )
        db.add(enrollment)
        db.commit()
        logger.info(f"  ✓ Enrolled student in CS450")

        # Create kalitest environment
        env = Environment(
            student_id=student.id,
            course_id=cs450.id,
            instance_name="kalitest",
            vmid=951,
            status=EnvironmentStatus.STOPPED,
            vm_type="lxc",
            ip_address="192.168.102.90",
            node="pve6",
            connection_type="ssh",
            ssh_port=22,
            ssh_username="jake",
            ssh_password="jake",
        )
        db.add(env)
        db.commit()
        db.refresh(env)
        logger.info(f"  ✓ Created environment: kalitest (ID: {env.id})")

        # Print summary
        logger.info("\n" + "="*60)
        logger.info("✅ SEEDING COMPLETE!")
        logger.info("="*60)
        logger.info("\nLogin Credentials:")
        logger.info("-"*40)
        logger.info("  Username: student")
        logger.info("  Password: student")
        logger.info("\nEnvironment Details:")
        logger.info("-"*40)
        logger.info(f"  Course: CS450 (ID: {cs450.id})")
        logger.info(f"  Environment: kalitest (ID: {env.id})")
        logger.info(f"  VM Type: lxc")
        logger.info(f"  VMID: 951")
        logger.info(f"  Node: pve6")
        logger.info(f"  IP: 192.168.102.90")
        logger.info(f"  SSH: jake@192.168.102.90:22")
        logger.info("\nNext Steps:")
        logger.info("-"*40)
        logger.info("1. Start the LXC: pct start 951")
        logger.info("2. Clear browser localStorage")
        logger.info("3. Login with student:student")
        logger.info("4. Select CS450 environment")

    except Exception as e:
        logger.error(f"Error creating course/environment: {e}")
        db.rollback()
        raise
    finally:
        db.close()

if __name__ == "__main__":
    print("\n⚠️  WARNING: This will DELETE all users, courses, and environments!")
    confirm = input("Type 'yes' to continue: ").strip().lower()

    if confirm != 'yes':
        print("Cancelled.")
        sys.exit(0)

    reset_database()
    seed_users()
    seed_course_and_environment()
