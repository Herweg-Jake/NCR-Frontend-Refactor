#!/usr/bin/env python3
"""
Interactive script to add a Proxmox-managed VM/container to the database
This is for REAL VMs managed by Proxmox (not standalone test machines)

Usage: python add_proxmox_vm.py
"""

import sys
from pathlib import Path

# Add parent directory to path
sys.path.insert(0, str(Path(__file__).parent))

from app.database import SessionLocal
from app.database.models import Environment, EnvironmentStatus, User, Course
from app.config import settings
from proxmoxer import ProxmoxAPI
from sqlalchemy import func

def get_proxmox_api():
    """Connect to Proxmox API"""
    try:
        return ProxmoxAPI(
            settings.PVE_HOST,
            user=settings.PVE_USER,
            password=settings.PVE_PASSWORD.get_secret_value(),
            verify_ssl=False
        )
    except Exception as e:
        print(f"❌ Could not connect to Proxmox: {e}")
        print(f"   Check PVE_HOST, PVE_USER, PVE_PASSWORD in .env")
        return None

def list_proxmox_vms(proxmox):
    """List all VMs and containers from Proxmox"""
    print("\n" + "=" * 80)
    print("AVAILABLE VMs/CONTAINERS IN PROXMOX")
    print("=" * 80)

    try:
        nodes = proxmox.nodes.get()
        all_vms = []

        for node_info in nodes:
            node_name = node_info['node']
            print(f"\n📍 Node: {node_name}")
            print("-" * 80)

            # Get QEMU VMs
            try:
                qemu_vms = proxmox.nodes(node_name).qemu.get()
                for vm in qemu_vms:
                    status = vm.get('status', 'unknown')
                    name = vm.get('name', 'unnamed')
                    vmid = vm['vmid']
                    is_template = vm.get('template', 0) == 1

                    if not is_template:  # Skip templates
                        print(f"  QEMU VM  | ID: {vmid:5d} | {name:30s} | Status: {status}")
                        all_vms.append({
                            'node': node_name,
                            'vmid': vmid,
                            'name': name,
                            'type': 'qemu',
                            'status': status
                        })
            except Exception as e:
                print(f"  ⚠ Could not fetch QEMU VMs: {e}")

            # Get LXC containers
            try:
                lxc_containers = proxmox.nodes(node_name).lxc.get()
                for ct in lxc_containers:
                    status = ct.get('status', 'unknown')
                    name = ct.get('name', 'unnamed')
                    vmid = ct['vmid']
                    is_template = ct.get('template', 0) == 1

                    if not is_template:  # Skip templates
                        print(f"  LXC CT   | ID: {vmid:5d} | {name:30s} | Status: {status}")
                        all_vms.append({
                            'node': node_name,
                            'vmid': vmid,
                            'name': name,
                            'type': 'lxc',
                            'status': status
                        })
            except Exception as e:
                print(f"  ⚠ Could not fetch LXC containers: {e}")

        return all_vms
    except Exception as e:
        print(f"❌ Error listing VMs: {e}")
        return []

def get_vm_details(proxmox, node, vmid, vm_type):
    """Get VM IP address and other details from Proxmox"""
    try:
        if vm_type == 'lxc':
            config = proxmox.nodes(node).lxc(vmid).config.get()
            # Try to get IP from agent
            try:
                interfaces = proxmox.nodes(node).lxc(vmid).interfaces.get()
                for iface in interfaces:
                    if iface.get('name') == 'eth0' and iface.get('inet'):
                        return iface['inet'].split('/')[0]
            except:
                pass
        else:
            config = proxmox.nodes(node).qemu(vmid).config.get()
            # Try to get IP from agent
            try:
                agent_info = proxmox.nodes(node).qemu(vmid).agent('network-get-interfaces').get()
                for iface in agent_info.get('result', []):
                    if iface.get('name') == 'eth0':
                        for ip_addr in iface.get('ip-addresses', []):
                            if ip_addr.get('ip-address-type') == 'ipv4':
                                return ip_addr.get('ip-address')
            except:
                pass

        return None
    except Exception as e:
        return None

