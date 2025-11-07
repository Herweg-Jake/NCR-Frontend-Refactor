import { WSMessage } from '@/types/api';

type MessageHandler = (message: WSMessage) => void;
type ConnectionHandler = (connected: boolean) => void;
type ErrorHandler = (error: Error) => void;

interface WebSocketConfig {
  url?: string;
  reconnectInterval?: number;
  maxReconnectAttempts?: number;
  heartbeatInterval?: number;
  enableDebugLogs?: boolean;
}

interface QueuedMessage {
  message: WSMessage;
  timestamp: number;
  retries: number;
}

class WebSocketManager {
  private ws: WebSocket | null = null;
  private config: Required<WebSocketConfig>;
  private messageHandlers: Map<string, Set<MessageHandler>> = new Map();
  private globalHandlers: Set<MessageHandler> = new Set();
  private connectionHandlers: Set<ConnectionHandler> = new Set();
  private errorHandlers: Set<ErrorHandler> = new Set();
  private reconnectAttempts = 0;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private isIntentionallyClosed = false;
  private messageQueue: QueuedMessage[] = [];
  private connectionPromise: Promise<void> | null = null;
  private isAuthenticated = false;

  constructor(config: WebSocketConfig = {}) {
    this.config = {
      url: config.url || this.getWebSocketUrl(),
      reconnectInterval: config.reconnectInterval || 
        parseInt(import.meta.env.VITE_WS_RECONNECT_INTERVAL || '5000'),
      maxReconnectAttempts: config.maxReconnectAttempts || 
        parseInt(import.meta.env.VITE_WS_MAX_RECONNECT_ATTEMPTS || '10'),
      heartbeatInterval: config.heartbeatInterval || 30000,
      enableDebugLogs: config.enableDebugLogs || 
        import.meta.env.VITE_ENABLE_DEBUG_LOGS === 'true',
    };
  }

  private getWebSocketUrl(): string {
    // In production, use relative WebSocket URL
    if (import.meta.env.PROD) {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${protocol}//${window.location.host}/api/v1/ws`;
    }
    
    // In development, use configured WS URL or construct from API URL
    if (import.meta.env.VITE_WS_URL) {
      const wsUrl = import.meta.env.VITE_WS_URL;
      // Ensure it ends with /api/v1/ws
      return wsUrl.includes('/api/v1/ws') 
        ? wsUrl 
        : `${wsUrl}/api/v1/ws`;
    }
    
    // Fallback to localhost
    return 'ws://localhost:8000/api/v1/ws';
  }

