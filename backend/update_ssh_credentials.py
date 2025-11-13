#!/usr/bin/env python3
"""
Quick script to update SSH credentials for environments
Usage: python update_ssh_credentials.py
"""

import sys
from pathlib import Path

# Add parent directory to path
sys.path.insert(0, str(Path(__file__).parent))

from app.database import SessionLocal
from app.database.models import Environment

def update_ssh_credentials():
    """Update SSH credentials for environments"""
    db = SessionLocal()

    try:
        # Get all environments
        environments = db.query(Environment).all()

        print(f"Found {len(environments)} environment(s)")
        print("\nCurrent SSH credentials:")
        print("-" * 80)

        for env in environments:
            print(f"ID: {env.id}")
            print(f"  Name: {env.instance_name}")
            print(f"  IP: {env.ip_address}")
            print(f"  SSH Username: {env.ssh_username or '(not set)'}")
            print(f"  SSH Password: {'*' * len(env.ssh_password) if env.ssh_password else '(not set)'}")
            print()

        # Ask user what to update
        env_id = input("Enter environment ID to update (or 'all' for all): ").strip()

        if env_id.lower() == 'all':
            envs_to_update = environments
        else:
            try:
                env_id_int = int(env_id)
                envs_to_update = [e for e in environments if e.id == env_id_int]
                if not envs_to_update:
                    print(f"Environment {env_id_int} not found!")
                    return
            except ValueError:
                print("Invalid input!")
                return

        # Get new credentials
        new_username = input("Enter SSH username: ").strip()
        new_password = input("Enter SSH password: ").strip()

        if not new_username or not new_password:
            print("Username and password cannot be empty!")
            return

        # Update environments
        for env in envs_to_update:
            env.ssh_username = new_username
            env.ssh_password = new_password
            print(f"✓ Updated environment {env.id}: {env.instance_name}")

        db.commit()
        print(f"\n✅ Successfully updated {len(envs_to_update)} environment(s)!")
        print("\nYou can now connect to SSH with these credentials.")

    except Exception as e:
        print(f"❌ Error: {e}")
        db.rollback()
    finally:
        db.close()

if __name__ == "__main__":
    print("=" * 80)
    print("SSH CREDENTIALS UPDATE SCRIPT")
    print("=" * 80)
    print()
    update_ssh_credentials()
