#!/usr/bin/env python3
"""
Seed database with test user jake and Kali LXC environment
"""

import sys
import os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.database import SessionLocal
from app.database.models import User, UserRole, Course, Enrollment, Environment, EnvironmentStatus
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

def seed_jake_test_environment():
    """Create test user jake with Kali LXC environment"""
    db = SessionLocal()

    try:
        logger.info("="*60)
        logger.info("Seeding Jake's Test Environment")
        logger.info("="*60)

        # 1. Create or get user jake
        logger.info("\n1. Setting up user 'jake'...")
        jake = db.query(User).filter(User.username == "jake").first()

        if jake:
            logger.info("   ✓ User 'jake' already exists")
        else:
            jake = User(
                username="jake",
                password="jake",  # Plain text for dev mode
                email="jake@test.edu",
                first_name="Jake",
                last_name="Student",
                role=UserRole.STUDENT,
                is_active=True
            )
            db.add(jake)
            db.commit()
            db.refresh(jake)
            logger.info("   ✓ Created user 'jake'")

        # 2. Create or get course CS450
        logger.info("\n2. Setting up course 'CS450'...")
        cs450 = db.query(Course).filter(Course.course_name == "CS450").first()

        if cs450:
            logger.info("   ✓ Course 'CS450' already exists")
        else:
            # Get instructor (admin or first instructor)
            instructor = db.query(User).filter(User.role == UserRole.INSTRUCTOR).first()
            if not instructor:
                # Create a default instructor if none exists
                instructor = User(
                    username="instructor",
                    password="instructor",
                    email="instructor@test.edu",
                    first_name="Default",
                    last_name="Instructor",
                    role=UserRole.INSTRUCTOR,
                    is_active=True
                )
                db.add(instructor)
                db.commit()
                db.refresh(instructor)
                logger.info("   ✓ Created default instructor")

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
            logger.info("   ✓ Created course 'CS450'")

        # 3. Enroll jake in CS450
        logger.info("\n3. Enrolling jake in CS450...")
        enrollment = db.query(Enrollment).filter(
            Enrollment.student_id == jake.id,
            Enrollment.course_id == cs450.id
        ).first()

        if enrollment:
            logger.info("   ✓ Jake already enrolled in CS450")
        else:
            enrollment = Enrollment(
                student_id=jake.id,
                course_id=cs450.id,
                is_active=True
            )
            db.add(enrollment)
            db.commit()
            logger.info("   ✓ Enrolled jake in CS450")

        # 4. Create environment for jake's Kali LXC
        logger.info("\n4. Creating Kali LXC environment...")

        # Check if environment already exists
        existing_env = db.query(Environment).filter(
            Environment.student_id == jake.id,
            Environment.course_id == cs450.id,
            Environment.instance_name == "kalitest"
        ).first()

        if existing_env:
            logger.info("   ⚠ Environment 'kalitest' already exists, updating...")
            env = existing_env
        else:
            env = Environment(
                student_id=jake.id,
                course_id=cs450.id,
                instance_name="kalitest",
                vmid=951,
                status=EnvironmentStatus.STOPPED,  # Will be started manually
            )
            db.add(env)
            logger.info("   ✓ Created new environment 'kalitest'")

        # Set all connection details
        env.vm_type = "lxc"
        env.ip_address = "192.168.102.90"
        env.node = "pve"  # Update this to your actual Proxmox node name if different

        # SSH connection configuration
        env.connection_type = "ssh"
        env.ssh_port = 22
        env.ssh_username = "root"  # Default for LXC, change if needed
        env.ssh_password = "kali"  # Change to actual password

        # Optional: VNC and RDP ports (not used for LXC but good to have)
        env.vnc_port = 5900
        env.rdp_port = 3389

        db.commit()
        db.refresh(env)

        logger.info("\n" + "="*60)
        logger.info("✅ Test Environment Created Successfully!")
        logger.info("="*60)
        logger.info("\nEnvironment Details:")
        logger.info(f"  Student: {jake.username} (ID: {jake.id})")
        logger.info(f"  Course: {cs450.course_name} (ID: {cs450.id})")
        logger.info(f"  Environment ID: {env.id}")
        logger.info(f"  Name: {env.instance_name}")
        logger.info(f"  Type: {env.vm_type}")
        logger.info(f"  VMID: {env.vmid}")
        logger.info(f"  Node: {env.node}")
        logger.info(f"  IP Address: {env.ip_address}")
        logger.info(f"  Connection Type: {env.connection_type}")
        logger.info(f"  SSH Username: {env.ssh_username}")
        logger.info(f"  SSH Port: {env.ssh_port}")
        logger.info(f"  Status: {env.status.value}")

        logger.info("\n" + "="*60)
        logger.info("Login Credentials")
        logger.info("="*60)
        logger.info("Web Portal:")
        logger.info(f"  Username: {jake.username}")
        logger.info(f"  Password: {jake.password}")
        logger.info("")
        logger.info("SSH to Container:")
        logger.info(f"  ssh {env.ssh_username}@{env.ip_address}")
        logger.info(f"  Password: {env.ssh_password}")

        logger.info("\n" + "="*60)
        logger.info("Next Steps")
        logger.info("="*60)
        logger.info("1. Start the LXC container:")
        logger.info(f"   pct start {env.vmid}")
        logger.info("")
        logger.info("2. Test SSH connection:")
        logger.info(f"   ssh {env.ssh_username}@{env.ip_address}")
        logger.info("")
        logger.info("3. Login to web portal:")
        logger.info("   http://localhost:3000/login")
        logger.info(f"   Username: {jake.username}")
        logger.info(f"   Password: {jake.password}")
        logger.info("")
        logger.info("4. Click 'Console' on kalitest to access SSH terminal")

        return True

    except Exception as e:
        logger.error(f"Error seeding database: {e}")
        import traceback
        logger.error(traceback.format_exc())
        db.rollback()
        return False
    finally:
        db.close()

if __name__ == "__main__":
    success = seed_jake_test_environment()
    sys.exit(0 if success else 1)
