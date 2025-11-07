import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { WSMessage } from '@/types/api';
import { wsManager } from '@/services/websocket';

interface WebSocketContextType {
  isConnected: boolean;
  sendMessage: (message: WSMessage) => void;
  subscribe: (topic: string, handler: (message: WSMessage) => void) => () => void;
  unsubscribe: (topic: string) => void;
  connectionState: 'connecting' | 'connected' | 'disconnected' | 'error';
}

const WebSocketContext = createContext<WebSocketContextType | null>(null);

export const useWebSocket = () => {
  const context = useContext(WebSocketContext);
  if (!context) {
    throw new Error('useWebSocket must be used within WebSocketProvider');
  }
  return context;
};

interface WebSocketProviderProps {
  children: React.ReactNode;
}

export const WebSocketProvider: React.FC<WebSocketProviderProps> = ({ children }) => {
  const [isConnected, setIsConnected] = useState(false);
  const [connectionState, setConnectionState] = useState<'connecting' | 'connected' | 'disconnected' | 'error'>('disconnected');
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const isInitializedRef = useRef(false);

  useEffect(() => {
    // Skip WebSocket in mock mode or if already initialized
    if (import.meta.env.VITE_ENABLE_MOCK_DATA === 'true') {
      console.log('Mock mode enabled, skipping WebSocket connection');
      setConnectionState('disconnected');
      return;
    }

    if (isInitializedRef.current) {
      return;
    }
    isInitializedRef.current = true;

    const connectWebSocket = async () => {
      try {
        setConnectionState('connecting');
        await wsManager.connect();
      } catch (error) {
        console.error('WebSocket connection failed:', error);
        setConnectionState('error');
        
        // Schedule reconnect
        if (reconnectTimeoutRef.current) {
          clearTimeout(reconnectTimeoutRef.current);
        }
        
        reconnectTimeoutRef.current = setTimeout(() => {
          console.log('Attempting to reconnect WebSocket...');
          connectWebSocket();
        }, 5000);
      }
    };

    // Connect to WebSocket
    connectWebSocket();

    // Set up connection listener
    const unsubscribeConnection = wsManager.onConnection((connected) => {
      console.log('WebSocket connection status:', connected);
      setIsConnected(connected);
      setConnectionState(connected ? 'connected' : 'disconnected');
      
      if (connected && reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }
    });

    // Set up error listener
    const unsubscribeError = wsManager.onError((error) => {
      console.error('WebSocket error:', error);
      setConnectionState('error');
    });

    return () => {
      isInitializedRef.current = false;
      unsubscribeConnection();
      unsubscribeError();
      
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      
      wsManager.disconnect();
    };
  }, []);

  const sendMessage = useCallback((message: WSMessage) => {
    if (import.meta.env.VITE_ENABLE_MOCK_DATA === 'true') {
      console.log('[Mock] Would send message:', message);
      return;
    }
    
    wsManager.send(message);
  }, []);

  const subscribe = useCallback((topic: string, handler: (message: WSMessage) => void) => {
    if (import.meta.env.VITE_ENABLE_MOCK_DATA === 'true') {
      console.log(`[Mock] Would subscribe to topic: ${topic}`);
      return () => {};
    }
    
    return wsManager.subscribe(topic, handler);
  }, []);

  const unsubscribe = useCallback((topic: string) => {
    if (import.meta.env.VITE_ENABLE_MOCK_DATA === 'true') {
      console.log(`[Mock] Would unsubscribe from topic: ${topic}`);
      return;
    }
    
    // Find all handlers for this topic and unsubscribe them
    // This is a simplified version - you might need to track handlers
    console.log(`Unsubscribing from topic: ${topic}`);
  }, []);

  const value: WebSocketContextType = {
    isConnected,
    sendMessage,
    subscribe,
    unsubscribe,
    connectionState,
  };

  return (
    <WebSocketContext.Provider value={value}>
      {children}
    </WebSocketContext.Provider>
  );
};

export default WebSocketContext;