def add_proxmox_vm():
    """Interactively add a Proxmox VM to database"""
    db = SessionLocal()

    try:
        print("=" * 80)
        print("ADD PROXMOX-MANAGED VM/CONTAINER")
        print("=" * 80)

        # Connect to Proxmox
        print("\n1. Connecting to Proxmox...")
        proxmox = get_proxmox_api()
        if not proxmox:
            return

        print(f"   ✓ Connected to {settings.PVE_HOST}")

        # List all VMs
        all_vms = list_proxmox_vms(proxmox)
        if not all_vms:
            print("No VMs found in Proxmox!")
            return

        # Show available students
        print("\n" + "=" * 80)
        print("AVAILABLE STUDENTS")
        print("=" * 80)
        students = db.query(User).filter(User.role == 'STUDENT').all()
        for student in students:
            print(f"  ID: {student.id:3d} | {student.username:15s} | {student.first_name} {student.last_name}")

        student_id = int(input("\nEnter student ID: ").strip())

        # Show available courses
        print("\n" + "=" * 80)
        print("AVAILABLE COURSES")
        print("=" * 80)
        courses = db.query(Course).filter(Course.is_active == True).all()
        for course in courses:
            print(f"  ID: {course.id:3d} | {course.course_name}")

        course_id = int(input("\nEnter course ID: ").strip())

        # Select VM from Proxmox
        print("\n" + "=" * 80)
        print("VM/CONTAINER DETAILS")
        print("=" * 80)

        node = input("Enter Proxmox node name (e.g., 'pve', 'pve6'): ").strip()
        vmid = int(input("Enter VM ID from Proxmox: ").strip())
        vm_type = input("Enter type (qemu/lxc): ").strip().lower()

        if vm_type not in ['qemu', 'lxc']:
            print("❌ Invalid type. Must be 'qemu' or 'lxc'")
            return

        # Get VM name
        instance_name = input("Enter display name for this environment: ").strip()

        # Try to auto-detect IP
        print("\nAttempting to detect IP address from Proxmox...")
        ip_address = get_vm_details(proxmox, node, vmid, vm_type)
        if ip_address:
            print(f"   ✓ Detected IP: {ip_address}")
            use_detected = input("   Use this IP? (yes/no): ").strip().lower()
            if use_detected != 'yes':
                ip_address = input("   Enter IP address manually: ").strip()
        else:
            print("   ⚠ Could not auto-detect IP")
            ip_address = input("   Enter IP address: ").strip()

        # Connection type
        print("\nConnection type:")
        print("  1. SSH (for LXC containers and Linux VMs)")
        print("  2. VNC (for graphical desktops)")
        print("  3. RDP (for Windows VMs - future)")
        conn_choice = input("Enter choice (1/2/3): ").strip()

        connection_type = {'1': 'ssh', '2': 'vnc', '3': 'rdp'}.get(conn_choice, 'ssh')

        # SSH credentials if SSH
        ssh_username = None
        ssh_password = None
        ssh_port = 22

        if connection_type == 'ssh':
            print("\nSSH Credentials:")
            ssh_username = input("  SSH username: ").strip()
            ssh_password = input("  SSH password: ").strip()
            ssh_port = int(input("  SSH port (default 22): ").strip() or "22")

        # Confirm
        print("\n" + "=" * 80)
        print("SUMMARY")
        print("=" * 80)
        print(f"Student ID: {student_id}")
        print(f"Course ID: {course_id}")
        print(f"Display Name: {instance_name}")
        print(f"Proxmox Node: {node}")
        print(f"VM ID: {vmid}")
        print(f"VM Type: {vm_type}")
        print(f"IP Address: {ip_address}")
        print(f"Connection Type: {connection_type}")
        if connection_type == 'ssh':
            print(f"SSH Username: {ssh_username}")
            print(f"SSH Port: {ssh_port}")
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
            vm_type=vm_type,
            ip_address=ip_address,
            vmid=vmid,
            node=node,  # Real Proxmox node name
            connection_type=connection_type,
            ssh_username=ssh_username,
            ssh_password=ssh_password,
            ssh_port=ssh_port,
            created_date=func.now(),
            last_accessed=func.now()
        )

        db.add(new_env)
        db.commit()
        db.refresh(new_env)

        print()
        print("=" * 80)
        print("✅ PROXMOX VM ENVIRONMENT CREATED SUCCESSFULLY!")
        print("=" * 80)
        print(f"Environment ID: {new_env.id}")
        print(f"Name: {new_env.instance_name}")
        print(f"Proxmox: {node} / VM {vmid}")
        print(f"Console Type: {connection_type}")
        print()
        print("Next steps:")
        print("1. Refresh your frontend to see the new environment")
        print("2. Try starting/stopping the VM from the dashboard")
        if connection_type == 'ssh':
            print("3. Test SSH connection from the console")
        else:
            print("3. Test VNC connection from the console")
        print()

    except ValueError as e:
        print(f"❌ Invalid input: {e}")
    except Exception as e:
        print(f"❌ Error: {e}")
        import traceback
        traceback.print_exc()
        db.rollback()
    finally:
        db.close()

if __name__ == "__main__":
    add_proxmox_vm()
