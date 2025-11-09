#!/bin/bash

# Database Setup and Configuration Script for NCR Platform
# This script initializes the database and sets up test data

set -e  # Exit on error

echo "=========================================="
echo "NCR Platform - Database Setup"
echo "=========================================="
echo ""

# Check if PostgreSQL container is running
if ! docker ps | grep -q ncr-postgres; then
    echo "❌ PostgreSQL container is not running!"
    echo "   Please start it with: docker-compose up -d postgres"
    exit 1
fi

echo "✓ PostgreSQL container is running"
echo ""

# Wait for PostgreSQL to be ready
echo "Waiting for PostgreSQL to be ready..."
for i in {1..30}; do
    if docker exec ncr-postgres pg_isready -U ncr_user -d ncr_db > /dev/null 2>&1; then
        echo "✓ PostgreSQL is ready"
        break
    fi
    if [ $i -eq 30 ]; then
        echo "❌ PostgreSQL failed to become ready"
        exit 1
    fi
    sleep 1
done
echo ""

# Step 1: Create the schema
echo "Step 1: Creating database schema..."
if docker exec -i ncr-postgres psql -U ncr_user -d ncr_db < backend/schema.sql > /dev/null 2>&1; then
    echo "✓ Database schema created successfully"
else
    echo "❌ Failed to create schema"
    exit 1
fi
echo ""

# Step 2: Display created users
echo "Step 2: Test users created:"
echo ""
docker exec -it ncr-postgres psql -U ncr_user -d ncr_db -c \
    "SELECT id, username, role, email FROM users ORDER BY id;"
echo ""

# Step 3: Get Proxmox information
echo "Step 3: Proxmox Configuration"
echo "=========================================="
echo "Please provide your Proxmox VM information:"
echo ""
read -p "Enter Proxmox VM ID (e.g., 100): " VMID
read -p "Enter Proxmox node name (e.g., pve, pve-node1): " NODE
read -p "Enter VM IP address [192.168.102.90]: " IP
IP=${IP:-192.168.102.90}
read -p "Enter VM type (qemu/lxc) [qemu]: " VM_TYPE
VM_TYPE=${VM_TYPE:-qemu}
echo ""

# Step 4: Get student ID
echo "Step 4: Getting student user ID..."
STUDENT_ID=$(docker exec -it ncr-postgres psql -U ncr_user -d ncr_db -t -c \
    "SELECT id FROM users WHERE username='student' LIMIT 1;" | tr -d ' \n\r')

if [ -z "$STUDENT_ID" ]; then
    echo "❌ Could not find student user"
    exit 1
fi
echo "✓ Student user ID: $STUDENT_ID"
echo ""

# Step 5: Create course and environment
echo "Step 5: Setting up course and Kali environment..."

docker exec -i ncr-postgres psql -U ncr_user -d ncr_db << EOF
-- Create course
INSERT INTO courses (course_name, instructor_id, semester, year, is_active)
VALUES ('Cybersecurity Lab - Fall 2025',
        (SELECT id FROM users WHERE role='instructor' LIMIT 1),
        'Fall', 2025, true)
ON CONFLICT DO NOTHING;

-- Enroll student
INSERT INTO enrollments (student_id, course_id, enrollment_date, is_active)
VALUES (
    $STUDENT_ID,
    (SELECT id FROM courses WHERE course_name='Cybersecurity Lab - Fall 2025' LIMIT 1),
    NOW(), true
)
ON CONFLICT (student_id, course_id) DO NOTHING;

-- Add Kali environment
INSERT INTO environments (
    student_id, course_id, instance_name, status, vm_type,
    ip_address, vmid, node, created_date, last_accessed
)
VALUES (
    $STUDENT_ID,
    (SELECT id FROM courses WHERE course_name='Cybersecurity Lab - Fall 2025' LIMIT 1),
    'Kali Linux - Security Lab',
    'started',
    '$VM_TYPE',
    '$IP',
    $VMID,
    '$NODE',
    NOW(),
    NOW()
)
ON CONFLICT (id) DO UPDATE SET
    ip_address = EXCLUDED.ip_address,
    vmid = EXCLUDED.vmid,
    node = EXCLUDED.node,
    vm_type = EXCLUDED.vm_type,
    last_accessed = NOW();
EOF

echo "✓ Course and environment created"
echo ""

# Step 6: Verify setup
echo "Step 6: Verification"
echo "=========================================="
echo "Environment details:"
echo ""
docker exec -it ncr-postgres psql -U ncr_user -d ncr_db -c \
    "SELECT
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
    WHERE e.ip_address = '$IP';"
echo ""

# Get environment ID for testing
ENV_ID=$(docker exec -it ncr-postgres psql -U ncr_user -d ncr_db -t -c \
    "SELECT id FROM environments WHERE ip_address = '$IP' LIMIT 1;" | tr -d ' \n\r')

echo "=========================================="
echo "✓ Setup Complete!"
echo "=========================================="
echo ""
echo "Test Credentials:"
echo "  Username: student"
echo "  Password: student"
echo ""
echo "Environment ID: $ENV_ID"
echo ""
echo "Next Steps:"
echo "1. Make sure your backend is running:"
echo "   docker-compose up -d backend"
echo ""
echo "2. Test the console API:"
echo "   curl http://localhost:8000/api/v1/vm/console/$ENV_ID"
echo ""
echo "3. Start the frontend and log in with student/student"
echo ""
echo "4. Navigate to the dashboard and click on 'Kali Linux - Security Lab'"
echo ""
echo "Proxmox Configuration:"
echo "  VMID: $VMID"
echo "  Node: $NODE"
echo "  IP: $IP"
echo "  Type: $VM_TYPE"
echo ""
