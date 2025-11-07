import { useState, useEffect, useCallback } from 'react';
import { VM, VMEnvironment, VMStatus } from '@/types/vm';
import { vmService } from '@/services/api/vm';
import { wsSubscriptions } from '@/services/websocket';
import { useNotification } from '@/context/NotificationContext';

export const useVM = (vmId?: string) => {
  const [vm, setVM] = useState<VM | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { addNotification } = useNotification();

  const fetchVM = useCallback(async () => {
    if (!vmId) return;
    
    try {
      setIsLoading(true);
      setError(null);
      const vmData = await vmService.getVMStats(vmId);
      setVM(vmData);
    } catch (err: any) {
      setError(err.message);
      addNotification({
        type: 'error',
        title: 'Failed to fetch VM',
        message: err.message,
      });
    } finally {
      setIsLoading(false);
    }
  }, [vmId, addNotification]);

  const startVM = useCallback(async () => {
    if (!vmId) return;
    
    try {
      setIsLoading(true);
      await vmService.startVM(vmId);
      addNotification({
        type: 'success',
        title: 'VM Starting',
        message: 'Virtual machine is starting up...',
      });
    } catch (err: any) {
      addNotification({
        type: 'error',
        title: 'Failed to start VM',
        message: err.message,
      });
    } finally {
      setIsLoading(false);
    }
  }, [vmId, addNotification]);

  const stopVM = useCallback(async () => {
    if (!vmId) return;
    
    try {
      setIsLoading(true);
      await vmService.stopVM(vmId);
      addNotification({
        type: 'success',
        title: 'VM Stopping',
        message: 'Virtual machine is shutting down...',
      });
    } catch (err: any) {
      addNotification({
        type: 'error',
        title: 'Failed to stop VM',
        message: err.message,
      });
    } finally {
      setIsLoading(false);
    }
  }, [vmId, addNotification]);

  const restartVM = useCallback(async () => {
    if (!vmId) return;
    
    try {
      setIsLoading(true);
      await vmService.restartVM(vmId);
      addNotification({
        type: 'info',
        title: 'VM Restarting',
        message: 'Virtual machine is restarting...',
      });
    } catch (err: any) {
      addNotification({
        type: 'error',
        title: 'Failed to restart VM',
        message: err.message,
      });
    } finally {
      setIsLoading(false);
    }
  }, [vmId, addNotification]);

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