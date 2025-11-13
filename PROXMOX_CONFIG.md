# Proxmox API Configuration Guide

This guide explains how to configure the backend to connect to your Proxmox server.

## Prerequisites

1. A running Proxmox VE server (version 6.x or 7.x+)
2. Network connectivity from the backend server to Proxmox
3. Valid Proxmox user credentials with appropriate permissions

## Required Permissions

The Proxmox user account needs the following permissions:
- **VM.Monitor** - View VM status
- **VM.PowerMgmt** - Start/stop VMs
- **VM.Console** - Access VM console (VNC/SSH)
- **Datastore.Audit** - View storage information
- **Sys.Audit** - View system information

### Creating a Proxmox User (Recommended)

Instead of using the root account, create a dedicated user for the NCR platform:

```bash
# On your Proxmox server:
pveum user add ncr@pve
pveum passwd ncr@pve

# Grant necessary permissions
pveum aclmod / -user ncr@pve -role PVEVMAdmin
```

## Backend Configuration

### Step 1: Create Environment File

The backend requires a `.env` file with Proxmox credentials. Create it from the example:

```bash
cd backend
cp .env.example .env
```

### Step 2: Configure Proxmox Variables

Edit the `.env` file and set the following variables:

```bash
# Proxmox Configuration
PVE_HOST=your-proxmox-server.example.com    # Proxmox hostname or IP
PVE_USER=root@pam                            # Proxmox username@realm
PVE_PASSWORD=your-proxmox-password           # Proxmox password
PVE_VERIFY_SSL=false                         # Set to true if using valid SSL cert
```

#### Configuration Details

| Variable | Description | Example |
|----------|-------------|---------|
| `PVE_HOST` | Proxmox server hostname or IP address | `10.10.0.50` or `pve.example.com` |
| `PVE_USER` | Username with authentication realm | `root@pam` or `ncr@pve` |
| `PVE_PASSWORD` | Password for the Proxmox user | `yourSecurePassword123` |
| `PVE_VERIFY_SSL` | Enable SSL certificate verification | `false` (for self-signed) or `true` |

#### Authentication Realms

Proxmox supports different authentication realms:
- `@pam` - Linux PAM authentication (local users)
- `@pve` - Proxmox VE authentication
- `@ldap` - LDAP/Active Directory (if configured)

### Step 3: Configure Other Required Variables

The `.env` file also needs database, Redis, and other settings. Example:

```bash
# Environment
ENVIRONMENT=development

# Database
DB_USER=ncr_user
DB_PASSWORD=your_db_password
DB_HOST=localhost
DB_PORT=5432
DB_NAME=ncr_db

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379

# Security
SECRET_KEY=your-random-secret-key-here

# CORS (adjust for your frontend URL)
CORS_ORIGINS=["http://localhost:3000", "http://localhost:5173"]

# Keycloak (if using SSO)
KEYCLOAK_URL=https://your-keycloak-server
KEYCLOAK_REALM=ncr
KEYCLOAK_CLIENT_ID=ncr-backend
KEYCLOAK_CLIENT_SECRET=your-client-secret
KEYCLOAK_REDIRECT_URI=http://localhost:8000/api/v1/auth/callback

# Frontend URL
FRONTEND_URL=http://localhost:3000
```

## Testing the Connection

After configuring the `.env` file, test the Proxmox connection:

```bash
cd backend
python test_proxmox.py
```

The script will:
1. Check if all required variables are set
2. Attempt to connect to Proxmox
3. List all available nodes
4. Display VMs and containers on each node
5. Report any connection issues

### Expected Output (Success)

```
============================================================
PROXMOX API CONNECTION TEST
============================================================

1. Checking Configuration...
   PVE_HOST: 10.10.0.50
   PVE_USER: root@pam
   PVE_PASSWORD: ********
   PVE_VERIFY_SSL: False

2. Testing Connection...
   ✓ Connection established successfully!

3. Fetching Cluster Information...
   ✓ Found 1 node(s):
      - pve: online (CPU: 12.5%)

4. Testing VM/Container Operations...
   Node: pve
      ✓ QEMU VMs: 5
         • VM 100: kali-template (stopped)
         • VM 101: ubuntu-server (running)
      ✓ LXC Containers: 2
         • CT 200: debian-container (running)

   Total: 5 VMs, 2 Containers

5. Testing VM Status Retrieval...
   ✓ VM status operations available

============================================================
✅ ALL TESTS PASSED - Proxmox API is working correctly!
============================================================
```

## Troubleshooting

### Issue: "Proxmox configuration is incomplete"

**Cause:** One or more required environment variables are not set.

**Solution:**
1. Ensure `.env` file exists in the `backend/` directory
2. Verify all Proxmox variables are set: `PVE_HOST`, `PVE_USER`, `PVE_PASSWORD`
3. Check for typos in variable names (they are case-sensitive)

