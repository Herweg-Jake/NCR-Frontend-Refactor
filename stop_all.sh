#!/bin/bash

# NCR Platform - Stop All Services
# Stops backend (Docker) and frontend (Node.js)

echo "Stopping NCR Platform services..."
echo ""

# Stop Docker services
echo "Stopping Docker services..."
docker-compose down

# Stop frontend if running
if [ -f .frontend.pid ]; then
    FRONTEND_PID=$(cat .frontend.pid)
    if ps -p $FRONTEND_PID > /dev/null 2>&1; then
        echo "Stopping frontend (PID: $FRONTEND_PID)..."
        kill $FRONTEND_PID
    fi
    rm .frontend.pid
fi

# Kill any remaining Vite processes
pkill -f "vite.*3000" 2>/dev/null || true

echo ""
echo "✓ All services stopped"
