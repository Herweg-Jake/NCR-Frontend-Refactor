import React, { useEffect, useRef, useState, useCallback } from 'react';
import { VM, ConsoleConfig } from '@/types/vm';
import { vmService } from '@/services/api/vm';
import { LoadingSpinner } from '@/components/common/LoadingSpinner/LoadingSpinner';
import { Button } from '@/components/common/Button/Button';
import {
  X,
  Maximize2,
  Minimize2,
  RotateCw,
  Copy,
  Clipboard,
  Monitor,
  Keyboard,
  Settings
} from 'lucide-react';
import { useNotification } from '@/hooks/useNotification';
import { SSHConsole } from './SSHConsole';

interface VMConsoleProps {
  vm: VM;
  onClose: () => void;
  className?: string;
}

export const VMConsole: React.FC<VMConsoleProps> = ({ vm, onClose, className = '' }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [clipboardText, setClipboardText] = useState('');
  const [consoleConfig, setConsoleConfig] = useState<ConsoleConfig | null>(null);
  const rfbRef = useRef<any>(null);
  const { showNotification } = useNotification();

  // Console settings
  const [settings, setSettings] = useState({
    scaleViewport: true,
    resizeSession: true,
    showDotCursor: true,
    clipboardEnabled: true,
    sharedMode: false,
    viewOnly: false,
  });

  const connectConsole = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      setIsConnected(false);

      // Get console configuration from backend using environment ID
      // Use env_id if available, otherwise fall back to vm.id
      const envId = vm.env_id ? vm.env_id.toString() : vm.id;
      const config = await vmService.getConsoleConfig(envId);

      // Store config in state
      setConsoleConfig(config);

      // Check connection type - if SSH, let SSHConsole component handle it
      if (config.connection_type === 'ssh') {
        setIsLoading(false);
        return;
      }

      // VNC connection logic (existing code)
      if (!canvasRef.current) {
        throw new Error('Canvas container not ready');
      }

      // Dynamically import noVNC to handle top-level await
      const { default: RFB } = await import('@novnc/novnc/lib/rfb.js');

      if (!RFB) {
        throw new Error('Failed to load noVNC library');
      }

      // Build WebSocket URL for noVNC connection
      let wsUrl: string;

      if (config.wsUrl) {
        // Use provided WebSocket URL from backend
        wsUrl = config.wsUrl;
      } else {
        // Construct WebSocket URL using environment ID
        const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
        const host = window.location.host;
        wsUrl = `${protocol}://${host}/api/v1/vm/vnc/${envId}`;

        if (config.ticket) {
          wsUrl += `?ticket=${encodeURIComponent(config.ticket)}`;
        }
      }

      console.log('Connecting to console:', wsUrl);

      // Create RFB connection
      const rfb = new RFB(canvasRef.current, wsUrl, {
        credentials: config.password ? { password: config.password } : undefined,
      });
      
      // Apply settings
      rfb.scaleViewport = settings.scaleViewport;
      rfb.resizeSession = settings.resizeSession;
      rfb.showDotCursor = settings.showDotCursor;
      rfb.clipboardPasteFrom = settings.clipboardEnabled;
      rfb.viewOnly = settings.viewOnly;
      
      rfbRef.current = rfb;

      // Set up event handlers
      rfb.addEventListener('connect', () => {
        console.log('Console connected successfully');
        setIsLoading(false);
        setIsConnected(true);
        showNotification({
          type: 'success',
          message: 'Console connected',
        });
      });

      rfb.addEventListener('disconnect', (event: any) => {
        console.log('Console disconnected:', event.detail);
        setIsConnected(false);
        
        if (event.detail?.clean) {
          setError('Console session ended');
        } else {
          setError('Console connection lost unexpectedly');
          showNotification({
            type: 'error',
            message: 'Console connection lost',
          });
        }
      });

      rfb.addEventListener('credentialsrequired', () => {
        console.log('Credentials required for console');
        setError('Authentication required');
      });

      rfb.addEventListener('securityfailure', (event: any) => {
        console.error('Security failure:', event.detail);
        setError(`Security error: ${event.detail?.status || 'Unknown'}`);
      });

      rfb.addEventListener('clipboard', (event: any) => {
        if (settings.clipboardEnabled) {
          setClipboardText(event.detail.text);
        }
      });

    } catch (err: any) {
      console.error('Failed to connect console:', err);
      setError(err.message || 'Failed to connect to console');
      setIsLoading(false);
      showNotification({
        type: 'error',
        message: 'Failed to connect to console',
      });
    }
  }, [vm.id, settings, showNotification]);

  useEffect(() => {
    connectConsole();

    return () => {
      if (rfbRef.current) {
        try {
          rfbRef.current.disconnect();
        } catch (e) {
          console.error('Error disconnecting RFB:', e);
        }
      }
    };
  }, [connectConsole]);

  const handleReconnect = () => {
    if (rfbRef.current) {
      try {
        rfbRef.current.disconnect();
      } catch (e) {
        console.error('Error disconnecting:', e);
      }
    }
    connectConsole();
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen();
      setIsFullscreen(true);
    } else {
      document.exitFullscreen();
      setIsFullscreen(false);
    }
  };

  const handleSendCtrlAltDel = () => {
    if (rfbRef.current && isConnected) {
      rfbRef.current.sendCtrlAltDel();
      showNotification({
        type: 'info',
        message: 'Sent Ctrl+Alt+Del',
      });
    }
  };

  const handleCopyFromRemote = async () => {
    if (clipboardText) {
      try {
        await navigator.clipboard.writeText(clipboardText);
        showNotification({
          type: 'success',
          message: 'Copied to clipboard',
        });
      } catch (err) {
        showNotification({
          type: 'error',
          message: 'Failed to copy to clipboard',
        });
      }
    }
  };

  const handlePasteToRemote = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (rfbRef.current && isConnected && text) {
        rfbRef.current.clipboardPasteFrom(text);
        showNotification({
          type: 'success',
          message: 'Pasted to remote',
        });
      }
    } catch (err) {
      showNotification({
        type: 'error',
        message: 'Failed to read clipboard',
      });
    }
  };

  const updateSetting = (key: keyof typeof settings, value: boolean) => {
    setSettings(prev => ({ ...prev, [key]: value }));
    
    if (rfbRef.current) {
      switch(key) {
        case 'scaleViewport':
          rfbRef.current.scaleViewport = value;
          break;
        case 'resizeSession':
          rfbRef.current.resizeSession = value;
          break;
        case 'showDotCursor':
          rfbRef.current.showDotCursor = value;
          break;
        case 'clipboardEnabled':
          rfbRef.current.clipboardPasteFrom = value;
          break;
        case 'viewOnly':
          rfbRef.current.viewOnly = value;
          break;
      }
    }
  };

  return (
    <div 
      ref={containerRef}
      className={`fixed inset-0 z-50 bg-black flex flex-col ${className}`}
    >
      {/* Header Toolbar */}
      <div className="bg-gray-900 text-white px-4 py-2 flex justify-between items-center shadow-lg">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <Monitor className="h-5 w-5" />
            <span className="font-semibold">{vm.name}</span>
          </div>
          
          <div className="flex items-center gap-2">
            {isConnected ? (
              <span className="flex items-center gap-1 text-green-400 text-sm">
                <span className="w-2 h-2 bg-green-400 rounded-full animate-pulse" />
                Connected
              </span>
            ) : (
              <span className="flex items-center gap-1 text-yellow-400 text-sm">
                <span className="w-2 h-2 bg-yellow-400 rounded-full" />
                Disconnected
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Action Buttons */}
          {isConnected && (
            <>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleSendCtrlAltDel}
                title="Send Ctrl+Alt+Del"
                className="text-white hover:bg-gray-800"
              >
                <Keyboard className="h-4 w-4" />
                <span className="ml-1 hidden md:inline">Ctrl+Alt+Del</span>
              </Button>

              <Button
                variant="ghost"
                size="sm"
                onClick={handleCopyFromRemote}
                title="Copy from remote"
                disabled={!clipboardText}
                className="text-white hover:bg-gray-800"
              >
                <Copy className="h-4 w-4" />
              </Button>

              <Button
                variant="ghost"
                size="sm"
                onClick={handlePasteToRemote}
                title="Paste to remote"
                className="text-white hover:bg-gray-800"
              >
                <Clipboard className="h-4 w-4" />
              </Button>
            </>
          )}

          <Button
            variant="ghost"
            size="sm"
            onClick={handleReconnect}
            title="Reconnect"
            className="text-white hover:bg-gray-800"
          >
            <RotateCw className="h-4 w-4" />
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowSettings(!showSettings)}
            title="Settings"
            className="text-white hover:bg-gray-800"
          >
            <Settings className="h-4 w-4" />
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={toggleFullscreen}
            title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
            className="text-white hover:bg-gray-800"
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={onClose}
            title="Close"
            className="text-white hover:bg-red-800"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Settings Panel */}
      {showSettings && (
        <div className="bg-gray-800 text-white px-4 py-3 border-b border-gray-700">
          <div className="flex flex-wrap gap-4">
            {Object.entries(settings).map(([key, value]) => (
              <label key={key} className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={value}
                  onChange={(e) => updateSetting(key as keyof typeof settings, e.target.checked)}
                  className="rounded border-gray-600"
                />
                <span className="text-sm capitalize">
                  {key.replace(/([A-Z])/g, ' $1').trim()}
                </span>
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Console Display */}
      <div className="flex-1 relative overflow-hidden bg-black">
        {isLoading && (
          <div className="absolute inset-0 flex items-center justify-center bg-black bg-opacity-75 z-10">
            <div className="text-center">
              <LoadingSpinner className="mb-4" />
              <p className="text-white">Connecting to console...</p>
            </div>
          </div>
        )}

        {error && !isLoading && (
          <div className="absolute inset-0 flex items-center justify-center bg-black bg-opacity-75 z-10">
            <div className="text-center">
              <div className="text-red-500 mb-4">
                <X className="h-12 w-12 mx-auto mb-2" />
                <p className="text-lg font-semibold">Connection Error</p>
              </div>
              <p className="text-white mb-4">{error}</p>
              <Button onClick={handleReconnect} variant="primary">
                Retry Connection
              </Button>
            </div>
          </div>
        )}

        {/* SSH Console */}
        {consoleConfig?.connection_type === 'ssh' && !isLoading && !error && (
          <SSHConsole
            config={consoleConfig}
            onError={(err) => setError(err)}
            onConnected={() => {
              setIsConnected(true);
              showNotification({
                type: 'success',
                message: 'SSH console connected',
              });
            }}
            onDisconnected={() => {
              setIsConnected(false);
            }}
          />
        )}

        {/* NoVNC Canvas Container */}
        {(!consoleConfig || consoleConfig.connection_type !== 'ssh') && (
          <div
            ref={canvasRef}
            id="novnc-container"
            className="w-full h-full"
          />
        )}
      </div>

      {/* Status Bar */}
      <div className="bg-gray-900 text-white px-4 py-1 text-xs flex justify-between border-t border-gray-800">
        <div>VM: {vm.id}</div>
        <div>Type: {vm.vm_type || 'Unknown'}</div>
        {isConnected && clipboardText && (
          <div className="truncate max-w-xs">
            Clipboard: {clipboardText}
          </div>
        )}
      </div>
    </div>
  );
};