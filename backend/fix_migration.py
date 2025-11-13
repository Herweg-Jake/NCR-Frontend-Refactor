#!/usr/bin/env python3
"""
Fix migration - Add console connection fields manually
"""

import sys
import os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.database import SessionLocal
from sqlalchemy import text, inspect
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

def column_exists(engine, table_name, column_name):
    """Check if a column exists in a table"""
    inspector = inspect(engine)
    columns = [col['name'] for col in inspector.get_columns(table_name)]
    return column_name in columns

def run_fixed_migration():
    """Add console connection fields to environments table"""
    db = SessionLocal()
    engine = db.get_bind()

    try:
        logger.info("Checking current environment table structure...")

        # Define the columns we need to add
        columns_to_add = [
            ("connection_type", "VARCHAR(20) DEFAULT 'vnc'"),
            ("ssh_port", "INTEGER DEFAULT 22"),
            ("ssh_username", "VARCHAR(100)"),
            ("ssh_password", "VARCHAR(255)"),
            ("rdp_port", "INTEGER DEFAULT 3389"),
            ("vnc_port", "INTEGER DEFAULT 5900"),
        ]

        added_count = 0
        skipped_count = 0

        for column_name, column_def in columns_to_add:
            if column_exists(engine, 'environments', column_name):
                logger.info(f"✓ Column '{column_name}' already exists, skipping")
                skipped_count += 1
            else:
                logger.info(f"Adding column '{column_name}'...")
                sql = f"ALTER TABLE environments ADD COLUMN {column_name} {column_def}"
                db.execute(text(sql))
                db.commit()
                logger.info(f"✓ Added column '{column_name}'")
                added_count += 1

        logger.info(f"\n{'='*60}")
        logger.info(f"Summary: Added {added_count} columns, skipped {skipped_count} existing")
        logger.info(f"{'='*60}\n")

        # Now update existing records based on vm_type
        logger.info("Updating existing environments...")

        # Set connection_type based on vm_type
        result = db.execute(text("""
            UPDATE environments
            SET connection_type = CASE
                WHEN vm_type = 'lxc' THEN 'ssh'
                WHEN vm_type = 'qemu' THEN 'vnc'
                ELSE 'vnc'
            END
            WHERE connection_type IS NULL OR connection_type = 'vnc'
        """))
        db.commit()
        logger.info(f"✓ Updated {result.rowcount} environments with connection_type")

        # Set SSH username for LXC containers
        result = db.execute(text("""
            UPDATE environments
            SET ssh_username = 'root'
            WHERE vm_type = 'lxc' AND ssh_username IS NULL
        """))
        db.commit()
        logger.info(f"✓ Set SSH username for {result.rowcount} LXC containers")

        # Verify the migration
        logger.info("\nVerifying migration...")
        result = db.execute(text("""
            SELECT id, instance_name, vm_type, connection_type, ssh_username, ip_address
            FROM environments
            LIMIT 5
        """))

        rows = result.fetchall()
        if rows:
            logger.info(f"✓ Found {len(rows)} environments:")
            for row in rows:
                logger.info(f"  - {row[1]} ({row[2]}) -> {row[3]} | user: {row[4]} | ip: {row[5]}")
        else:
            logger.info("  No environments found (this is normal for a new database)")

        logger.info("\n✅ Migration completed successfully!")
        logger.info("\nColumn structure:")
        inspector = inspect(engine)
        env_columns = inspector.get_columns('environments')
        console_cols = [c for c in env_columns if 'ssh' in c['name'] or 'rdp' in c['name'] or 'vnc' in c['name'] or 'connection' in c['name']]
        for col in console_cols:
            logger.info(f"  - {col['name']}: {col['type']}")

        return True

    except Exception as e:
        logger.error(f"Migration failed: {e}")
        import traceback
        logger.error(traceback.format_exc())
        db.rollback()
        return False
    finally:
        db.close()

if __name__ == "__main__":
    logger.info("="*60)
    logger.info("Console Connection Fields - Fixed Migration")
    logger.info("="*60)
    logger.info("")

    success = run_fixed_migration()

    if success:
        logger.info("\n" + "="*60)
        logger.info("✅ SUCCESS! Your database is ready for multi-protocol consoles")
        logger.info("="*60)
        logger.info("\nNext steps:")
        logger.info("  1. Restart your backend server")
        logger.info("  2. Install frontend deps: cd frontend && npm install @xterm/xterm @xterm/addon-fit")
        logger.info("  3. Follow: MULTI_PROTOCOL_CONSOLE_GUIDE.md")
        sys.exit(0)
    else:
        logger.error("\n" + "="*60)
        logger.error("❌ Migration failed - see errors above")
        logger.error("="*60)
        sys.exit(1)
