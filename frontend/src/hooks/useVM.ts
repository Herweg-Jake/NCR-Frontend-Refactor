import { useState, useEffect, useCallback } from 'react';
import { VM, VMEnvironment, VMStatus } from '@/types/vm';
import { vmService } from '@/services/api/vm';
import { wsSubscriptions } from '@/services/websocket';
import { useNotification } from '@/context/NotificationContext';

export const useVM = (vmId?: string) => {
  const [vm, setVM] = useState<VM | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { showNotification } = useNotification();

  const fetchVM = useCallback(async () => {
    if (!vmId) return;
    
    try {
      setIsLoading(true);
      setError(null);
      const vmData = await vmService.getVMStats(vmId);
      setVM(vmData);
    } catch (err: any) {
      setError(err.message);
      showNotification({
        type: 'error',
        message: 'Failed to fetch VM',
        description: err.message,
      });
    } finally {
      setIsLoading(false);
    }
  }, [vmId, showNotification]);

  const startVM = useCallback(async () => {
    if (!vmId) return;
    
    try {
      setIsLoading(true);
      await vmService.startVM(vmId);
      showNotification({
        type: 'success',
        message: 'VM Starting',
        description: 'Virtual machine is starting up...',
      });
    } catch (err: any) {
      showNotification({
        type: 'error',
        message: 'Failed to start VM',
        description: err.message,
      });
    } finally {
      setIsLoading(false);
    }
  }, [vmId, showNotification]);

  const stopVM = useCallback(async () => {
    if (!vmId) return;
    
    try {
      setIsLoading(true);
      await vmService.stopVM(vmId);
      showNotification({
        type: 'success',
        message: 'VM Stopping',
        description: 'Virtual machine is shutting down...',
      });
    } catch (err: any) {
      showNotification({
        type: 'error',
        message: 'Failed to stop VM',
        description: err.message,
      });
    } finally {
      setIsLoading(false);
    }
  }, [vmId, showNotification]);

  const restartVM = useCallback(async () => {
    if (!vmId) return;
    
    try {
      setIsLoading(true);
      await vmService.restartVM(vmId);
      showNotification({
        type: 'info',
        message: 'VM Restarting',
        description: 'Virtual machine is restarting...',
      });
    } catch (err: any) {
      showNotification({
        type: 'error',
        message: 'Failed to restart VM',
        description: err.message,
      });
    } finally {
      setIsLoading(false);
    }
  }, [vmId, showNotification]);

  // Subscribe to real-time VM status updates
  useEffect(() => {
    if (!vmId) return;

    const unsubscribeStatus = wsSubscriptions.subscribeToVMStatus(vmId, (id, status) => {
      setVM((prev) => prev ? { ...prev, status } : null);
    });

    const unsubscribeStats = wsSubscriptions.subscribeToVMStats(vmId, (id, stats) => {
      setVM((prev) => prev ? { ...prev, ...stats } : null);
    });

    return () => {
      unsubscribeStatus();
      unsubscribeStats();
    };
  }, [vmId]);

  useEffect(() => {
    fetchVM();
  }, [fetchVM]);

  return {
    vm,
    isLoading,
    error,
    startVM,
    stopVM,
    restartVM,
    refetch: fetchVM,
  };
};