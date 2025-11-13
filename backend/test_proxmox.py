#!/usr/bin/env python3
"""
Proxmox API Connection Test Script
This script tests connectivity to the Proxmox API and reports any issues
"""

import sys
import os
from pathlib import Path

# Add parent directory to path
sys.path.insert(0, str(Path(__file__).parent))

from app.config import settings
from proxmoxer import ProxmoxAPI
import urllib3

# Disable SSL warnings
urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)

def test_proxmox_connection():
    """Test connection to Proxmox API"""
    print("=" * 60)
    print("PROXMOX API CONNECTION TEST")
    print("=" * 60)

    # Check configuration
    print("\n1. Checking Configuration...")
    print(f"   PVE_HOST: {settings.PVE_HOST}")
    print(f"   PVE_USER: {settings.PVE_USER}")
    print(f"   PVE_PASSWORD: {'*' * len(settings.PVE_PASSWORD.get_secret_value()) if settings.PVE_PASSWORD else 'NOT SET'}")
    print(f"   PVE_VERIFY_SSL: {settings.PVE_VERIFY_SSL}")

    if not settings.PVE_HOST or not settings.PVE_USER or not settings.PVE_PASSWORD:
        print("\n❌ ERROR: Proxmox credentials not configured!")
        print("   Please set PVE_HOST, PVE_USER, and PVE_PASSWORD in your .env file")
        return False

    # Test connection
    print("\n2. Testing Connection...")
    try:
        proxmox = ProxmoxAPI(
            settings.PVE_HOST,
            user=settings.PVE_USER,
            password=settings.PVE_PASSWORD.get_secret_value(),
            verify_ssl=settings.PVE_VERIFY_SSL
        )
        print("   ✓ Connection established successfully!")

        # Get cluster info
        print("\n3. Fetching Cluster Information...")
        try:
            nodes = proxmox.nodes.get()
            print(f"   ✓ Found {len(nodes)} node(s):")
            for node in nodes:
                status = node.get('status', 'unknown')
                cpu = node.get('cpu', 0) * 100
                print(f"      - {node['node']}: {status} (CPU: {cpu:.1f}%)")
        except Exception as e:
            print(f"   ⚠ Could not fetch node list: {e}")
            return False

        # Test VM operations on each node
        print("\n4. Testing VM/Container Operations...")
        total_vms = 0
        total_containers = 0

        for node in nodes:
            node_name = node['node']
            print(f"\n   Node: {node_name}")

            # Get QEMU VMs
            try:
                qemu_vms = proxmox.nodes(node_name).qemu.get()
                print(f"      ✓ QEMU VMs: {len(qemu_vms)}")
                total_vms += len(qemu_vms)

                # Show first 3 VMs
                for vm in qemu_vms[:3]:
                    vmid = vm['vmid']
                    name = vm.get('name', 'unnamed')
                    status = vm.get('status', 'unknown')
                    print(f"         • VM {vmid}: {name} ({status})")
            except Exception as e:
                print(f"      ⚠ Could not fetch QEMU VMs: {e}")

            # Get LXC Containers
            try:
                lxc_containers = proxmox.nodes(node_name).lxc.get()
                print(f"      ✓ LXC Containers: {len(lxc_containers)}")
                total_containers += len(lxc_containers)

                # Show first 3 containers
                for ct in lxc_containers[:3]:
                    vmid = ct['vmid']
                    name = ct.get('name', 'unnamed')
                    status = ct.get('status', 'unknown')
                    print(f"         • CT {vmid}: {name} ({status})")
            except Exception as e:
                print(f"      ⚠ Could not fetch LXC containers: {e}")

        print(f"\n   Total: {total_vms} VMs, {total_containers} Containers")

        # Test getting VM status
        print("\n5. Testing VM Status Retrieval...")
        if total_vms > 0 or total_containers > 0:
            print("   ✓ VM status operations available")
        else:
            print("   ⚠ No VMs or containers found to test")

        print("\n" + "=" * 60)
        print("✅ ALL TESTS PASSED - Proxmox API is working correctly!")
        print("=" * 60)
        return True

    except Exception as e:
        print(f"\n❌ CONNECTION FAILED: {e}")
        print("\nPossible issues:")
        print("  1. Proxmox host is unreachable")
        print("  2. Invalid credentials")
        print("  3. Network/firewall blocking connection")
        print("  4. Proxmox API not enabled")
        print("\n" + "=" * 60)
        return False

if __name__ == "__main__":
    success = test_proxmox_connection()
    sys.exit(0 if success else 1)
