# Multi-Protocol Console Implementation Guide

## Overview

Your NCR Frontend now supports multiple connection types like Guacamole:
- **SSH** - For LXC containers and Linux VMs
- **VNC** - For QEMU VMs with graphical interface
- **RDP** - For Windows VMs (backend ready, frontend pending)

## ✅ Backend Complete

The backend implementation is done and includes:
- ✅ Database fields for connection configuration
- ✅ SSH WebSocket proxy using paramiko
- ✅ Multi-protocol console endpoint
- ✅ Connection type detection and routing

## 🔧 Setup Steps

### 1. Run Database Migration

First, update your database schema:

```bash
cd backend

# Run the SQL migration
psql -U your_user -d your_database -f migrations/add_console_fields.sql

# OR if you prefer, run in Python:
python
>>> from app.database import SessionLocal
>>> db = SessionLocal()
>>> # Execute the SQL from add_console_fields.sql
>>> db.close()
```

### 2. Install Backend Dependencies

```bash
cd backend
pip install paramiko==3.4.0
```

### 3. Restart Backend

```bash
# Make sure the backend restarts to load new code
# If using uvicorn:
uvicorn app_main:app --reload --port 8000
```

## 📦 Frontend Implementation

### Step 1: Install Frontend Dependencies

```bash
cd frontend
npm install @xterm/xterm @xterm/addon-fit
```

### Step 2: Create SSHConsole Component

Create `frontend/src/components/vm/SSHConsole/SSHConsole.tsx`:

