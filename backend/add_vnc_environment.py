#!/usr/bin/env python3
"""
Interactive script to add a VNC test environment to the database
Usage: python add_vnc_environment.py
"""

import sys
from pathlib import Path

# Add parent directory to path
sys.path.insert(0, str(Path(__file__).parent))

from app.database import SessionLocal
from app.database.models import Environment, EnvironmentStatus, User, Course
from sqlalchemy import func

def add_vnc_environment():
    """Interactively add a VNC environment"""
    db = SessionLocal()

    try:
        print("=" * 80)
        print("ADD VNC TEST ENVIRONMENT")
        print("=" * 80)
        print()

        # Show available students
        students = db.query(User).filter(User.role == 'STUDENT').all()
        print("Available Students:")
        print("-" * 40)
        for student in students:
            print(f"  ID: {student.id:3d} | {student.username:15s} | {student.first_name} {student.last_name}")
        print()

        student_id = int(input("Enter student ID: ").strip())

        # Show available courses
        courses = db.query(Course).filter(Course.is_active == True).all()
        print("\nAvailable Courses:")
        print("-" * 40)
        for course in courses:
            print(f"  ID: {course.id:3d} | {course.course_name}")
        print()

        course_id = int(input("Enter course ID: ").strip())

        # Get environment details
        print("\nEnvironment Details:")
        print("-" * 40)
        instance_name = input("Instance name (e.g., 'VNC Test Machine'): ").strip()
        ip_address = input("IP address of test machine: ").strip()
        vnc_port = int(input("VNC port (default 5901): ").strip() or "5901")

        # Generate unique VMID
        max_vmid = db.query(func.max(Environment.vmid)).scalar() or 9000
        vmid = max_vmid + 1
        print(f"Auto-generated VMID: {vmid}")

        # Confirm
        print("\n" + "=" * 80)
        print("SUMMARY")
        print("=" * 80)
        print(f"Student ID: {student_id}")
        print(f"Course ID: {course_id}")
        print(f"Name: {instance_name}")
        print(f"IP: {ip_address}")
        print(f"VNC Port: {vnc_port}")
        print(f"VMID: {vmid}")
        print(f"Node: standalone")
        print(f"Connection Type: vnc")
        print()

        confirm = input("Create this environment? (yes/no): ").strip().lower()

        if confirm != 'yes':
            print("Cancelled.")
            return

        # Create environment
        new_env = Environment(
            student_id=student_id,
            course_id=course_id,
            instance_name=instance_name,
            status=EnvironmentStatus.STOPPED,
            vm_type='qemu',
            ip_address=ip_address,
            vmid=vmid,
            node='standalone',
            connection_type='vnc',
            vnc_port=vnc_port,
            created_date=func.now(),
            last_accessed=func.now()
        )

        db.add(new_env)
        db.commit()
        db.refresh(new_env)

        print()
        print("=" * 80)
        print("✅ VNC ENVIRONMENT CREATED SUCCESSFULLY!")
        print("=" * 80)
        print(f"Environment ID: {new_env.id}")
        print(f"Name: {new_env.instance_name}")
        print(f"Connection URL: ws://your-backend:8000/api/v1/vm/vnc/{new_env.id}")
        print()
        print("Next steps:")
        print("1. Make sure VNC server is running on the test machine:")
        print(f"   vncserver :1 -geometry 1920x1080 -depth 24")
        print("2. Verify port {vnc_port} is accessible from the backend")
        print("3. Refresh your frontend to see the new environment")
        print()

    except ValueError as e:
        print(f"❌ Invalid input: {e}")
    except Exception as e:
        print(f"❌ Error: {e}")
        db.rollback()
    finally:
        db.close()

if __name__ == "__main__":
    add_vnc_environment()
