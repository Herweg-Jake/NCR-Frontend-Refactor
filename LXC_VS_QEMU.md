# LXC vs QEMU VM Guide for NCR Frontend

## The Problem

The NCR Frontend dashboard was designed primarily for **QEMU VMs** with graphical interfaces, but Proxmox also supports **LXC containers** which work differently.

## Key Differences

| Feature | QEMU VM | LXC Container |
|---------|---------|---------------|
| Type | Full virtual machine | OS-level virtualization |
| Boot | Full OS boot | Shared kernel with host |
| Graphics | Has graphical display | Typically headless |
| VNC | Built-in VNC support | No native VNC |
| Console | Graphical (VNC/SPICE) | Text terminal (TTY) |
| Resource | Heavier | Lighter |
| Use Case | Desktop/GUI apps | Services/CLI tools |

## VNC Console Compatibility

### ✅ QEMU VMs - Full VNC Support
```bash
# VNC works out of the box for QEMU VMs
# Proxmox provides built-in VNC proxy
qm vncproxy <vmid>
```

### ❌ LXC Containers - No VNC by Default
```bash
# LXC containers use console/terminal access
pct console <vmid>

# VNC requires manual X server setup (complex and uncommon)
```

## Recommended Approaches

### Option 1: Use QEMU VMs for Student Environments (Recommended)

For **lab environments where students need a graphical desktop**, use QEMU VMs:

```bash
# Create a QEMU VM with GUI
qm create <vmid> --memory 2048 --cores 2 --net0 virtio,bridge=vmbr0
qm set <vmid> --ide2 ubuntu-desktop.iso,media=cdrom
qm set <vmid> --boot order=ide2
qm set <vmid> --vga std  # Enables VNC
qm start <vmid>

# Access VNC
qm vncproxy <vmid>
```

**This works perfectly with your NCR dashboards!**

### Option 2: Use LXC for Backend Services Only

Use LXC containers for **server/service-based labs** without GUI:

```bash
# Create LXC container for web server lab
pct create <vmid> local:vztmpl/ubuntu-22.04-standard_22.04-1_amd64.tar.zst \
  --hostname webserver --memory 512 --cores 1 --net0 name=eth0,bridge=vmbr0

pct start <vmid>
pct console <vmid>  # Text-based console (not VNC)
```

**For this, update the dashboard to use:**
- Shell/terminal access instead of VNC
- Text-based console (like Proxmox's built-in console)
- SSH access for students

### Option 3: Enable X Server in LXC (Not Recommended - Complex)

If you really need GUI in LXC:

```bash
# Install X server and VNC in container
pct enter <vmid>
apt update
apt install -y xfce4 xfce4-goodies x11vnc tightvncserver
apt install -y dbus-x11 xinit

# Start X server
startx &

# Then start x11vnc
x11vnc -display :0 -forever -shared -rfbport 5900 -nopw
```

**Issues with this approach:**
- Complex setup
- Resource intensive
- Defeats the purpose of lightweight containers
- Not standard for LXC

## Updating Your Database for VM Types

Your `environments` table has a `vm_type` field. Use it correctly:

```sql
-- For QEMU VMs (with VNC support)
UPDATE environments SET vm_type = 'qemu' WHERE id = X;

-- For LXC containers (no VNC)
UPDATE environments SET vm_type = 'lxc' WHERE id = Y;
```

## Modifying the Dashboard for LXC Support

### Backend: Detect VM Type and Provide Appropriate Console

The current code already checks `vm_type`, but we need to handle LXC differently:

```python
# In vm_operations.py - console endpoint
if env.vm_type == "lxc":
    # Return terminal/shell console URL instead of VNC
    return {
        "console_type": "terminal",
        "url": f"/api/v1/lxc/console/{env_id}",
        "message": "LXC containers use terminal console, not VNC"
    }
else:  # qemu
    # Return VNC console as usual
    return {
        "console_type": "vnc",
        "wsUrl": vnc_url,
        "ticket": ticket
    }
```

### Frontend: Show Different Console for LXC

```tsx
// In VMConsole component
if (consoleConfig.console_type === 'terminal') {
  return <TerminalConsole vmId={vm.id} />
} else {
  return <VNCConsole config={consoleConfig} />
}
```

## Recommendations for Your Setup

### For Student Lab Environments:

1. **Use QEMU VMs** - Students get full desktop environment
   - Ubuntu Desktop VM
   - Kali Linux VM (not container)
   - Windows VM
   - VNC console works perfectly

2. **Use LXC for instructors** - Internal services, testing
   - Web servers
   - Databases
   - API services
   - Access via SSH or text console

### Current Issue Resolution:

**Your Kali LXC container won't work with VNC** because:
1. It's an LXC container (not a VM)
2. No X server running
3. Designed for CLI use

**Solutions:**
- Convert to QEMU VM if you need GUI access
- Or use SSH/terminal console for container access
- Update your database to mark it as 'lxc' type so dashboard shows appropriate console

## Quick Check: What Type Are Your Environments?

```sql
SELECT id, instance_name, vm_type, vmid, node
FROM environments;
```

- If `vm_type = 'qemu'` → VNC console will work (once VM is started)
- If `vm_type = 'lxc'` → Need terminal console instead

## Summary

**For VNC to work:**
- ✅ Use QEMU VMs with GUI operating systems
- ✅ Ensure VM has VGA/display configured
- ✅ VM must be running

**For LXC containers:**
- ❌ VNC not supported natively
- ✅ Use terminal/shell console
- ✅ Good for backend services, not desktops

**Your dashboard currently supports both**, but the console component needs to be updated to handle LXC containers with terminal access instead of VNC.
