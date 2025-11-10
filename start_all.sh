#!/bin/bash

# NCR Platform - Complete Startup Script
# This script starts all services (backend, frontend, database, redis, proxy)

set -e

echo "=========================================="
echo "NCR Platform - Starting All Services"
echo "=========================================="
echo ""

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Get project root
PROJECT_ROOT="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
cd "$PROJECT_ROOT"

echo "Project root: $PROJECT_ROOT"
echo ""

# Step 1: Check if Docker is running
echo "Step 1: Checking Docker..."
if ! docker ps > /dev/null 2>&1; then
    echo -e "${RED}❌ Docker is not running!${NC}"
    echo "   Please start Docker and try again"
    exit 1
fi
echo -e "${GREEN}✓${NC} Docker is running"
echo ""

# Step 2: Stop any existing services
echo "Step 2: Stopping existing services..."
docker-compose down 2>/dev/null || true
echo -e "${GREEN}✓${NC} Cleaned up existing services"
echo ""

# Step 3: Start database and redis first
echo "Step 3: Starting PostgreSQL and Redis..."
docker-compose up -d postgres redis
echo "   Waiting for services to be ready..."

# Wait for PostgreSQL
for i in {1..30}; do
    if docker exec ncr-postgres pg_isready -U ncr_user -d ncr_db > /dev/null 2>&1; then
        echo -e "${GREEN}✓${NC} PostgreSQL is ready"
        break
    fi
    if [ $i -eq 30 ]; then
        echo -e "${RED}❌ PostgreSQL failed to start${NC}"
        docker-compose logs postgres
        exit 1
    fi
    sleep 1
done

# Wait for Redis
for i in {1..10}; do
    if docker exec ncr-redis redis-cli ping > /dev/null 2>&1; then
        echo -e "${GREEN}✓${NC} Redis is ready"
        break
    fi
    if [ $i -eq 10 ]; then
        echo -e "${RED}❌ Redis failed to start${NC}"
        exit 1
    fi
    sleep 1
done
echo ""

# Step 4: Check if database schema exists
echo "Step 4: Checking database schema..."
TABLES_EXIST=$(docker exec ncr-postgres psql -U ncr_user -d ncr_db -t -c \
    "SELECT COUNT(*) FROM information_schema.tables WHERE table_name = 'users';" 2>/dev/null | tr -d ' \n\r' || echo "0")

if [ "$TABLES_EXIST" = "0" ]; then
    echo -e "${YELLOW}⚠${NC}  Database schema not found. Creating..."
    docker exec -i ncr-postgres psql -U ncr_user -d ncr_db < backend/schema.sql
    echo -e "${GREEN}✓${NC} Database schema created"
else
    echo -e "${GREEN}✓${NC} Database schema exists"
fi
echo ""

# Step 5: Verify test users exist
echo "Step 5: Checking test users..."
USER_COUNT=$(docker exec ncr-postgres psql -U ncr_user -d ncr_db -t -c \
    "SELECT COUNT(*) FROM users;" 2>/dev/null | tr -d ' \n\r' || echo "0")

if [ "$USER_COUNT" -gt "0" ]; then
    echo -e "${GREEN}✓${NC} Found $USER_COUNT users in database"
    docker exec ncr-postgres psql -U ncr_user -d ncr_db -c \
        "SELECT id, username, role FROM users ORDER BY id;"
else
    echo -e "${RED}❌ No users found in database${NC}"
    exit 1
fi
echo ""

# Step 6: Check for environments (VMs)
echo "Step 6: Checking VM environments..."
ENV_COUNT=$(docker exec ncr-postgres psql -U ncr_user -d ncr_db -t -c \
    "SELECT COUNT(*) FROM environments;" 2>/dev/null | tr -d ' \n\r' || echo "0")

if [ "$ENV_COUNT" -gt "0" ]; then
    echo -e "${GREEN}✓${NC} Found $ENV_COUNT environment(s)"
    docker exec ncr-postgres psql -U ncr_user -d ncr_db -c \
        "SELECT id, instance_name, vmid, node, ip_address FROM environments;"
else
    echo -e "${YELLOW}⚠${NC}  No environments found"
    echo "   You need to run './setup_database.sh' to add your Kali VM"
fi
echo ""

# Step 7: Check Proxmox configuration
echo "Step 7: Checking Proxmox configuration..."
if docker-compose config | grep -q "PVE_HOST"; then
    PVE_HOST=$(docker-compose config | grep "PVE_HOST:" | head -1 | awk '{print $2}')
    echo -e "${GREEN}✓${NC} Proxmox host configured: $PVE_HOST"
