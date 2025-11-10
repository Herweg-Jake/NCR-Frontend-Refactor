# NCR Platform - Quick Setup Guide

## Setup Database and Kali VM

Since you mentioned your Kali machine (192.168.102.90) is in Proxmox, here's how to get everything working:

### Step 1: Initialize the Database

The error you got (`relation "users" does not exist`) means the database tables haven't been created yet.

Run the automated setup script:

```bash
# Make sure you're in the project root
cd /home/user/NCR-Frontend-Refactor

# Ensure PostgreSQL is running
docker-compose up -d postgres

# Wait a few seconds for it to start, then run setup
./setup_database.sh
```

The script will prompt you for:
- **Proxmox VM ID**: Find this in your Proxmox web UI (the number next to your Kali VM)
- **Proxmox Node Name**: Also in Proxmox UI, usually `pve`, `pve-node1`, etc.
- **VM IP**: 192.168.102.90 (default)
- **VM Type**: `qemu` for VM or `lxc` for container

### Step 2: Find Your Proxmox Information

**Option A: Via Proxmox Web UI**
1. Open Proxmox web interface (usually https://your-proxmox-ip:8006)
2. Look in the left sidebar under your datacenter
3. Find your Kali VM
4. Note the:
   - **VM ID** (number shown next to VM name, e.g., `100`)
   - **Node** (server name in the tree, e.g., `pve`)

**Option B: Via SSH to Proxmox**
```bash
# SSH to your Proxmox host
ssh root@your-proxmox-ip

# List all VMs to find the Kali VM
qm list

# Output will show:
#   VMID NAME                 STATUS     MEM(MB)    BOOTDISK(GB) PID
#   100  kali-linux           running    4096       32.00        12345
```

The VMID is the number in the first column.

### Step 3: Configure Backend Proxmox Access

The backend needs credentials to access Proxmox. Update your `docker-compose.yml` or create a `.env` file:

```bash
# Option 1: Update docker-compose.yml
# Edit the backend environment section with your Proxmox details:
#   PVE_HOST: 10.10.0.1              # Your Proxmox IP
#   PVE_USER: root@pam               # Proxmox user
#   PVE_PASSWORD: your-password      # Proxmox password

# Option 2: Create .env file (recommended for security)
cat > .env << 'ENVEOF'
PVE_HOST=10.10.0.1
PVE_USER=root@pam
PVE_PASSWORD=your-proxmox-password
PVE_VERIFY_SSL=false
ENVEOF
```

### Step 4: Start Services and Test

```bash
# Start all services
docker-compose up -d

# Check backend logs for errors
docker-compose logs -f backend

# You should see:
#   INFO: Application startup complete
```

### Step 5: Test Login

1. **Start frontend** (if not already running):
   ```bash
   cd frontend
   npm install
   npm run dev
   ```

2. **Open browser**: http://localhost:3000

3. **Login**:
   - Username: `student`
   - Password: `student`

4. **Navigate to Dashboard**

5. **Click on "Kali Linux - Security Lab"**

6. **You should see your Kali desktop!** 🎉

## Troubleshooting

### "relation 'users' does not exist"

**Fix**: Run the database schema setup:
```bash
docker exec -i ncr-postgres psql -U ncr_user -d ncr_db < backend/schema.sql
```

### "Could not locate VM on any node"

**Fix**: The VMID or node name in the database doesn't match Proxmox.

1. Verify your VM is running in Proxmox
2. Check the VMID matches what's in the database
3. Update if needed:
   ```bash
   docker exec -it ncr-postgres psql -U ncr_user -d ncr_db
   UPDATE environments SET vmid = 100, node = 'pve' WHERE ip_address = '192.168.102.90';
   \q
   ```

### "Failed to get VNC ticket"

**Fix**: Backend can't connect to Proxmox API.

1. Check Proxmox credentials in docker-compose.yml
2. Verify backend can reach Proxmox:
   ```bash
   docker exec -it ncr-backend ping your-proxmox-ip
   ```

### Backend won't start

**Fix**: Check logs for specific error:
```bash
docker-compose logs backend | tail -50
```

Common issues:
- Database not ready: Wait 10 seconds and restart backend
- Missing environment variables: Check PVE_HOST, PVE_USER, PVE_PASSWORD

## Quick Reference

**Test Credentials:**
- Student: `student` / `student`
- Instructor: `instructor` / `instructor`  
- Admin: `admin` / `admin`

**Useful Commands:**
```bash
# Check database
docker exec -it ncr-postgres psql -U ncr_user -d ncr_db

# View environments
SELECT id, instance_name, vmid, node FROM environments;

# View users
SELECT id, username, role FROM users;

# Restart backend
docker-compose restart backend

# View logs
docker-compose logs -f backend
```

## What's Next?

Once you have the Kali VM working:
- Add more VMs to the platform
- Create additional courses
- Assign VMs to different students
- Set up instructor accounts to monitor students

See `PROXMOX_SETUP.md` for detailed configuration options.
