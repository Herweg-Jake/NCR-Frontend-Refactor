-- Setup script for Proxmox Kali Machine
-- This script adds your Kali machine (managed by Proxmox) to the database

-- First, create a test course
INSERT INTO courses (course_name, instructor_id, semester, year, is_active)
VALUES ('Cybersecurity Lab - Fall 2025',
        (SELECT id FROM users WHERE role='INSTRUCTOR' LIMIT 1),
        'Fall',
        2025,
        true)
ON CONFLICT DO NOTHING
RETURNING id, course_name;

-- Enroll the test student in the course
INSERT INTO enrollments (student_id, course_id, enrollment_date, is_active)
VALUES (
    (SELECT id FROM users WHERE username='student' LIMIT 1),
    (SELECT id FROM courses WHERE course_name='Cybersecurity Lab - Fall 2025' LIMIT 1),
    NOW(),
    true
)
ON CONFLICT (student_id, course_id) DO NOTHING;

-- Add the Kali machine environment
-- IMPORTANT: Update these values for your Proxmox setup:
--   - vmid: The actual VM ID in Proxmox
--   - node: The actual Proxmox node name (e.g., 'pve', 'pve-node1', etc.)
--   - ip_address: The IP address of the Kali VM (192.168.102.90)
--   - vm_type: 'qemu' for VM or 'lxc' for container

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
    (SELECT id FROM users WHERE username='student' LIMIT 1),
    (SELECT id FROM courses WHERE course_name='Cybersecurity Lab - Fall 2025' LIMIT 1),
    'Kali Linux - Security Lab',
    'STARTED',  -- Assume it's running
    'qemu',     -- Change to 'lxc' if it's a container
    '192.168.102.90',
    -- UPDATE THESE VALUES:
    100,        -- Replace with actual VMID from Proxmox
    'pve',      -- Replace with actual node name from Proxmox
    NOW(),
    NOW()
)
ON CONFLICT (id) DO UPDATE SET
    ip_address = EXCLUDED.ip_address,
    status = EXCLUDED.status,
    node = EXCLUDED.node,
    vmid = EXCLUDED.vmid,
    last_accessed = NOW()
RETURNING id as env_id, instance_name, vmid, node, ip_address;

-- Verify the setup
SELECT
    e.id as env_id,
    u.username as student,
    c.course_name,
    e.instance_name,
    e.vmid,
    e.node,
    e.ip_address,
    e.status,
    e.vm_type
FROM environments e
JOIN users u ON e.student_id = u.id
JOIN courses c ON e.course_id = c.id
WHERE e.ip_address = '192.168.102.90';
