-- Migration: Add console connection fields to environments table
-- Run this SQL script on your PostgreSQL database

-- Add new columns for multi-protocol console support
ALTER TABLE environments ADD COLUMN IF NOT EXISTS connection_type VARCHAR(20) DEFAULT 'vnc';
ALTER TABLE environments ADD COLUMN IF NOT EXISTS ssh_port INTEGER DEFAULT 22;
ALTER TABLE environments ADD COLUMN IF NOT EXISTS ssh_username VARCHAR(100);
ALTER TABLE environments ADD COLUMN IF NOT EXISTS ssh_password VARCHAR(255);
ALTER TABLE environments ADD COLUMN IF NOT EXISTS rdp_port INTEGER DEFAULT 3389;
ALTER TABLE environments ADD COLUMN IF NOT EXISTS vnc_port INTEGER DEFAULT 5900;

-- Update existing records based on vm_type
-- LXC containers default to SSH, QEMU VMs default to VNC
UPDATE environments
SET connection_type = CASE
    WHEN vm_type = 'lxc' THEN 'ssh'
    WHEN vm_type = 'qemu' THEN 'vnc'
    ELSE 'vnc'
END
WHERE connection_type IS NULL OR connection_type = 'vnc';

-- Set SSH username to 'root' for LXC containers by default
UPDATE environments
SET ssh_username = 'root'
WHERE vm_type = 'lxc' AND ssh_username IS NULL;

-- Display results
SELECT id, instance_name, vm_type, connection_type, ssh_port, ssh_username, ip_address
FROM environments
ORDER BY id;