### Issue: "Cannot connect to Proxmox server"

**Possible Causes:**
- Proxmox server is offline or unreachable
- Firewall blocking port 8006 (Proxmox default web UI port)
- Incorrect hostname/IP in `PVE_HOST`

**Solutions:**
1. Verify Proxmox is running: `ssh user@proxmox-host` then `systemctl status pve-cluster`
2. Test network connectivity: `ping your-proxmox-host`
3. Test API port: `curl -k https://your-proxmox-host:8006`
4. Check firewall rules on both servers

### Issue: "Proxmox authentication failed"

**Possible Causes:**
- Incorrect username or password
- Wrong authentication realm
- Account locked or disabled

**Solutions:**
1. Verify credentials by logging into Proxmox web UI
2. Ensure username includes realm (e.g., `root@pam` not just `root`)
3. Check account status in Proxmox: Datacenter → Permissions → Users

### Issue: "Insufficient permissions"

**Cause:** User account doesn't have necessary permissions.

**Solution:**
Grant required permissions in Proxmox web UI:
1. Navigate to Datacenter → Permissions → Add → User Permission
2. Path: `/`
3. User: Select your user (e.g., `ncr@pve`)
4. Role: `PVEVMAdmin` or custom role with required permissions
5. Propagate: ✓ (checked)

### Issue: SSL Certificate Errors

**Cause:** Proxmox is using a self-signed certificate.

**Solutions:**
1. **Quick fix:** Set `PVE_VERIFY_SSL=false` in `.env` (not recommended for production)
2. **Proper fix:** Install a valid SSL certificate on Proxmox:
   ```bash
   # On Proxmox server
   pvenode cert set /path/to/certificate.crt --key /path/to/private.key
   systemctl restart pveproxy
   ```

## Network Configuration

### Firewall Rules

If using a firewall, allow these connections:

**On Backend Server:**
- Outbound HTTPS to Proxmox (port 8006)

**On Proxmox Server:**
- Inbound HTTPS from backend server (port 8006)

### Example iptables Rule (Proxmox)

```bash
iptables -A INPUT -p tcp --dport 8006 -s <backend-server-ip> -j ACCEPT
```

## Security Best Practices

1. **Use dedicated user account** - Don't use `root@pam` in production
2. **Principle of least privilege** - Grant only required permissions
3. **Use valid SSL certificates** - Set `PVE_VERIFY_SSL=true` in production
4. **Secure .env file** - Set proper file permissions:
   ```bash
   chmod 600 backend/.env
   ```
5. **Use secrets management** - In production, use Docker secrets or vault systems
6. **Network isolation** - Use VPN or private network between backend and Proxmox

## Docker Configuration

If running the backend in Docker, pass environment variables:

### docker-compose.yml Example

```yaml
services:
  backend:
    build: ./backend
    environment:
      - PVE_HOST=${PVE_HOST}
      - PVE_USER=${PVE_USER}
      - PVE_PASSWORD=${PVE_PASSWORD}
      - PVE_VERIFY_SSL=${PVE_VERIFY_SSL}
    env_file:
      - ./backend/.env
    networks:
      - ncr-network
```

### Docker Network Access

If Proxmox is on the host machine, use `host.docker.internal`:

```bash
PVE_HOST=host.docker.internal
```

Or use `network_mode: "host"` in docker-compose.yml:

```yaml
services:
  backend:
    network_mode: "host"
```

## Verifying Configuration in Running Application

Once the backend is running, check the logs:

```bash
# If running with Docker
docker logs ncr-backend

# Look for these messages:
# ✓ Connecting to Proxmox at <your-host>...
# ✓ Proxmox connection established successfully
```

### API Health Check

Test the admin nodes endpoint:

```bash
curl -X GET http://localhost:8000/api/v1/admin/nodes \
  -H "Cookie: access_token=your-jwt-token"
```

Expected response:
```json
{
  "nodes": [
    {
      "name": "pve",
      "status": "online",
      "online": true,
      "cpu_usage": 0.125,
      "memory_used": 8589934592,
      "memory_total": 17179869184,
      "uptime": 1234567
    }
  ]
}
```

## Additional Resources

- [Proxmox VE API Documentation](https://pve.proxmox.com/pve-docs/api-viewer/)
- [Proxmoxer Python Library](https://github.com/proxmoxer/proxmoxer)
- [Proxmox User Management](https://pve.proxmox.com/wiki/User_Management)

## Need Help?

If you're still experiencing issues:

1. Run the diagnostic script: `python backend/test_proxmox.py`
2. Check backend logs for detailed error messages
3. Verify all environment variables are correctly set
4. Ensure network connectivity between backend and Proxmox
5. Check Proxmox server logs: `/var/log/pveproxy/access.log`
