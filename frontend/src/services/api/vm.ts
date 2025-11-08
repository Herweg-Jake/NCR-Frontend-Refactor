import { apiClient } from './client';
import { VM, VMEnvironment, VMOperation, ConsoleConfig } from '@/types/vm';

interface VMListResponse {
  vms: VM[];
  total: number;
}

interface EnvironmentsResponse {
  environments: VMEnvironment[];
  total: number;
}

class VMService {
  async getEnvironments(): Promise<VMEnvironment[]> {
    const response = await apiClient.get<EnvironmentsResponse>('/vm/environments');
    return response.environments || [];
  }

  async getVMs(environmentId?: number): Promise<VM[]> {
    const params = environmentId ? { environment_id: environmentId } : {};
    const response = await apiClient.get<VMListResponse>('/vm/list', params);
    return response.vms || [];
  }

  async startVM(vmId: string): Promise<void> {
    return apiClient.post(`/vm/${vmId}/start`);
  }

  async stopVM(vmId: string): Promise<void> {
    return apiClient.post(`/vm/${vmId}/stop`);
  }

  async restartVM(vmId: string): Promise<void> {
    return apiClient.post(`/vm/${vmId}/restart`);
  }

  async resetVM(vmId: string): Promise<void> {
    return apiClient.post(`/vm/${vmId}/reset`);
  }

  async getConsoleConfig(vmId: string): Promise<ConsoleConfig> {
    return apiClient.get<ConsoleConfig>(`/vm/${vmId}/console`);
  }

  async getVMStats(vmId: string): Promise<VM> {
    return apiClient.get<VM>(`/vm/${vmId}/stats`);
  }

  // Instructor specific endpoints
  async getStudentVMs(courseId: number): Promise<VM[]> {
    return apiClient.get<VM[]>(`/instructor/courses/${courseId}/vms`);
  }

  async controlStudentVM(vmId: string, action: VMOperation['action']): Promise<void> {
    return apiClient.post(`/instructor/vm/${vmId}/${action}`);
  }
}

export const vmService = new VMService();