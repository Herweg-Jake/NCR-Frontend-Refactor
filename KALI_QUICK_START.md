# Quick Start: Testing with Kali Machine

This is a streamlined guide to test the NCR platform with your Kali machine at `192.168.102.90`.

## Step 1: Setup VNC on Kali (One-Time Setup)

SSH into your Kali machine:

```bash
# Install x11vnc (simplest option for testing)
sudo apt update && sudo apt install x11vnc

# Start VNC server (no password for testing)
x11vnc -display :0 -forever -shared -rfbport 5900 -nopw
```

**Keep this terminal open** - VNC server needs to stay running.

## Step 2: Verify Connectivity

From your host machine:

```bash
# Test if Kali is reachable
ping -c 3 192.168.102.90

# Test if VNC port is open
nc -zv 192.168.102.90 5900
```

Both should succeed before continuing.

## Step 3: Add Kali to Database

First, identify your test user ID:

```bash
docker exec -it ncr-postgres psql -U ncr_user -d ncr_db -c \
  "SELECT id, username FROM users WHERE role='student' LIMIT 1;"
```

Note the user ID, then update `test_kali_setup.sql` line 39 with that ID.

Run the SQL script:

```bash
docker exec -i ncr-postgres psql -U ncr_user -d ncr_db < test_kali_setup.sql
```

Get the environment ID from the output (you'll need this):

```bash
docker exec -it ncr-postgres psql -U ncr_user -d ncr_db -c \
  "SELECT id as env_id, instance_name FROM environments WHERE ip_address = '192.168.102.90';"
```

## Step 4: Start Backend Services

```bash
docker-compose up -d backend
docker-compose logs -f backend
```

Watch logs for any errors. Look for:
- `Application startup complete`
- No connection errors

## Step 5: Test the API

Get an auth token by logging in through the frontend, or extract from browser cookies.

Test console config:

```bash
# Replace {env_id} and {your_token}
curl -X GET "http://localhost:8000/api/v1/vm/console/1" \
  -H "Cookie: access_token=YOUR_TOKEN" \
  -v
```

Expected response includes:
```json
{
  "wsUrl": "ws://localhost:8000/api/v1/vm/vnc/1",
  "ip_address": "192.168.102.90",
  "node": "standalone"
}
```

## Step 6: Test Through Frontend

1. Start frontend: `cd frontend && npm run dev`
2. Open http://localhost:3000
3. Log in with test user
4. Navigate to Dashboard
5. Click "Kali Test Machine"
6. **You should see your Kali desktop!**

## Troubleshooting

### VNC not connecting?

```bash
# On Kali, check if VNC is running
ps aux | grep x11vnc

# Restart VNC if needed
killall x11vnc
x11vnc -display :0 -forever -shared -rfbport 5900 -nopw
```

### Backend logs show "Connection refused"?

```bash
# Check backend can reach Kali
docker exec -it ncr-backend ping 192.168.102.90
docker exec -it ncr-backend nc -zv 192.168.102.90 5900
```

If ping works but nc fails, firewall is blocking port 5900:

```bash
# On Kali, allow VNC through firewall
sudo ufw allow 5900/tcp
```

### WebSocket closes immediately?

Check backend logs:
```bash
docker-compose logs backend | grep -i "websocket\|vnc"
```

Common issues:
- Wrong environment ID
- Invalid auth token
- VNC server not running on Kali

### Black screen but connection works?

VNC connected but display issue:

```bash
# On Kali, ensure X server is running
echo $DISPLAY  # Should show :0 or :1

# Restart VNC with specific display
x11vnc -display :0 -forever -shared -rfbport 5900 -nopw
```

## What's Different for Standalone Machines?

The backend now supports two modes:

**Proxmox Mode** (production):
- Gets VNC tickets from Proxmox API
- Uses Proxmox authentication
- Set `node` to actual Proxmox node name

**Standalone Mode** (testing/hybrid):
- Connects directly to VNC server via IP
- No Proxmox tickets needed
- Set `node` to `'standalone'`, `'direct'`, or `'none'`

Your Kali machine uses standalone mode since it's not managed by Proxmox.

## Security Note

⚠️ **For testing only!**

The Kali VNC setup (`-nopw`) has **no password** protection. This is fine for:
- Isolated test networks
- Non-sensitive development
- Behind firewall

For production or sensitive data:
```bash
# Set VNC password
x11vnc -display :0 -forever -shared -rfbport 5900 -usepw
# Enter password when prompted
```

## Success Checklist

- ✅ VNC running on Kali (port 5900)
- ✅ Kali reachable from backend container
- ✅ Environment created in database (node='standalone')
- ✅ Backend API returns console config
- ✅ WebSocket connection establishes
- ✅ Kali desktop visible in browser
- ✅ Mouse/keyboard input working

## Next Steps After Testing

Once validated with Kali:

1. **For Proxmox VMs**: Change `node` field to actual Proxmox node name
2. **For production**: Implement proper VNC authentication
3. **For scaling**: Configure the separate proxy service for load balancing
4. **For security**: Enable SSL/TLS for all WebSocket connections

The integration is designed to work seamlessly with both modes!
