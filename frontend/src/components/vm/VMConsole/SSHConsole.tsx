import React, { useEffect, useRef, useState } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { ConsoleConfig } from '@/types/vm';
import '@xterm/xterm/css/xterm.css';

interface SSHConsoleProps {
  config: ConsoleConfig;
  onError: (error: string) => void;
  onConnected: () => void;
  onDisconnected: () => void;
}

export const SSHConsole: React.FC<SSHConsoleProps> = ({
  config,
  onError,
  onConnected,
  onDisconnected,
}) => {
  const terminalRef = useRef<HTMLDivElement>(null);
  const terminalInstanceRef = useRef<Terminal | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);

  useEffect(() => {
    if (!terminalRef.current || !config.wsUrl) {
      return;
    }

    // Create terminal instance
    const terminal = new Terminal({
      cursorBlink: true,
      fontSize: 14,
      fontFamily: 'Menlo, Monaco, "Courier New", monospace',
      theme: {
        background: '#000000',
        foreground: '#ffffff',
      },
      rows: 24,
      cols: 80,
    });

    // Create fit addon
    const fitAddon = new FitAddon();
    terminal.loadAddon(fitAddon);

    // Open terminal in DOM
    terminal.open(terminalRef.current);
    fitAddon.fit();

    terminalInstanceRef.current = terminal;
    fitAddonRef.current = fitAddon;

    // Connect to WebSocket
    try {
      const ws = new WebSocket(config.wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        console.log('SSH WebSocket connected');
        terminal.writeln('Connecting to SSH...');
        onConnected();
      };

      ws.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);

          if (message.type === 'data') {
            // Write SSH output to terminal
            terminal.write(message.data);
          } else if (message.type === 'connected') {
            terminal.writeln(`\r\n${message.message}\r\n`);
          } else if (message.type === 'error') {
            terminal.writeln(`\r\n\x1b[31mError: ${message.message}\x1b[0m\r\n`);
            onError(message.message);
          }
        } catch (err) {
          console.error('Error parsing WebSocket message:', err);
        }
      };

      ws.onerror = (error) => {
        console.error('WebSocket error:', error);
        terminal.writeln('\r\n\x1b[31mConnection error\x1b[0m\r\n');
        onError('Connection error');
      };

      ws.onclose = (event) => {
        console.log('SSH WebSocket closed:', event.code, event.reason);
        terminal.writeln('\r\n\x1b[33mConnection closed\x1b[0m\r\n');
        onDisconnected();
      };

      // Handle terminal input
      terminal.onData((data) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({
            type: 'data',
            data: data,
          }));
        }
      });

      // Handle terminal resize
      terminal.onResize(({ cols, rows }) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({
            type: 'resize',
            cols: cols,
            rows: rows,
          }));
        }
      });

      // Handle window resize
      const handleResize = () => {
        fitAddon.fit();
      };

      window.addEventListener('resize', handleResize);

      return () => {
        window.removeEventListener('resize', handleResize);
      };
    } catch (err: any) {
      console.error('Error creating WebSocket:', err);
      onError(err.message || 'Failed to connect');
      terminal.writeln('\r\n\x1b[31mFailed to connect to SSH\x1b[0m\r\n');
    }

    // Cleanup
    return () => {
      if (wsRef.current) {
        wsRef.current.close();
      }
      if (terminalInstanceRef.current) {
        terminalInstanceRef.current.dispose();
      }
    };
  }, [config.wsUrl, onError, onConnected, onDisconnected]);

  return (
    <div
      ref={terminalRef}
      className="w-full h-full bg-black"
      style={{ padding: '10px' }}
    />
  );
};
