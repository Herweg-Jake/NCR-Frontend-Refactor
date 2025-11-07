import { useState, useEffect, useCallback } from 'react';
import { VM, VMEnvironment } from '@/types/vm';
import { vmService } from '@/services/api/vm';
import { wsSubscriptions } from '@/services/websocket';
import { useNotification } from '@/context/NotificationContext';

export const useVMList = (environmentId?: number) => {
  const [vms, setVMs] = useState<VM[]>([]);
  const [environments, setEnvironments] = useState<VMEnvironment[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { showNotification } = useNotification();

  const fetchVMs = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      const vmList = await vmService.getVMs(environmentId);
      setVMs(vmList);
    } catch (err: any) {
      setError(err.message);
      showNotification({
        type: 'error',
        message: 'Failed to fetch VMs',
        description: err.message,
      });
    } finally {
      setIsLoading(false);
    }
  }, [environmentId, showNotification]);

  const fetchEnvironments = useCallback(async () => {
    try {
      setIsLoading(true);
      const envList = await vmService.getEnvironments();
      setEnvironments(envList);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Subscribe to all VM status updates
  useEffect(() => {
    const unsubscribe = wsSubscriptions.subscribeToAllVMStatus((vmId, status) => {
      setVMs((prev) => 
        prev.map((vm) => 
          vm.id === vmId ? { ...vm, status } : vm
        )
      );
    });

    return unsubscribe;
  }, []);

  useEffect(() => {
    fetchVMs();
    fetchEnvironments();
  }, [fetchVMs, fetchEnvironments]);

  return {
    vms,
    environments,
    isLoading,
    error,
    refetch: fetchVMs,
  };
};