else
    echo -e "${YELLOW}⚠${NC}  PVE_HOST not configured in docker-compose.yml"
fi
echo ""

# Step 8: Start backend services
echo "Step 8: Starting backend and proxy services..."
docker-compose up -d backend proxy
echo "   Waiting for backend to be ready..."

# Wait for backend to start
for i in {1..30}; do
    if curl -s http://localhost:8000/health > /dev/null 2>&1; then
        echo -e "${GREEN}✓${NC} Backend is ready"
        break
    fi
    if [ $i -eq 30 ]; then
        echo -e "${RED}❌ Backend failed to start${NC}"
        echo ""
        echo "Backend logs:"
        docker-compose logs --tail=50 backend
        exit 1
    fi
    sleep 1
done
echo ""

# Step 9: Start frontend
echo "Step 9: Starting frontend..."
if [ -d "frontend/node_modules" ]; then
    echo -e "${GREEN}✓${NC} Node modules already installed"
else
    echo "   Installing frontend dependencies..."
    cd frontend
    npm install
    cd ..
    echo -e "${GREEN}✓${NC} Frontend dependencies installed"
fi

# Check if frontend is already running
if lsof -Pi :3000 -sTCP:LISTEN -t >/dev/null 2>&1; then
    echo -e "${YELLOW}⚠${NC}  Frontend already running on port 3000"
    echo "   Stopping existing process..."
    pkill -f "vite.*3000" || true
    sleep 2
fi

# Start frontend in background
cd frontend
npm run dev > ../frontend.log 2>&1 &
FRONTEND_PID=$!
cd ..

echo "   Waiting for frontend to be ready..."
for i in {1..30}; do
    if curl -s http://localhost:3000 > /dev/null 2>&1; then
        echo -e "${GREEN}✓${NC} Frontend is ready (PID: $FRONTEND_PID)"
        break
    fi
    if [ $i -eq 30 ]; then
        echo -e "${RED}❌ Frontend failed to start${NC}"
        cat frontend.log
        exit 1
    fi
    sleep 1
done
echo ""

# Step 10: Verify all services
echo "Step 10: Service Health Check"
echo "=========================================="

# Check PostgreSQL
if docker exec ncr-postgres pg_isready -U ncr_user -d ncr_db > /dev/null 2>&1; then
    echo -e "${GREEN}✓${NC} PostgreSQL: Running"
else
    echo -e "${RED}✗${NC} PostgreSQL: Not responding"
fi

# Check Redis
if docker exec ncr-redis redis-cli ping > /dev/null 2>&1; then
    echo -e "${GREEN}✓${NC} Redis: Running"
else
    echo -e "${RED}✗${NC} Redis: Not responding"
fi

# Check Backend
if curl -s http://localhost:8000/health > /dev/null 2>&1; then
    echo -e "${GREEN}✓${NC} Backend API: Running (http://localhost:8000)"
else
    echo -e "${RED}✗${NC} Backend API: Not responding"
fi

# Check Proxy
if curl -s http://localhost:8001/health > /dev/null 2>&1; then
    echo -e "${GREEN}✓${NC} Proxy Service: Running (http://localhost:8001)"
else
    echo -e "${YELLOW}⚠${NC}  Proxy Service: Not responding (optional)"
fi

# Check Frontend
if curl -s http://localhost:3000 > /dev/null 2>&1; then
    echo -e "${GREEN}✓${NC} Frontend: Running (http://localhost:3000)"
else
    echo -e "${RED}✗${NC} Frontend: Not responding"
fi

echo ""
echo "=========================================="
echo -e "${GREEN}✓ All services started successfully!${NC}"
echo "=========================================="
echo ""
echo "Access the application:"
echo "  Frontend: http://localhost:3000"
echo "  Backend:  http://localhost:8000"
echo ""
echo "Test credentials:"
echo "  Username: student"
echo "  Password: student"
echo ""
echo "Useful commands:"
echo "  View backend logs:  docker-compose logs -f backend"
echo "  View frontend logs: tail -f frontend.log"
echo "  View all logs:      docker-compose logs -f"
echo "  Stop all services:  docker-compose down && pkill -f 'vite.*3000'"
echo ""

# Save PIDs for later
echo $FRONTEND_PID > .frontend.pid

echo "Frontend running in background (PID: $FRONTEND_PID)"
echo "To stop frontend: kill $FRONTEND_PID"
echo ""
