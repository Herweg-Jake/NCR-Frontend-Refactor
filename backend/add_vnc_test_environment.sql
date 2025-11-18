-- Script to add a new VNC test environment to the database
-- Modify the values below to match your test machine

-- First, check what student/course IDs exist
SELECT id, username, first_name, last_name FROM users WHERE role = 'STUDENT';
SELECT id, course_name FROM courses WHERE is_active = true;

-- Insert a new environment for VNC testing
-- Update these values:
--   student_id: ID of the student who should access this
--   course_id: ID of the course this belongs to
--   instance_name: Display name for the VM
--   vmid: A unique VM ID (use 9999 for testing, or any unused number)
--   ip_address: IP of your test machine
--   node: Set to 'standalone' for non-Proxmox VMs

INSERT INTO environments (
    student_id,
    course_id,
    instance_name,
    status,
    vm_type,
    ip_address,
    vmid,
    node,
    connection_type,
    vnc_port,
    created_date,
    last_accessed
) VALUES (
    2,                          -- student_id (adjust to your student ID)
    1,                          -- course_id (adjust to your course ID)
    'VNC Test Machine',         -- instance_name
    'STOPPED',                  -- status (will update when you start it)
    'qemu',                     -- vm_type ('qemu' for full VM, 'lxc' for container)
    '192.168.1.100',           -- ip_address (your test machine IP)
    9999,                       -- vmid (unique ID, use any unused number)
    'standalone',               -- node ('standalone' means not managed by Proxmox)
    'vnc',                      -- connection_type
    5901,                       -- vnc_port (5900 + display number)
    NOW(),                      -- created_date
    NOW()                       -- last_accessed
);

-- Verify the insert
SELECT id, instance_name, ip_address, connection_type, vnc_port, node
FROM environments
WHERE instance_name = 'VNC Test Machine';

-- If you need to update it later:
-- UPDATE environments
-- SET ip_address = 'new.ip.address', vnc_port = 5901
-- WHERE id = <environment_id>;
