#!/bin/bash

# Test script for Kali machine VNC connection
# This script helps verify that VNC is accessible on the Kali machine

KALI_IP="192.168.102.90"
VNC_PORT="5900"  # Default VNC port

echo "=========================================="
echo "NCR Platform - Kali Machine Test"
echo "=========================================="
echo ""

# Test 1: Ping the machine
echo "Test 1: Checking if Kali machine is reachable..."
if ping -c 3 $KALI_IP > /dev/null 2>&1; then
    echo "✓ Kali machine is reachable at $KALI_IP"
else
    echo "✗ Cannot reach Kali machine at $KALI_IP"
    echo "  Make sure the machine is powered on and network is configured"
    exit 1
fi
echo ""

# Test 2: Check if VNC port is open
echo "Test 2: Checking if VNC port is open..."
if timeout 3 bash -c "cat < /dev/null > /dev/tcp/$KALI_IP/$VNC_PORT" 2>/dev/null; then
    echo "✓ VNC port $VNC_PORT is open on $KALI_IP"
else
    echo "✗ VNC port $VNC_PORT is not accessible on $KALI_IP"
    echo ""
    echo "  To enable VNC on your Kali machine, run:"
    echo "  1. Install VNC server: sudo apt install tigervnc-standalone-server"
    echo "  2. Start VNC: vncserver :0 -geometry 1920x1080 -depth 24"
    echo "  3. Or use x11vnc: x11vnc -display :0 -forever -shared -rfbport 5900"
fi
echo ""

# Test 3: Check common VNC ports
echo "Test 3: Scanning common VNC ports..."
for port in 5900 5901 5902 6080 6081; do
    if timeout 1 bash -c "cat < /dev/null > /dev/tcp/$KALI_IP/$port" 2>/dev/null; then
        echo "✓ Found service on port $port"
    fi
done
echo ""

# Test 4: Check if backend can reach Proxmox
echo "Test 4: Environment check..."
echo "  Backend container should be able to reach: $KALI_IP"
echo "  Proxmox host configured as: ${PVE_HOST:-10.10.0.1}"
echo ""

echo "=========================================="
echo "Next Steps:"
echo "=========================================="
echo "1. Ensure VNC is running on Kali machine (port 5900)"
echo "2. Run the SQL script to add the machine to database:"
echo "   docker exec -i ncr-postgres psql -U ncr_user -d ncr_db < test_kali_setup.sql"
echo "3. Start the backend:"
echo "   docker-compose up -d"
echo "4. Test the API endpoint:"
echo "   curl http://localhost:8000/api/v1/vm/console/{env_id}"
echo ""