  public async connect(): Promise<void> {
    if (this.connectionPromise) {
      return this.connectionPromise;
    }

    if (this.ws?.readyState === WebSocket.OPEN) {
      this.log('WebSocket already connected');
      return Promise.resolve();
    }

    this.isIntentionallyClosed = false;
    this.connectionPromise = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('WebSocket connection timeout'));
      }, 10000);

      const cleanup = () => {
        clearTimeout(timeout);
        this.connectionPromise = null;
      };

      this.once('connection', (connected) => {
        cleanup();
        if (connected) {
          resolve();
        } else {
          reject(new Error('WebSocket connection failed'));
        }
      });

      this.createWebSocket();
    });

    return this.connectionPromise;
  }

  private createWebSocket(): void {
    try {
      // Get authentication token
      const token = localStorage.getItem('access_token');
      
      // Build URL with auth token as query parameter
      let wsUrl = this.config.url;
      if (token) {
        wsUrl += `?token=${encodeURIComponent(token)}`;
      }

      this.log(`Connecting to WebSocket: ${this.config.url}`);
      this.ws = new WebSocket(wsUrl);
      
      this.ws.onopen = this.handleOpen.bind(this);
      this.ws.onmessage = this.handleMessage.bind(this);
      this.ws.onerror = this.handleError.bind(this);
      this.ws.onclose = this.handleClose.bind(this);
    } catch (error) {
      this.logError('Failed to create WebSocket:', error);
      this.notifyErrorHandlers(error as Error);
      this.scheduleReconnect();
    }
  }

  private handleOpen(): void {
    this.log('WebSocket connected');
    this.reconnectAttempts = 0;
    
    // Send authentication message if token exists
    const token = localStorage.getItem('access_token');
    if (token) {
      this.send({
        type: 'auth',
        data: { token },
      });
    } else {
      this.isAuthenticated = true;
      this.notifyConnectionHandlers(true);
      this.startHeartbeat();
      this.flushMessageQueue();
    }
  }

  private handleMessage(event: MessageEvent): void {
    try {
      const message: WSMessage = JSON.parse(event.data);
      
      this.log('Received message:', message);
      
      // Handle authentication response
      if (message.type === 'auth_success') {
        this.isAuthenticated = true;
        this.notifyConnectionHandlers(true);
        this.startHeartbeat();
        this.flushMessageQueue();
        return;
      }
      
      if (message.type === 'auth_error') {
        this.logError('Authentication failed:', message.data);
        this.isAuthenticated = false;
        this.disconnect();
        return;
      }
      
      // Handle ping/pong for heartbeat
      if (message.type === 'ping') {
        this.send({ type: 'pong' });
        return;
      }
      
      // Handle error messages
      if (message.type === 'error') {
        this.logError('WebSocket error message:', message.data);
        this.notifyErrorHandlers(new Error(message.data?.message || 'WebSocket error'));
      }
      
      // Notify topic-specific handlers
      if (this.messageHandlers.has(message.type)) {
        this.messageHandlers.get(message.type)?.forEach(handler => {
          try {
            handler(message);
          } catch (error) {
            this.logError(`Error in handler for ${message.type}:`, error);
          }
        });
      }
      
      // Notify global handlers
      this.globalHandlers.forEach(handler => {
        try {
          handler(message);
        } catch (error) {
          this.logError('Error in global message handler:', error);
        }
      });
    } catch (error) {
      this.logError('Failed to parse WebSocket message:', error, event.data);
    }
  }

  private handleError(event: Event): void {
    this.logError('WebSocket error:', event);
    this.notifyErrorHandlers(new Error('WebSocket connection error'));
  }

  private handleClose(event: CloseEvent): void {
    this.log(`WebSocket closed: ${event.code} - ${event.reason}`);
    this.stopHeartbeat();
    this.isAuthenticated = false;
    this.notifyConnectionHandlers(false);

    if (!this.isIntentionallyClosed && this.reconnectAttempts < this.config.maxReconnectAttempts) {
      this.scheduleReconnect();
    } else if (this.reconnectAttempts >= this.config.maxReconnectAttempts) {
      this.logError('Max reconnection attempts reached');
      this.notifyErrorHandlers(new Error('Failed to establish WebSocket connection'));
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer) {
      return;
    }

    this.reconnectAttempts++;
    const delay = Math.min(
      this.config.reconnectInterval * Math.pow(1.5, this.reconnectAttempts - 1),
      30000
    );

    this.log(`Scheduling reconnection attempt ${this.reconnectAttempts} in ${delay}ms`);

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.createWebSocket();
    }, delay);
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    
    this.heartbeatTimer = setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.send({ type: 'ping' });
      }
    }, this.config.heartbeatInterval);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private flushMessageQueue(): void {
    const now = Date.now();
    const maxAge = 60000; // 1 minute
    
    // Filter out old messages and retry remaining ones
    this.messageQueue = this.messageQueue.filter(item => {
      if (now - item.timestamp > maxAge) {
        return false;
      }
      
      if (item.retries < 3) {
        this.send(item.message);
        item.retries++;
        return true;
      }
      
      return false;
    });
  }

  public send(message: WSMessage | any): void {
    const wsMessage: WSMessage = typeof message === 'object' && 'type' in message
      ? message
      : { type: 'message', data: message };

    if (this.ws?.readyState === WebSocket.OPEN && this.isAuthenticated) {
      try {
        this.ws.send(JSON.stringify(wsMessage));
        this.log('Sent message:', wsMessage);
      } catch (error) {
        this.logError('Failed to send message:', error);
        this.queueMessage(wsMessage);
      }
    } else {
      this.queueMessage(wsMessage);
      
      // Try to reconnect if not connected
      if (this.ws?.readyState !== WebSocket.OPEN) {
        this.connect();
      }
    }
  }

  private queueMessage(message: WSMessage): void {
    this.messageQueue.push({
      message,
      timestamp: Date.now(),
      retries: 0,
    });
    
    // Limit queue size
    if (this.messageQueue.length > 100) {
      this.messageQueue.shift();
    }
  }

  public disconnect(): void {
    this.isIntentionallyClosed = true;
    this.stopHeartbeat();
    
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    
    if (this.ws) {
      this.ws.close(1000, 'Client disconnect');
      this.ws = null;
    }
    
    this.notifyConnectionHandlers(false);
  }

  // Subscription methods
  public subscribe(topic: string, handler: MessageHandler): () => void {
    if (!this.messageHandlers.has(topic)) {
      this.messageHandlers.set(topic, new Set());
    }
    
    this.messageHandlers.get(topic)!.add(handler);
    
    // Send subscription message
    this.send({
      type: 'subscribe',
      data: { topic },
    });
    
    // Return unsubscribe function
    return () => {
      this.unsubscribe(topic, handler);
    };
  }

  public unsubscribe(topic: string, handler: MessageHandler): void {
    this.messageHandlers.get(topic)?.delete(handler);
    
    // If no more handlers for this topic, send unsubscribe message
    if (this.messageHandlers.get(topic)?.size === 0) {
      this.messageHandlers.delete(topic);
      this.send({
        type: 'unsubscribe',
        data: { topic },
      });
    }
  }

  public onMessage(handler: MessageHandler): () => void {
    this.globalHandlers.add(handler);
    return () => this.globalHandlers.delete(handler);
  }

  public onConnection(handler: ConnectionHandler): () => void {
    this.connectionHandlers.add(handler);
    return () => this.connectionHandlers.delete(handler);
  }

  public onError(handler: ErrorHandler): () => void {
    this.errorHandlers.add(handler);
    return () => this.errorHandlers.delete(handler);
  }

  private once(event: 'connection', handler: ConnectionHandler): void {
    const wrapper: ConnectionHandler = (connected) => {
      handler(connected);
      this.connectionHandlers.delete(wrapper);
    };
    this.connectionHandlers.add(wrapper);
  }

  private notifyConnectionHandlers(connected: boolean): void {
    this.connectionHandlers.forEach(handler => {
      try {
        handler(connected);
      } catch (error) {
        this.logError('Error in connection handler:', error);
      }
    });
  }

  private notifyErrorHandlers(error: Error): void {
    if (this.errorHandlers.size === 0) {
      console.error('Unhandled WebSocket error:', error);
    }
    
    this.errorHandlers.forEach(handler => {
      try {
        handler(error);
      } catch (err) {
        console.error('Error in error handler:', err);
      }
    });
  }

  // Utility methods
  public get isConnected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN && this.isAuthenticated;
  }

  public get readyState(): number {
    return this.ws?.readyState ?? WebSocket.CLOSED;
  }

  private log(...args: any[]): void {
    if (this.config.enableDebugLogs) {
      console.log('[WebSocket]', ...args);
    }
  }

  private logError(...args: any[]): void {
    console.error('[WebSocket]', ...args);
  }

  // Cleanup method for unmounting
  public destroy(): void {
    this.disconnect();
    this.messageHandlers.clear();
    this.globalHandlers.clear();
    this.connectionHandlers.clear();
    this.errorHandlers.clear();
    this.messageQueue = [];
  }
}

// Export singleton instance
export const wsManager = new WebSocketManager();

// Export class for custom instances
export default WebSocketManager;