"""
Add console connection fields to environments table

This migration adds support for multiple connection types (SSH, VNC, RDP)
"""

from alembic import op
import sqlalchemy as sa

# revision identifiers
revision = 'add_console_connection_fields'
down_revision = None

def upgrade():
    # Add connection type and credentials columns
    op.add_column('environments', sa.Column('connection_type', sa.String(20), nullable=True, server_default='vnc'))
    op.add_column('environments', sa.Column('ssh_port', sa.Integer(), nullable=True, server_default='22'))
    op.add_column('environments', sa.Column('ssh_username', sa.String(100), nullable=True))
    op.add_column('environments', sa.Column('ssh_password', sa.String(255), nullable=True))
    op.add_column('environments', sa.Column('rdp_port', sa.Integer(), nullable=True, server_default='3389'))
    op.add_column('environments', sa.Column('vnc_port', sa.Integer(), nullable=True, server_default='5900'))

    # Update existing records based on vm_type
    # LXC containers default to SSH, QEMU VMs default to VNC
    op.execute("""
        UPDATE environments
        SET connection_type = CASE
            WHEN vm_type = 'lxc' THEN 'ssh'
            WHEN vm_type = 'qemu' THEN 'vnc'
            ELSE 'vnc'
        END
        WHERE connection_type IS NULL
    """)

    # Set SSH username to 'root' for LXC containers by default
    op.execute("""
        UPDATE environments
        SET ssh_username = 'root'
        WHERE vm_type = 'lxc' AND ssh_username IS NULL
    """)

def downgrade():
    op.drop_column('environments', 'vnc_port')
    op.drop_column('environments', 'rdp_port')
    op.drop_column('environments', 'ssh_password')
    op.drop_column('environments', 'ssh_username')
    op.drop_column('environments', 'ssh_port')
    op.drop_column('environments', 'connection_type')
