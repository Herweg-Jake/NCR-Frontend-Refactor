#!/bin/bash

# NCR Platform - Debug Script
# Helps identify common issues with login and VM display

echo "=========================================="
echo "NCR Platform - Diagnostics"
echo "=========================================="
echo ""

# Check 1: Database connection
echo "1. Checking database..."
if docker exec ncr-postgres psql -U ncr_user -d ncr_db -c "SELECT 1;" > /dev/null 2>&1; then
    echo "✓ Database connection OK"

    # Check users
    echo ""
    echo "Users in database:"
    docker exec ncr-postgres psql -U ncr_user -d ncr_db -c \
        "SELECT id, username, role, email FROM users ORDER BY id;"

    # Check environments
    echo ""
    echo "Environments in database:"
    docker exec ncr-postgres psql -U ncr_user -d ncr_db -c \
        "SELECT e.id, e.instance_name, e.vmid, e.node, e.ip_address, e.status, u.username
         FROM environments e
         JOIN users u ON e.student_id = u.id;"

    # Check courses
    echo ""
    echo "Courses in database:"
    docker exec ncr-postgres psql -U ncr_user -d ncr_db -c \
        "SELECT id, course_name, semester, year FROM courses;"

    # Check enrollments
    echo ""
    echo "Enrollments:"
    docker exec ncr-postgres psql -U ncr_user -d ncr_db -c \
        "SELECT e.id, u.username, c.course_name
         FROM enrollments e
         JOIN users u ON e.student_id = u.id
         JOIN courses c ON e.course_id = c.id;"

else
    echo "✗ Database connection failed"
    exit 1
fi

echo ""
echo "2. Checking backend service..."
if curl -s http://localhost:8000/health > /dev/null 2>&1; then
    echo "✓ Backend is responding"

    # Show backend logs
    echo ""
    echo "Recent backend logs (last 20 lines):"
    docker-compose logs --tail=20 backend
else
    echo "✗ Backend is not responding"
    echo ""
    echo "Backend logs:"
    docker-compose logs --tail=50 backend
fi

echo ""
echo "3. Checking Proxmox configuration..."
docker-compose config | grep -A 5 "PVE_"

echo ""
echo "4. Testing Proxmox connectivity from backend..."
PVE_HOST=$(docker-compose config | grep "PVE_HOST:" | head -1 | awk '{print $2}')
if [ ! -z "$PVE_HOST" ]; then
    echo "Proxmox host: $PVE_HOST"
    docker exec ncr-backend ping -c 2 $PVE_HOST || echo "Cannot reach Proxmox host"
else
    echo "PVE_HOST not configured"
fi

echo ""
echo "5. Checking API endpoints..."

# Test health endpoint
echo "GET /health"
curl -s http://localhost:8000/health

# Test user-environments endpoint (will fail without auth, but shows if endpoint exists)
echo ""
echo ""
echo "GET /api/v1/vm/user-environments (without auth - should return 401):"
curl -s -w "\nHTTP Status: %{http_code}\n" http://localhost:8000/api/v1/vm/user-environments

echo ""
echo "6. Checking Keycloak configuration..."
docker-compose config | grep -A 3 "KEYCLOAK"

echo ""
echo "=========================================="
echo "Diagnostic Summary"
echo "=========================================="
echo ""
echo "If you see errors above, common issues include:"
echo ""
echo "1. No users in database:"
echo "   Run: docker exec -i ncr-postgres psql -U ncr_user -d ncr_db < backend/schema.sql"
echo ""
echo "2. No environments in database:"
echo "   Run: ./setup_database.sh"
echo ""
echo "3. Backend can't reach Proxmox:"
echo "   Check PVE_HOST, PVE_USER, PVE_PASSWORD in docker-compose.yml"
echo ""
echo "4. Student not enrolled in course:"
echo "   The environments must be linked to a course the student is enrolled in"
echo ""
echo "5. Keycloak not configured:"
echo "   Update KEYCLOAK_URL, KEYCLOAK_REALM, KEYCLOAK_CLIENT_ID"
echo ""
