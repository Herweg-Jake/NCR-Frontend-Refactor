import { apiClient } from './client';
import { VM, VMEnvironment, VMOperation, ConsoleConfig } from '@/types/vm';

interface UserEnvironmentsResponse {
  courses: Array<{
    id: number;
    name: string;
    semester: string;
    year: number;
    environments: Array<{
      id: number;
      name: string;
      status: string;
      vm_type: string;
      ip_address: string;
      vmid: number;
      console_url: string;
      node?: string;
      last_accessed?: string;
    }>;
  }>;
}

class VMService {
  async getEnvironments(): Promise<VMEnvironment[]> {
    // Call the real production API endpoint
    const response = await apiClient.get<UserEnvironmentsResponse>('/vm/user-environments');

    // Transform the response to match the expected format
    const environments: VMEnvironment[] = [];

    response.courses.forEach(course => {
      course.environments.forEach(env => {
        environments.push({
          id: env.id,
          name: env.name,
          vms: [],  // VMs are not separated in this endpoint
          courseId: course.id,
          courseName: course.name,
        });
      });
    });

    return environments;
  }

  async getVMs(environmentId?: number): Promise<VM[]> {
    // In production, VMs come from user-environments endpoint
    // We'll fetch and transform the data
    const response = await apiClient.get<UserEnvironmentsResponse>('/vm/user-environments');

    const vms: VM[] = [];

    response.courses.forEach(course => {
      course.environments.forEach(env => {
        // Only include if environmentId matches or no filter
        if (!environmentId || env.id === environmentId) {
          vms.push({
            id: env.id.toString(),
            vmid: env.vmid,
            name: env.name,
            status: env.status as any,
            type: env.vm_type as any,
            node: env.node || '',
            env_id: env.id,
            console_url: env.console_url,
            ip_address: env.ip_address,
            vm_type: env.vm_type as any,
          });
        }
      });
    });

    return vms;
  }

  async startVM(vmId: string): Promise<void> {
    // Production API uses environment ID not VM ID
    return apiClient.post(`/vm/start/${vmId}`);
  }

  async stopVM(vmId: string): Promise<void> {
    return apiClient.post(`/vm/stop/${vmId}`);
  }

  async restartVM(vmId: string): Promise<void> {
    return apiClient.post(`/vm/restart/${vmId}`);
  }

  async resetVM(vmId: string): Promise<void> {
    // Reset is same as restart in production
    return apiClient.post(`/vm/restart/${vmId}`);
  }

  async getConsoleConfig(envId: string): Promise<ConsoleConfig> {
    // Production API uses environment ID
    return apiClient.get<ConsoleConfig>(`/vm/console/${envId}`);
  }

  async getVMStats(vmId: string): Promise<VM> {
    // Stats endpoint doesn't exist in production yet
    // Return a placeholder or fetch from status endpoint
    const status = await apiClient.get<any>(`/vm/status/${vmId}`);

    return {
      id: vmId,
      vmid: 0,
      name: '',
      status: status.status,
      type: 'qemu',
      node: '',
    } as VM;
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