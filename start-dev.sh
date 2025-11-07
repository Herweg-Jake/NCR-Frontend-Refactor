#!/bin/bash

# NCR Quick Start Script
echo "🚀 Starting NCR Development Environment..."

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Check requirements
check_requirement() {
    if ! command -v $1 &> /dev/null; then
        echo -e "${RED}❌ $1 is not installed${NC}"
        return 1
    else
        echo -e "${GREEN}✅ $1 is installed${NC}"
        return 0
    fi
}

echo "Checking requirements..."
check_requirement docker
check_requirement docker-compose
check_requirement node
check_requirement npm

# Function to wait for service
wait_for_service() {
    echo -e "${YELLOW}Waiting for $1 to be ready...${NC}"
    until [ "$2" ]; do
        sleep 2
    done
    echo -e "${GREEN}$1 is ready!${NC}"
}

# Start backend services
echo -e "\n${YELLOW}Starting backend services...${NC}"

# Option 1: Using Docker Compose
if [ -f "docker-compose.yml" ]; then
    docker-compose down
    docker-compose up -d
    
    # Wait for services
    sleep 5
    
    # Check backend health
    until curl -f http://localhost:8000/health &>/dev/null; do
        echo "Waiting for backend..."
        sleep 2
    done
    echo -e "${GREEN}Backend is ready!${NC}"
    
else
    # Option 2: Using individual Docker containers
    echo "Starting PostgreSQL..."
    docker stop ncr-postgres 2>/dev/null
    docker rm ncr-postgres 2>/dev/null
    docker run -d --name ncr-postgres \
        -e POSTGRES_USER=ncr_user \
        -e POSTGRES_PASSWORD=ncr_password \
        -e POSTGRES_DB=ncr_db \
        -p 5432:5432 \
        postgres:15-alpine
    
    echo "Starting Redis..."
    docker stop ncr-redis 2>/dev/null
    docker rm ncr-redis 2>/dev/null
    docker run -d --name ncr-redis \
        -p 6379:6379 \
        redis:7-alpine
    
    # Wait for services
    sleep 5
    
    # Start backend Python app
    echo "Starting backend application..."
    cd backend
    if [ ! -d "venv" ]; then
        python3 -m venv venv
    fi
    source venv/bin/activate
    pip install -q -r requirements.txt
    
    # Start backend in background
    python main.py &
    BACKEND_PID=$!
    echo "Backend PID: $BACKEND_PID"
    cd ..
fi

# Start frontend
echo -e "\n${YELLOW}Starting frontend...${NC}"
cd frontend

# Install dependencies if needed
if [ ! -d "node_modules" ]; then
    echo "Installing frontend dependencies..."
    npm install
fi

# Start frontend
echo -e "${GREEN}Starting frontend development server...${NC}"
npm run dev &
FRONTEND_PID=$!

echo -e "\n${GREEN}✨ NCR is ready!${NC}"
echo -e "Frontend: ${GREEN}http://localhost:3000${NC}"
echo -e "Backend API: ${GREEN}http://localhost:8000${NC}"
echo -e "API Docs: ${GREEN}http://localhost:8000/docs${NC}"
echo -e "\nPress Ctrl+C to stop all services"

# Handle shutdown
trap cleanup EXIT

cleanup() {
    echo -e "\n${YELLOW}Shutting down services...${NC}"
    
    if [ ! -z "$FRONTEND_PID" ]; then
        kill $FRONTEND_PID 2>/dev/null
    fi
    
    if [ ! -z "$BACKEND_PID" ]; then
        kill $BACKEND_PID 2>/dev/null
    fi
    
    if [ -f "docker-compose.yml" ]; then
        docker-compose down
    else
        docker stop ncr-postgres ncr-redis 2>/dev/null
    fi
    
    echo -e "${GREEN}Shutdown complete${NC}"
}

# Wait for user interrupt
wait