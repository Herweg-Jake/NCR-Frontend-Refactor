# Proxmox Setup Guide for NCR Platform

This guide explains how to set up the NCR platform with your Proxmox cluster and Kali machine.

## Prerequisites

- Proxmox cluster running and accessible
- Kali VM (192.168.102.90) running in Proxmox
- Docker and docker-compose installed
- PostgreSQL container running

## Quick Setup (Recommended)

Use the automated setup script:

```bash
# Make sure PostgreSQL is running
docker-compose up -d postgres

# Run the setup script (will prompt for Proxmox details)
./setup_database.sh
```

The script will ask you for:
- **VM ID**: The Proxmox VMID (you can find this in the Proxmox web UI)
- **Node Name**: The Proxmox node where the VM is running (e.g., `pve`, `pve-node1`)
- **IP Address**: The VM's IP address (default: 192.168.102.90)
- **VM Type**: Either `qemu` (VM) or `lxc` (container)

## Manual Setup

If you prefer manual setup:

### 1. Find Your Proxmox VM Information

Log into your Proxmox web interface and note:

**For the Kali VM at 192.168.102.90:**
- VM ID (shown in Proxmox, e.g., `100`, `101`, etc.)
- Node name (shown in left sidebar, e.g., `pve`, `pve-node1`, `proxmox1`)
- VM type (`qemu` for VMs, `lxc` for containers)

You can also get this via SSH to Proxmox:

```bash
# SSH to Proxmox
ssh root@your-proxmox-host

# List all VMs and containers
qm list          # Lists QEMU VMs
pct list         # Lists LXC containers

# Find by IP (if qemu-guest-agent is installed)
qm list | grep -i kali
```

### 2. Create Database Schema

```bash
# Create the tables
docker exec -i ncr-postgres psql -U ncr_user -d ncr_db < backend/schema.sql

# Verify users were created
docker exec -it ncr-postgres psql -U ncr_user -d ncr_db -c \
  "SELECT id, username, role FROM users;"
```

You should see:
```
 id | username   | role
----+------------+------------
  1 | admin      | admin
  2 | student    | student
  3 | instructor | instructor
```

### 3. Update Proxmox Configuration in setup_kali_proxmox.sql

Edit `backend/setup_kali_proxmox.sql` and update these values:

```sql
VALUES (
    ...
    100,        -- Replace with actual VMID from Proxmox
    'pve',      -- Replace with actual node name from Proxmox
    ...
)
```

### 4. Run the Setup Script

```bash
docker exec -i ncr-postgres psql -U ncr_user -d ncr_db < backend/setup_kali_proxmox.sql
```

### 5. Verify Setup

```bash
docker exec -it ncr-postgres psql -U ncr_user -d ncr_db -c \
  "SELECT e.id, e.instance_name, e.vmid, e.node, e.ip_address
   FROM environments e
   WHERE e.ip_address = '192.168.102.90';"
```

## Configuration Files

The backend needs to know how to connect to Proxmox. Update your environment variables:

### Update docker-compose.yml or .env

```yaml
environment:
  # Proxmox settings
  PVE_HOST: your-proxmox-host      # e.g., 10.10.0.1 or proxmox.yourdomain.com
  PVE_USER: root@pam               # Proxmox user (usually root@pam)
  PVE_PASSWORD: your-password      # Proxmox password
  PVE_VERIFY_SSL: false            # Set to true if using valid SSL cert
```

Or create a `.env` file in the backend directory:

```bash
cat > backend/.env << EOF
PVE_HOST=10.10.0.1
PVE_USER=root@pam
PVE_PASSWORD=your-proxmox-password
PVE_VERIFY_SSL=false
EOF
```

## Test the Connection

### 1. Start the Backend

```bash
docker-compose up -d backend
docker-compose logs -f backend
```

Look for successful startup messages and no Proxmox connection errors.

### 2. Test Proxmox API Access

The backend should be able to query Proxmox. Check logs for:
```
INFO: Application startup complete
```

### 3. Get Environment ID

```bash
ENV_ID=$(docker exec -it ncr-postgres psql -U ncr_user -d ncr_db -t -c \
  "SELECT id FROM environments WHERE ip_address = '192.168.102.90' LIMIT 1;" | tr -d ' \n\r')

echo "Environment ID: $ENV_ID"
```

