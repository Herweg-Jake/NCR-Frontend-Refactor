#!/bin/bash

# NCR Quick Start Script
echo "🚀 Starting NCR Development Environment..."

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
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

echo -e "${BLUE}Checking requirements...${NC}"
REQUIREMENTS_OK=true
check_requirement docker || REQUIREMENTS_OK=false
check_requirement docker-compose || REQUIREMENTS_OK=false
check_requirement node || REQUIREMENTS_OK=false
check_requirement npm || REQUIREMENTS_OK=false

if [ "$REQUIREMENTS_OK" = false ]; then
    echo -e "${RED}❌ Missing required dependencies. Please install them and try again.${NC}"
    exit 1
fi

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

# Check if dependencies need to be installed/updated
if [ ! -d "node_modules" ] || [ package.json -nt node_modules ]; then
    echo -e "${BLUE}Installing/updating frontend dependencies...${NC}"
    npm install
    if [ $? -ne 0 ]; then
        echo -e "${RED}❌ Failed to install frontend dependencies${NC}"
        exit 1
    fi
    echo -e "${GREEN}✅ Frontend dependencies installed${NC}"
else
    echo -e "${GREEN}✅ Frontend dependencies up to date${NC}"
fi

# Start frontend
echo -e "${BLUE}Starting frontend development server...${NC}"
npm run dev &
FRONTEND_PID=$!
cd ..

echo -e "\n${GREEN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${GREEN}✨ NCR Development Environment is Ready! ✨${NC}"
echo -e "${GREEN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e ""
echo -e "  ${BLUE}🌐 Frontend:${NC}     ${GREEN}http://localhost:3000${NC}"
echo -e "  ${BLUE}🔌 Backend API:${NC}  ${GREEN}http://localhost:8000${NC}"
echo -e "  ${BLUE}📚 API Docs:${NC}     ${GREEN}http://localhost:8000/docs${NC}"
echo -e ""
echo -e "${YELLOW}💡 Features:${NC}"
echo -e "  • Dark/Light theme toggle in header"
echo -e "  • Real-time WebSocket connections"
echo -e "  • VM management interface"
echo -e ""
echo -e "${YELLOW}Press Ctrl+C to stop all services${NC}"
echo -e ""

# Handle shutdown
trap cleanup INT TERM EXIT

cleanup() {
    echo -e "\n${YELLOW}🛑 Shutting down services...${NC}"

    # Kill frontend
    if [ ! -z "$FRONTEND_PID" ]; then
        echo -e "${BLUE}Stopping frontend...${NC}"
        kill $FRONTEND_PID 2>/dev/null
        # Kill any remaining node processes for vite
        pkill -f "vite" 2>/dev/null
    fi

    # Kill backend
    if [ ! -z "$BACKEND_PID" ]; then
        echo -e "${BLUE}Stopping backend...${NC}"
        kill $BACKEND_PID 2>/dev/null
    fi

    # Stop Docker services
    if [ -f "docker-compose.yml" ]; then
        echo -e "${BLUE}Stopping Docker services...${NC}"
        docker-compose down -v 2>/dev/null
    else
        docker stop ncr-postgres ncr-redis 2>/dev/null
        docker rm ncr-postgres ncr-redis 2>/dev/null
    fi

    echo -e "${GREEN}✅ Shutdown complete${NC}"
    exit 0
}

# Wait for user interrupt
wait