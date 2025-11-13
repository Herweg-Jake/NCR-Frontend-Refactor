#!/usr/bin/env python3
"""
Database seeding script for creating test users in development
Run this to create admin, instructor, and student test accounts
"""

import sys
import os

# Add parent directory to path to import app modules
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.database import SessionLocal
from app.database.models import User, UserRole, Course, Enrollment
from sqlalchemy.exc import IntegrityError
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

def create_test_users():
    """Create test users for development"""
    db = SessionLocal()

    users_created = 0
    users_skipped = 0

    test_users = [
        {
            "username": "admin",
            "password": "admin",
            "email": "admin@ncr.edu",
            "first_name": "Admin",
            "last_name": "User",
            "role": UserRole.ADMIN,
        },
        {
            "username": "instructor",
            "password": "instructor",
            "email": "instructor@ncr.edu",
            "first_name": "Jane",
            "last_name": "Instructor",
            "role": UserRole.INSTRUCTOR,
        },
        {
            "username": "instructor2",
            "password": "instructor2",
            "email": "instructor2@ncr.edu",
            "first_name": "Bob",
            "last_name": "Teacher",
            "role": UserRole.INSTRUCTOR,
        },
        {
            "username": "student",
            "password": "student",
            "email": "student@ncr.edu",
            "first_name": "John",
            "last_name": "Student",
            "role": UserRole.STUDENT,
        },
        {
            "username": "student2",
            "password": "student2",
            "email": "student2@ncr.edu",
            "first_name": "Alice",
            "last_name": "Smith",
            "role": UserRole.STUDENT,
        },
        {
            "username": "student3",
            "password": "student3",
            "email": "student3@ncr.edu",
            "first_name": "Mike",
            "last_name": "Johnson",
            "role": UserRole.STUDENT,
        },
    ]

    try:
        for user_data in test_users:
            # Check if user already exists
            existing_user = db.query(User).filter(User.username == user_data["username"]).first()

            if existing_user:
                logger.info(f"User '{user_data['username']}' already exists, skipping...")
                users_skipped += 1
                continue

            # Create new user
            new_user = User(
                username=user_data["username"],
                password=user_data["password"],  # Plain text for dev mode
                email=user_data["email"],
                first_name=user_data["first_name"],
                last_name=user_data["last_name"],
                role=user_data["role"],
                is_active=True
            )

            db.add(new_user)
            db.commit()
            logger.info(f"✓ Created user: {user_data['username']} (role: {user_data['role'].value})")
            users_created += 1

        logger.info(f"\n{'='*60}")
        logger.info(f"Seeding complete!")
        logger.info(f"Users created: {users_created}")
        logger.info(f"Users skipped (already exist): {users_skipped}")
        logger.info(f"{'='*60}\n")

        logger.info("Test Accounts:")
        logger.info("-" * 60)
        logger.info("Admin Login:")
        logger.info("  Username: admin")
        logger.info("  Password: admin")
        logger.info("")
        logger.info("Instructor Login:")
        logger.info("  Username: instructor")
        logger.info("  Password: instructor")
        logger.info("")
        logger.info("Student Login:")
        logger.info("  Username: student")
        logger.info("  Password: student")
        logger.info("-" * 60)

    except IntegrityError as e:
        logger.error(f"Database integrity error: {e}")
        db.rollback()
    except Exception as e:
        logger.error(f"Error seeding users: {e}")
        db.rollback()
    finally:
        db.close()

def create_test_course():
    """Create a test course with enrollment"""
    db = SessionLocal()

    try:
        # Get instructor and students
        instructor = db.query(User).filter(User.username == "instructor").first()
        student1 = db.query(User).filter(User.username == "student").first()
        student2 = db.query(User).filter(User.username == "student2").first()
        student3 = db.query(User).filter(User.username == "student3").first()

        if not instructor:
            logger.warning("Instructor not found, skipping course creation")
            return

        # Check if test course already exists
        existing_course = db.query(Course).filter(Course.course_name == "CS 302 - Network Security").first()

        if existing_course:
            logger.info("Test course already exists, skipping...")
            return

        # Create test course
        test_course = Course(
            course_name="CS 302 - Network Security",
            semester="Fall",
            year=2025,
            instructor_id=instructor.id,
            is_active=True
        )

        db.add(test_course)
        db.commit()
        db.refresh(test_course)

        logger.info(f"✓ Created course: {test_course.course_name}")

        # Enroll students
        students = [s for s in [student1, student2, student3] if s]
        for student in students:
            enrollment = Enrollment(
                student_id=student.id,
                course_id=test_course.id,
                is_active=True
            )
            db.add(enrollment)

        db.commit()
        logger.info(f"✓ Enrolled {len(students)} students in the course")

    except Exception as e:
        logger.error(f"Error creating test course: {e}")
        db.rollback()
    finally:
        db.close()

if __name__ == "__main__":
    logger.info("Starting database seeding...")
    logger.info("Creating test users...")
    create_test_users()

    logger.info("\nCreating test course...")
    create_test_course()

    logger.info("\n✅ Database seeding completed!")
    logger.info("\nYou can now login with the test accounts.")
    logger.info("Frontend URL: Check your npm run dev output for the actual port")
    logger.info("  (Usually http://localhost:3000 or http://localhost:5173)")