### 4. Test Console API

```bash
# You'll need a valid auth token - get it by logging in through the frontend
# or use this test without auth (will fail with 401, but shows endpoint is working)
curl -v http://localhost:8000/api/v1/vm/console/$ENV_ID
```

## How Proxmox Integration Works

When a student accesses the VM console:

1. **Frontend** requests console config: `GET /api/v1/vm/console/{env_id}`

2. **Backend** queries database for VM details (vmid, node, ip_address)

3. **Backend** calls Proxmox API:
   ```python
   # For QEMU VMs
   proxmox.nodes(node).qemu(vmid).vncproxy.post()

   # For LXC containers
   proxmox.nodes(node).lxc(vmid).vncproxy.post()
   ```

4. **Proxmox** returns VNC ticket and port:
   ```json
   {
     "ticket": "PVE:ticket:...",
     "port": 5900
   }
   ```

5. **Backend** returns WebSocket URL to frontend:
   ```json
   {
     "wsUrl": "ws://backend:8000/api/v1/vm/vnc/1",
     "ticket": "PVE:...",
     "port": 5900
   }
   ```

6. **Frontend** connects to WebSocket endpoint

7. **Backend WebSocket** connects to Proxmox VNC server and proxies traffic

8. **Student** sees VM console in browser!

## Troubleshooting

### "Could not locate VM on any node"

**Problem**: Backend can't find the VM in Proxmox.

**Solution**:
1. Verify VMID is correct in database
2. Check VM is actually running in Proxmox
3. Verify Proxmox credentials in environment variables

```bash
# Check if backend can reach Proxmox
docker exec -it ncr-backend curl -k https://$PVE_HOST:8006/api2/json/nodes
```

### "Failed to get VNC ticket"

**Problem**: Proxmox API call failed.

**Solutions**:
1. Check Proxmox user has proper permissions
2. Verify VM is in 'running' state
3. Check Proxmox logs: `/var/log/pve/tasks/`

```bash
# On Proxmox server, check if VM is running
qm status 100  # Replace 100 with your VMID
```

### "Connection refused" when connecting to console

**Problem**: VNC WebSocket connection fails.

**Solutions**:
1. Ensure VM is running
2. Check firewall rules on Proxmox
3. Verify VNC is enabled on the VM

```bash
# Check VM config on Proxmox
qm config 100  # Replace with your VMID
```

### Database says "relation 'users' does not exist"

**Problem**: Database schema not created.

**Solution**: Run the schema creation script:

```bash
docker exec -i ncr-postgres psql -U ncr_user -d ncr_db < backend/schema.sql
```

## Test Credentials

After running the setup, you can log in with:

**Student Account:**
- Username: `student`
- Password: `student`

**Instructor Account:**
- Username: `instructor`
- Password: `instructor`

**Admin Account:**
- Username: `admin`
- Password: `admin`

⚠️ **Change these passwords in production!**

## Security Best Practices

1. **Change default passwords** after initial setup
2. **Use strong Proxmox credentials** and store them securely
3. **Enable SSL/TLS** on Proxmox (set `PVE_VERIFY_SSL=true`)
4. **Restrict Proxmox API access** to backend container IP only
5. **Use environment variables** for sensitive configuration
6. **Enable CSRF protection** in production
7. **Use HTTPS/WSS** for WebSocket connections in production

## Common Proxmox Node Names

Different installations use different naming:
- `pve` - Default single-node installation
- `pve-node1`, `pve-node2` - Multi-node cluster
- `proxmox1`, `proxmox2` - Custom naming
- Check your Proxmox web UI left sidebar for the exact name

## Next Steps

After setup is complete:

1. ✅ Start the frontend: `cd frontend && npm run dev`
2. ✅ Navigate to http://localhost:3000
3. ✅ Log in as `student` / `student`
4. ✅ Click on "Kali Linux - Security Lab"
5. ✅ See your Kali desktop in the browser!

If everything works, you can now:
- Add more VMs to the platform
- Create more courses and students
- Configure additional Proxmox nodes
- Deploy to production