```tsx
import React, { useEffect, useRef, useState } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';

interface SSHConsoleProps {
  wsUrl: string;
  username?: string;
  onClose: () => void;
}

export const SSHConsole: React.FC<SSHConsoleProps> = ({
  wsUrl,
  username,
  onClose,
}) => {
  const terminalRef = useRef<HTMLDivElement>(null);
  const terminal = useRef<Terminal | null>(null);
  const fitAddon = useRef<FitAddon | null>(null);
  const ws = useRef<WebSocket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!terminalRef.current) return;

    // Create terminal
    terminal.current = new Terminal({
      cursorBlink: true,
      fontSize: 14,
      fontFamily: 'Menlo, Monaco, "Courier New", monospace',
      theme: {
        background: '#1e1e1e',
        foreground: '#d4d4d4',
      },
      rows: 24,
      cols: 80,
    });

    // Create fit addon
    fitAddon.current = new FitAddon();
    terminal.current.loadAddon(fitAddon.current);

    // Open terminal in DOM
    terminal.current.open(terminalRef.current);
    fitAddon.current.fit();

    // Connect WebSocket
    connectWebSocket();

    // Handle window resize
    const handleResize = () => {
      if (fitAddon.current && terminal.current) {
        fitAddon.current.fit();
        const { cols, rows } = terminal.current;
        if (ws.current?.readyState === WebSocket.OPEN) {
          ws.current.send(JSON.stringify({
            type: 'resize',
            cols,
            rows,
          }));
        }
      }
    };

    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      if (ws.current) {
        ws.current.close();
      }
      if (terminal.current) {
        terminal.current.dispose();
      }
    };
  }, []);

  const connectWebSocket = () => {
    try {
      ws.current = new WebSocket(wsUrl);

      ws.current.onopen = () => {
        console.log('SSH WebSocket connected');
        setIsConnected(true);
        setError(null);
      };

      ws.current.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);

          if (message.type === 'data') {
            terminal.current?.write(message.data);
          } else if (message.type === 'error') {
            setError(message.message);
            terminal.current?.writeln(`\r\n\x1b[31mError: ${message.message}\x1b[0m\r\n`);
          } else if (message.type === 'connected') {
            terminal.current?.writeln(`\x1b[32m${message.message}\x1b[0m\r\n`);
          }
        } catch (e) {
          console.error('Error parsing message:', e);
        }
      };

      ws.current.onerror = (error) => {
        console.error('WebSocket error:', error);
        setError('Connection error');
        setIsConnected(false);
      };

      ws.current.onclose = () => {
        console.log('SSH WebSocket disconnected');
        setIsConnected(false);
        terminal.current?.writeln('\r\n\x1b[33mConnection closed\x1b[0m\r\n');
      };

      // Handle terminal input
      terminal.current?.onData((data) => {
        if (ws.current?.readyState === WebSocket.OPEN) {
          ws.current.send(JSON.stringify({
            type: 'data',
            data,
          }));
        }
      });
    } catch (error) {
      console.error('Failed to connect:', error);
      setError('Failed to establish connection');
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-50">
      <div className="bg-gray-900 rounded-lg w-[90vw] h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex justify-between items-center p-4 border-b border-gray-700">
          <div className="flex items-center space-x-3">
            <h3 className="text-white font-semibold">SSH Console</h3>
            {username && <span className="text-gray-400 text-sm">({username})</span>}
            <span className={`px-2 py-1 rounded text-xs ${
              isConnected ? 'bg-green-600 text-white' : 'bg-red-600 text-white'
            }`}>
              {isConnected ? 'Connected' : 'Disconnected'}
            </span>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-white transition"
          >
            ✕
          </button>
        </div>

        {/* Terminal */}
        <div className="flex-1 p-4 overflow-hidden">
          {error && (
            <div className="bg-red-600 text-white px-4 py-2 rounded mb-2">
              {error}
            </div>
          )}
          <div
            ref={terminalRef}
            className="h-full"
            style={{ width: '100%', height: '100%' }}
          />
        </div>
      </div>
    </div>
  );
};
```

### Step 3: Update VMConsole Component

Modify `frontend/src/components/vm/VMConsole/VMConsole.tsx` to detect connection type:

```tsx
// Add at the top with other imports
import { SSHConsole } from '../SSHConsole/SSHConsole';

// Inside the VMConsole component, update the connectConsole function:
const connectConsole = useCallback(async () => {
  try {
    setIsLoading(true);
    setError(null);

    const envId = vm.env_id ? vm.env_id.toString() : vm.id;
    const config = await vmService.getConsoleConfig(envId);

    // Check connection type
    if (config.connection_type === 'ssh') {
      // Render SSH console instead of VNC
      setConsoleType('ssh');
      setSSHConfig(config);
      setIsLoading(false);
      return;
    }

    // Existing VNC code continues...
    // ... rest of VNC setup
  } catch (err: any) {
    setError(err.message);
    setIsLoading(false);
  }
}, [vm]);

// Add state for console type
const [consoleType, setConsoleType] = useState<'vnc' | 'ssh'>('vnc');
const [sshConfig, setSSHConfig] = useState<any>(null);

// In the return statement, conditionally render:
return (
  <div className="vm-console-container">
    {consoleType === 'ssh' && sshConfig ? (
      <SSHConsole
        wsUrl={sshConfig.wsUrl}
        username={sshConfig.ssh_username}
        onClose={onClose}
      />
    ) : (
      // Existing VNC console JSX
      <div>
        {/* VNC console code */}
      </div>
    )}
  </div>
);
```

### Step 4: Update Admin Dashboard

Add connection type selector when provisioning VMs:

```tsx
// In AdminDashboard.tsx, add to the VM provisioning form:

<div>
  <label className="block text-sm font-medium text-gray-700 mb-1">
    Connection Type
  </label>
  <select
    value={vmForm.connectionType || 'vnc'}
    onChange={(e) => setVMForm({ ...vmForm, connectionType: e.target.value })}
    className="w-full px-3 py-2 border border-gray-300 rounded-lg"
  >
    <option value="vnc">VNC (Graphical)</option>
    <option value="ssh">SSH (Terminal)</option>
    <option value="rdp">RDP (Windows - Coming Soon)</option>
  </select>
</div>

// For SSH connections, add credentials fields:
{vmForm.connectionType === 'ssh' && (
  <>
    <div>
      <label>SSH Username</label>
      <input
        type="text"
        value={vmForm.sshUsername || 'root'}
        onChange={(e) => setVMForm({ ...vmForm, sshUsername: e.target.value })}
        className="w-full px-3 py-2 border rounded-lg"
      />
    </div>
    <div>
      <label>SSH Password</label>
      <input
        type="password"
        value={vmForm.sshPassword || ''}
        onChange={(e) => setVMForm({ ...vmForm, sshPassword: e.target.value })}
        className="w-full px-3 py-2 border rounded-lg"
      />
    </div>
  </>
)}
```

## 🧪 Testing

### Test SSH Connection (LXC Container)

1. **Update your environment in database:**
```sql
UPDATE environments
SET
  connection_type = 'ssh',
  ssh_username = 'root',
  ssh_password = 'your-password',
  ssh_port = 22,
  ip_address = '192.168.102.90'  -- Your container IP
WHERE id = 1;
```

2. **Login as student and try console:**
- Go to Student Dashboard
- Click Console on your environment
- Should open SSH terminal
- Try typing commands!

### Test VNC Connection (QEMU VM)

1. **Ensure VM has VNC configured:**
```bash
qm set <vmid> --vga std
```

2. **Update environment:**
```sql
UPDATE environments
SET
  connection_type = 'vnc',
  vnc_port = 5900
WHERE id = 2;
```

3. **Test in dashboard:**
- Should show graphical console
- VNC should connect via noVNC

## 🎨 Styling xterm.js

Add to your global CSS or component CSS:

```css
.xterm {
  height: 100%;
  padding: 10px;
}

.xterm .xterm-viewport {
  background-color: #1e1e1e;
}

.xterm .xterm-screen {
  height: 100%;
}
```

## 🐛 Troubleshooting

### "Authentication failed" error

Check your SSH credentials in the database:
```sql
SELECT id, instance_name, connection_type, ssh_username, ip_address
FROM environments
WHERE id = YOUR_ENV_ID;
```

Make sure `ssh_password` is set correctly.

### "Connection refused" error

1. Check if container/VM is running
2. Verify IP address is correct
3. Test SSH manually: `ssh root@ip_address`
4. Check firewall rules

### Terminal not fitting properly

The FitAddon should handle this, but you can manually trigger:
```javascript
fitAddon.fit();
```

### WebSocket connection fails

1. Check backend is running
2. Verify WebSocket endpoint is accessible
3. Check browser console for errors
4. Ensure CORS is configured for WebSocket

## 📋 Configuration Checklist

- [ ] Database migration completed
- [ ] Backend restarted with new code
- [ ] paramiko installed
- [ ] xterm.js and fit addon installed
- [ ] SSHConsole component created
- [ ] VMConsole updated to handle multiple types
- [ ] Admin dashboard updated with connection type selector
- [ ] Test environment configured with SSH credentials
- [ ] SSH console tested and working
- [ ] VNC console still works for QEMU VMs

## 🎯 Next Steps

### Current Features
- ✅ SSH console with xterm.js
- ✅ VNC console with noVNC
- ✅ Auto-detection based on connection_type
- ✅ SSH authentication with username/password

### Future Enhancements
- [ ] RDP support using Apache Guacamole client
- [ ] SSH key-based authentication
- [ ] File transfer via SSH (SFTP)
- [ ] Session recording/playback
- [ ] Multi-tab console (multiple connections)
- [ ] Copy/paste enhancements for xterm
- [ ] Custom terminal themes
- [ ] Terminal history search

## 📚 Resources

- [xterm.js Documentation](https://xtermjs.org/)
- [Paramiko Documentation](https://www.paramiko.org/)
- [WebSocket API](https://developer.mozilla.org/en-US/docs/Web/API/WebSocket)
- [noVNC GitHub](https://github.com/novnc/noVNC)

## 💡 Tips

1. **SSH Password Security**: Consider using SSH keys instead of passwords in production
2. **Session Management**: Implement session timeout for inactive terminals
3. **Logging**: Add audit logging for console access
4. **Performance**: Use connection pooling for multiple concurrent sessions
5. **Testing**: Test with both LXC containers and QEMU VMs

---

**You now have a Guacamole-like multi-protocol console system!** 🚀

Students can access LXC containers via SSH terminal and QEMU VMs via graphical VNC console, all from the same dashboard interface.
