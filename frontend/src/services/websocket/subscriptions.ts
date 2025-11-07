import { wsManager } from './WebSocketManager';
import { WSMessage } from '@/types/api';
import { VM } from '@/types/vm';

export type VMStatusHandler = (vmId: string, status: VM['status']) => void;
export type VMStatsHandler = (vmId: string, stats: Partial<VM>) => void;
export type NotificationHandler = (notification: any) => void;

class WebSocketSubscriptions {
  private vmStatusHandlers: Map<string, Set<VMStatusHandler>> = new Map();
  private vmStatsHandlers: Map<string, Set<VMStatsHandler>> = new Map();
  private notificationHandlers: Set<NotificationHandler> = new Set();
  private unsubscribe: (() => void) | null = null;

  constructor() {
    this.unsubscribe = wsManager.onMessage(this.handleMessage.bind(this));
  }

  private handleMessage(message: WSMessage): void {
    switch (message.type) {
      case 'vm_status':
        this.handleVMStatus(message.data);
        break;
      case 'vm_stats':
        this.handleVMStats(message.data);
        break;
      case 'notification':
        this.handleNotification(message.data);
        break;
    }
  }

  private handleVMStatus(data: { vm_id: string; status: VM['status'] }): void {
    const handlers = this.vmStatusHandlers.get(data.vm_id) || new Set();
    handlers.forEach(handler => handler(data.vm_id, data.status));
    
    // Also notify global handlers (with '*' key)
    const globalHandlers = this.vmStatusHandlers.get('*') || new Set();
    globalHandlers.forEach(handler => handler(data.vm_id, data.status));
  }

  private handleVMStats(data: { vm_id: string; stats: Partial<VM> }): void {
    const handlers = this.vmStatsHandlers.get(data.vm_id) || new Set();
    handlers.forEach(handler => handler(data.vm_id, data.stats));
    
    // Also notify global handlers
    const globalHandlers = this.vmStatsHandlers.get('*') || new Set();
    globalHandlers.forEach(handler => handler(data.vm_id, data.stats));
  }

  private handleNotification(data: any): void {
    this.notificationHandlers.forEach(handler => handler(data));
  }

  public subscribeToVMStatus(vmId: string, handler: VMStatusHandler): () => void {
    if (!this.vmStatusHandlers.has(vmId)) {
      this.vmStatusHandlers.set(vmId, new Set());
    }
    
    this.vmStatusHandlers.get(vmId)!.add(handler);
    
    // Send subscription message to backend
    wsManager.send({
      type: 'vm_status',
      data: { action: 'subscribe', vm_id: vmId },
      timestamp: new Date().toISOString(),
    });
    
    return () => {
      this.vmStatusHandlers.get(vmId)?.delete(handler);
      
      // Unsubscribe if no more handlers
      if (this.vmStatusHandlers.get(vmId)?.size === 0) {
        wsManager.send({
          type: 'vm_status',
          data: { action: 'unsubscribe', vm_id: vmId },
          timestamp: new Date().toISOString(),
        });
      }
    };
  }

  public subscribeToAllVMStatus(handler: VMStatusHandler): () => void {
    return this.subscribeToVMStatus('*', handler);
  }

  public subscribeToVMStats(vmId: string, handler: VMStatsHandler): () => void {
    if (!this.vmStatsHandlers.has(vmId)) {
      this.vmStatsHandlers.set(vmId, new Set());
    }
    
    this.vmStatsHandlers.get(vmId)!.add(handler);
    
    wsManager.send({
      type: 'vm_stats',
      data: { action: 'subscribe', vm_id: vmId },
      timestamp: new Date().toISOString(),
    });
    
    return () => {
      this.vmStatsHandlers.get(vmId)?.delete(handler);
      
      if (this.vmStatsHandlers.get(vmId)?.size === 0) {
        wsManager.send({
          type: 'vm_stats',
          data: { action: 'unsubscribe', vm_id: vmId },
          timestamp: new Date().toISOString(),
        });
      }
    };
  }

  public subscribeToNotifications(handler: NotificationHandler): () => void {
    this.notificationHandlers.add(handler);
    
    return () => {
      this.notificationHandlers.delete(handler);
    };
  }

  public cleanup(): void {
    if (this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = null;
    }
    
    this.vmStatusHandlers.clear();
    this.vmStatsHandlers.clear();
    this.notificationHandlers.clear();
  }
}

export const wsSubscriptions = new WebSocketSubscriptions();