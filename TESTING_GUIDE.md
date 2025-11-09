# Testing Guide: Kali Machine Console Connection

This guide will help you test the proxy integration with your real Kali machine at `192.168.102.90`.

## Prerequisites

1. **Kali machine must be running** and accessible on the network
2. **VNC server must be installed and running** on the Kali machine
3. **Backend services must be running** (docker-compose up)
4. **You must have a test user** in the database

## Step 1: Setup VNC on Kali Machine

SSH into your Kali machine and set up VNC:

### Option A: TigerVNC (Recommended)

```bash
# Install TigerVNC server
sudo apt update
sudo apt install tigervnc-standalone-server tigervnc-common

# Start VNC server
vncserver :0 -geometry 1920x1080 -depth 24

# Set VNC password when prompted
# Note: You'll use this password in the console
```

### Option B: x11vnc (For existing X session)

```bash
# Install x11vnc
sudo apt install x11vnc

# Start x11vnc server on existing display
x11vnc -display :0 -forever -shared -rfbport 5900

# For no password (testing only):
x11vnc -display :0 -forever -shared -rfbport 5900 -nopw
```

### Verify VNC is Running

```bash
# Check if VNC is listening
sudo netstat -tlnp | grep 5900

# Or
sudo ss -tlnp | grep 5900

# Should show something like:
# tcp   0   0 0.0.0.0:5900   0.0.0.0:*   LISTEN   12345/Xvnc
```

## Step 2: Test Network Connectivity

From your host machine (where NCR is running):

```bash
# Make the test script executable
chmod +x test_kali_connection.sh

# Run connectivity tests
./test_kali_connection.sh
```

Expected output:
```
✓ Kali machine is reachable at 192.168.102.90
✓ VNC port 5900 is open on 192.168.102.90
```

## Step 3: Add Kali Machine to Database

First, check your existing users and courses:

```bash
# Connect to database
docker exec -it ncr-postgres psql -U ncr_user -d ncr_db

# Check users
SELECT id, username, role FROM users;

# Check courses
SELECT id, course_name FROM courses;

# Exit
\q
```

Update `test_kali_setup.sql` with the correct `student_id` and `course_id`, then run:

```bash
# Load the test data
docker exec -i ncr-postgres psql -U ncr_user -d ncr_db < test_kali_setup.sql
```

Verify the environment was created:

```bash
docker exec -it ncr-postgres psql -U ncr_user -d ncr_db -c "
SELECT
    e.id as env_id,
    u.username,
    e.instance_name,
    e.ip_address,
    e.vmid,
    e.status
FROM environments e
JOIN users u ON e.student_id = u.id
WHERE e.ip_address = '192.168.102.90';
"
```

Note the `env_id` from the output - you'll need it for testing.

## Step 4: Test Backend API

### Test Console Configuration Endpoint

```bash
# Replace {env_id} with the ID from Step 3
# Replace {access_token} with a valid JWT token

# Get a token by logging in first, or extract from browser cookies
curl -X GET "http://localhost:8000/api/v1/vm/console/1" \
  -H "Cookie: access_token=YOUR_TOKEN_HERE" \
  -v
```

Expected response:
```json
{
  "ticket": "PVE:ticket:...",
  "wsUrl": "ws://localhost:8000/api/v1/vm/vnc/1",
  "port": 5900,
  "vmid": 100,
  "node": "pve-node1",
  "vm_type": "qemu",
  "ip_address": "192.168.102.90"
}
```

### Important: Since Kali is NOT managed by Proxmox

The current implementation expects Proxmox to provide VNC tickets. For a standalone Kali machine, we need to modify the backend to handle direct VNC connections. Let me create an updated version:

## Step 5: Update Backend for Direct VNC Connection

For testing with a standalone machine (not managed by Proxmox), we need to add a fallback mode:

1. The backend should detect when a VM is not actually on Proxmox
2. Instead of getting a Proxmox VNC ticket, connect directly to the VNC server
3. Use the IP address directly

## Step 6: Test WebSocket Connection

You can test the WebSocket connection using a tool like `websocat`:

```bash
# Install websocat (if not installed)
# On Ubuntu/Debian:
# cargo install websocat
# Or download from https://github.com/vi/websocat

# Test WebSocket connection
websocat -v "ws://localhost:8000/api/v1/vm/vnc/1?token=YOUR_TOKEN"
```

## Step 7: Test Through Frontend

1. **Start all services**:
   ```bash
   docker-compose up -d
   ```

2. **Check logs**:
   ```bash
   docker-compose logs -f backend
   ```

3. **Log in to the web interface**:
   - Navigate to http://localhost:3000 (or your frontend URL)
   - Log in with the test user
   - Go to Dashboard

4. **Open VM console**:
   - Find the "Kali Test Machine" environment
   - Click to open the console
   - The noVNC viewer should appear and connect

## Troubleshooting

### Issue: "Failed to connect to console"

**Check 1: Network connectivity**
```bash
# From backend container
docker exec -it ncr-backend ping 192.168.102.90
```

**Check 2: VNC port accessibility**
```bash
# From backend container
docker exec -it ncr-backend nc -zv 192.168.102.90 5900
```

**Check 3: Backend logs**
```bash
docker-compose logs backend | grep -i vnc
docker-compose logs backend | grep -i websocket
```

### Issue: "Authentication failed"

**Solution**: Make sure you're logged in and have a valid JWT token in cookies.

```bash
# Check if token is being sent
# Open browser DevTools > Network tab > Look for WebSocket connection
# Check request headers for Cookie
```

### Issue: "Connection established but black screen"

**Possible causes**:
1. VNC server not running properly on Kali
2. Display not configured correctly
3. VNC password required but not provided

**Solutions**:
```bash
# On Kali machine, restart VNC
vncserver -kill :0
vncserver :0 -geometry 1920x1080 -depth 24

# Or for x11vnc
killall x11vnc
x11vnc -display :0 -forever -shared -rfbport 5900
```

### Issue: WebSocket closes immediately

**Check 1: Look at backend logs for errors**
```bash
docker-compose logs backend | tail -50
```

**Check 2: Verify environment ID is correct**
```bash
docker exec -it ncr-postgres psql -U ncr_user -d ncr_db -c \
  "SELECT * FROM environments WHERE ip_address = '192.168.102.90';"
```

## Advanced Testing

### Test with VNC viewer directly

Before testing through the web interface, verify VNC works directly:

```bash
# Install VNC viewer
sudo apt install tigervnc-viewer

# Connect directly
vncviewer 192.168.102.90:5900
```

If this works, the issue is in the proxy/web integration. If this doesn't work, the issue is with the VNC setup on Kali.

### Monitor WebSocket traffic

```bash
# Install tcpdump in backend container
docker exec -it ncr-backend bash
apt update && apt install tcpdump

# Capture WebSocket traffic
tcpdump -i any -s 0 -X 'tcp port 5900'
```

## Success Criteria

✅ Kali machine is pingable from backend container
✅ VNC port 5900 is accessible from backend container
✅ Environment exists in database with correct IP
✅ Console configuration endpoint returns valid config
✅ WebSocket connection establishes successfully
✅ noVNC viewer shows Kali desktop in browser
✅ Mouse and keyboard input work in console

## Notes for Production

For production with Proxmox-managed VMs:
- The VNC ticket mechanism will work automatically
- No need for direct IP VNC connections
- Proxmox handles all authentication and routing
- This test setup is specifically for validating the proxy architecture

For standalone machines (like this Kali test):
- You may need to add a "direct VNC" mode to the backend
- This bypasses Proxmox ticket authentication
- Useful for hybrid environments or testing
