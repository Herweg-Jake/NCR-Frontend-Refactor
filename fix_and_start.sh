#!/bin/bash

# Complete Fix Script - Ensures production backend is running

echo "========================================"
echo "NCR Platform - Complete Fix"
echo "========================================"
echo ""

# Get the directory where the script is located
SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
PROJECT_ROOT="$SCRIPT_DIR"
cd "$PROJECT_ROOT"

echo "Project directory: $PROJECT_ROOT"
echo ""

# Step 1: Kill any running processes
echo "Step 1: Stopping all existing services..."
pkill -f "uvicorn" 2>/dev/null || true
pkill -f "vite" 2>/dev/null || true
pkill -f "npm" 2>/dev/null || true
sleep 2
echo "✓ Stopped all services"
echo ""

# Step 2: Remove old process tracking files
rm -f .frontend.pid frontend.log
echo "✓ Cleaned up process files"
echo ""

# Step 3: Verify which backend file exists
echo "Step 3: Checking backend files..."
if [ ! -f "backend/app_main.py" ]; then
    echo "❌ Production backend (app_main.py) not found!"
    exit 1
fi

if [ ! -f "backend/app/api/v1/auth_dev.py" ]; then
    echo "❌ Development auth (auth_dev.py) not found!"
    exit 1
fi

echo "✓ Backend files verified"
echo ""

# Step 4: Start services manually (not using Docker)
echo "Step 4: Starting services..."

# Check if PostgreSQL is running
if ! nc -z localhost 5432 2>/dev/null; then
    echo "❌ PostgreSQL is not running on port 5432"
    echo "   Please start PostgreSQL and run this script again"
    exit 1
fi
echo "✓ PostgreSQL is running"

# Check if Redis is running
if ! nc -z localhost 6379 2>/dev/null; then
    echo "⚠  Redis is not running (optional but recommended)"
fi

# Step 5: Start backend with production file
echo ""
echo "Step 5: Starting production backend..."

# Set environment variables
export DB_USER=ncr_user
export DB_PASSWORD=ncr_password
export DB_HOST=localhost
export DB_PORT=5432
export DB_NAME=ncr_db
export REDIS_HOST=localhost
export REDIS_PORT=6379
export SECRET_KEY=your-secret-key-change-this
export FRONTEND_URL=http://localhost:3000
export KEYCLOAK_URL=http://localhost:8080
export KEYCLOAK_REALM=ncr
export KEYCLOAK_CLIENT_ID=ncr-client
export KEYCLOAK_CLIENT_SECRET=secret
export KEYCLOAK_REDIRECT_URI=http://localhost:3000/auth/callback
export PVE_HOST=10.10.0.1
export PVE_USER=root@pam
export PVE_PASSWORD=password
export PROXY_HOST=localhost
export PROXY_PORT=8001

# Add backend directory to Python path and start
cd "$PROJECT_ROOT/backend"
export PYTHONPATH="$PROJECT_ROOT/backend:$PYTHONPATH"

# Start backend in background
nohup python -m uvicorn app_main:app --host 0.0.0.0 --port 8000 --reload > "$PROJECT_ROOT/backend.log" 2>&1 &
BACKEND_PID=$!
echo $BACKEND_PID > "$PROJECT_ROOT/backend.pid"

sleep 3

# Check if backend started
if ! curl -s http://localhost:8000/health > /dev/null 2>&1; then
    echo "❌ Backend failed to start"
    echo "Check backend.log for errors:"
    tail -20 "$PROJECT_ROOT/backend.log"
    exit 1
fi

# Verify it's production mode
MODE=$(curl -s http://localhost:8000/ | grep -o '"mode":"[^"]*"' | cut -d'"' -f4)
if [ "$MODE" != "production" ]; then
    echo "❌ Backend is running in $MODE mode, not production!"
    echo "Killing backend and checking..."
    kill $BACKEND_PID
    tail -20 "$PROJECT_ROOT/backend.log"
    exit 1
fi

echo "✓ Production backend started (PID: $BACKEND_PID)"
echo ""

# Step 6: Start frontend
echo "Step 6: Starting frontend..."
cd "$PROJECT_ROOT/frontend"

if [ ! -d "node_modules" ]; then
    echo "Installing frontend dependencies..."
    npm install
fi

nohup npm run dev > "$PROJECT_ROOT/frontend.log" 2>&1 &
FRONTEND_PID=$!
echo $FRONTEND_PID > "$PROJECT_ROOT/frontend.pid"

sleep 5

if ! curl -s http://localhost:3000 > /dev/null 2>&1; then
    echo "❌ Frontend failed to start"
    tail -20 "$PROJECT_ROOT/frontend.log"
    exit 1
fi

echo "✓ Frontend started (PID: $FRONTEND_PID)"
echo ""

# Step 7: Verify setup
echo "========================================"
echo "Verification"
echo "========================================"
echo ""

# Check backend
echo "Backend Health:"
curl -s http://localhost:8000/health | head -5
echo ""

echo "Backend Mode:"
curl -s http://localhost:8000/ | grep -o '"mode":"[^"]*"'
echo ""

echo "Backend Endpoints:"
curl -s http://localhost:8000/ | grep -o '"endpoints":{[^}]*}' | head -1
echo ""

# Check database
echo "Database Check:"
if command -v psql >/dev/null 2>&1; then
    USERS=$(PGPASSWORD=ncr_password psql -h localhost -U ncr_user -d ncr_db -t -c "SELECT COUNT(*) FROM users;" 2>/dev/null | tr -d ' ')
    ENVS=$(PGPASSWORD=ncr_password psql -h localhost -U ncr_user -d ncr_db -t -c "SELECT COUNT(*) FROM environments;" 2>/dev/null | tr -d ' ')
    echo "  Users: $USERS"
    echo "  Environments: $ENVS"
else
    echo "  psql not available - skipping database check"
fi
echo ""

echo "========================================"
echo "✓ Setup Complete!"
echo "========================================"
echo ""
echo "Services running:"
echo "  Backend:  http://localhost:8000 (PID: $BACKEND_PID)"
echo "  Frontend: http://localhost:3000 (PID: $FRONTEND_PID)"
echo ""
echo "Log files:"
echo "  Backend:  $PROJECT_ROOT/backend.log"
echo "  Frontend: $PROJECT_ROOT/frontend.log"
echo ""
echo "Test login:"
echo "  URL: http://localhost:3000"
echo "  Username: student"
echo "  Password: student"
echo ""
echo "To stop services:"
echo "  kill $BACKEND_PID $FRONTEND_PID"
echo "  Or run: pkill -f uvicorn; pkill -f vite"
echo ""
echo "To view logs:"
echo "  tail -f $PROJECT_ROOT/backend.log"
echo "  tail -f $PROJECT_ROOT/frontend.log"
echo ""
