#!/usr/bin/env python3
"""
Run database migration for multi-protocol console support
"""

import sys
import os

# Add parent directory to path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.database import SessionLocal
from sqlalchemy import text
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

def run_migration():
    """Run the console fields migration"""
    db = SessionLocal()

    try:
        logger.info("Starting migration: Adding console connection fields...")

        # Read SQL migration file
        sql_file = os.path.join(os.path.dirname(__file__), 'migrations', 'add_console_fields.sql')

        with open(sql_file, 'r') as f:
            sql_content = f.read()

        # Split by semicolons and execute each statement
        statements = [s.strip() for s in sql_content.split(';') if s.strip() and not s.strip().startswith('--')]

        for i, statement in enumerate(statements, 1):
            if statement:
                logger.info(f"Executing statement {i}/{len(statements)}...")
                logger.debug(f"SQL: {statement[:100]}...")

                try:
                    db.execute(text(statement))
                    db.commit()
                    logger.info(f"✓ Statement {i} executed successfully")
                except Exception as e:
                    # If column already exists, that's okay
                    if "already exists" in str(e).lower() or "duplicate column" in str(e).lower():
                        logger.info(f"⚠ Statement {i} skipped (column already exists)")
                        db.rollback()
                    else:
                        logger.error(f"✗ Error in statement {i}: {e}")
                        db.rollback()
                        raise

        logger.info("✅ Migration completed successfully!")

        # Show updated schema
        logger.info("\nVerifying migration...")
        result = db.execute(text("""
            SELECT id, instance_name, vm_type, connection_type, ssh_username, ip_address
            FROM environments
            LIMIT 5
        """))

        rows = result.fetchall()
        if rows:
            logger.info(f"Found {len(rows)} environments (showing up to 5):")
            for row in rows:
                logger.info(f"  - {row[1]} ({row[2]}) -> connection_type: {row[3]}")
        else:
            logger.info("No environments found yet (this is normal for a new database)")

    except Exception as e:
        logger.error(f"Migration failed: {e}")
        db.rollback()
        return False
    finally:
        db.close()

    return True

if __name__ == "__main__":
    logger.info("="*60)
    logger.info("Multi-Protocol Console Migration")
    logger.info("="*60)

    success = run_migration()

    if success:
        logger.info("\n✅ All done! Your database now supports SSH, VNC, and RDP consoles.")
        logger.info("\nNext steps:")
        logger.info("  1. Install frontend dependencies: cd frontend && npm install @xterm/xterm @xterm/addon-fit")
        logger.info("  2. Follow the guide: MULTI_PROTOCOL_CONSOLE_GUIDE.md")
        sys.exit(0)
    else:
        logger.error("\n❌ Migration failed. Check the errors above.")
        sys.exit(1)
