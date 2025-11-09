-- Test Setup: Add Kali Machine to Database
-- This script creates/updates a test environment for the Kali machine at 192.168.102.90

-- First, let's check what users exist
-- SELECT * FROM users;

-- For this test, we'll use the first student user
-- If you need to create a test user, uncomment below:
/*
INSERT INTO users (username, password, first_name, last_name, email, role, is_active)
VALUES ('testuser', 'password', 'Test', 'User', 'test@ncr.edu', 'student', true)
ON CONFLICT (username) DO NOTHING;
*/

-- Create a test course if it doesn't exist
INSERT INTO courses (course_name, instructor_id, semester, year, is_active)
VALUES ('Test Course - NCR Platform', 1, 'Fall', 2025, true)
ON CONFLICT DO NOTHING;

-- Get the course ID (assuming it's the first or you can adjust)
-- We'll use course_id = 1 for this example

-- Create/Update environment for the Kali machine (Proxmox-managed)
-- Adjust the student_id based on your user
-- IMPORTANT: Update vmid and node to match your Proxmox configuration
INSERT INTO environments (
    student_id,
    course_id,
    instance_name,
    status,
    vm_type,
    ip_address,
    vmid,
    node,
    created_date,
    last_accessed
)
VALUES (
    1,  -- Change this to your test user's ID
    1,  -- Change this to your test course's ID
    'Kali Linux - Security Lab',
    'started',  -- Set as started since it should be running
    'qemu',  -- Change to 'lxc' if it's a container
    '192.168.102.90',  -- Your Kali machine IP
    100,  -- IMPORTANT: Replace with actual VMID from Proxmox (check Proxmox web UI)
    'pve',  -- IMPORTANT: Replace with actual Proxmox node name (e.g., 'pve', 'pve-node1')
    NOW(),
    NOW()
)
ON CONFLICT (id) DO UPDATE SET
    ip_address = EXCLUDED.ip_address,
    status = EXCLUDED.status,
    node = EXCLUDED.node,
    vmid = EXCLUDED.vmid,
    last_accessed = NOW();

-- Verify the entry was created
SELECT
    e.id as env_id,
    u.username,
    c.course_name,
    e.instance_name,
    e.ip_address,
    e.vmid,
    e.node,
    e.status,
    e.vm_type
FROM environments e
JOIN users u ON e.student_id = u.id
JOIN courses c ON e.course_id = c.id
WHERE e.ip_address = '192.168.102.90';
