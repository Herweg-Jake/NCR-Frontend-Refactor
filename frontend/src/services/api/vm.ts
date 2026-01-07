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

// Mock data for development/testing
const mockUserEnvironmentsResponse: UserEnvironmentsResponse = {
  courses: [
    {
      id: 1,
      name: 'Introduction to Cybersecurity',
      semester: 'Spring',
      year: 2026,
      environments: [
        {
          id: 101,
          name: 'Kali Linux Lab',
          status: 'running',
          vm_type: 'qemu',
          ip_address: '192.168.1.101',
          vmid: 1001,
          console_url: '/vnc/101',
          node: 'node1',
          last_accessed: new Date().toISOString(),
        },
        {
          id: 102,
          name: 'Windows Server Lab',
          status: 'stopped',
          vm_type: 'qemu',
          ip_address: '192.168.1.102',
          vmid: 1002,
          console_url: '/vnc/102',
          node: 'node1',
        },
      ],
    },
    {
      id: 2,
      name: 'Network Security',
      semester: 'Spring',
      year: 2026,
      environments: [
        {
          id: 201,
          name: 'Firewall Lab',
          status: 'stopped',
          vm_type: 'qemu',
          ip_address: '192.168.2.101',
          vmid: 2001,
          console_url: '/vnc/201',
          node: 'node2',
        },
      ],
    },
  ],
};

class VMService {
  private async getUserEnvironmentsData(): Promise<UserEnvironmentsResponse> {
    // Return mock data in mock mode
    if (import.meta.env.VITE_ENABLE_MOCK_DATA === 'true') {
      console.log('Mock mode: Returning mock VM environments');
      // Simulate network delay
      await new Promise(resolve => setTimeout(resolve, 500));
      return mockUserEnvironmentsResponse;
    }

    // Call the real production API endpoint
    return apiClient.get<UserEnvironmentsResponse>('/vm/user-environments');
  }

  async getEnvironments(): Promise<VMEnvironment[]> {
    const response = await this.getUserEnvironmentsData();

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
    const response = await this.getUserEnvironmentsData();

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
    if (import.meta.env.VITE_ENABLE_MOCK_DATA === 'true') {
      console.log('Mock mode: Starting VM', vmId);
      await new Promise(resolve => setTimeout(resolve, 1000));
      return;
    }
    // Production API uses environment ID not VM ID
    return apiClient.post(`/vm/start/${vmId}`);
  }

  async stopVM(vmId: string): Promise<void> {
    if (import.meta.env.VITE_ENABLE_MOCK_DATA === 'true') {
      console.log('Mock mode: Stopping VM', vmId);
      await new Promise(resolve => setTimeout(resolve, 1000));
      return;
    }
    return apiClient.post(`/vm/stop/${vmId}`);
  }

  async restartVM(vmId: string): Promise<void> {
    if (import.meta.env.VITE_ENABLE_MOCK_DATA === 'true') {
      console.log('Mock mode: Restarting VM', vmId);
      await new Promise(resolve => setTimeout(resolve, 2000));
      return;
    }
    return apiClient.post(`/vm/restart/${vmId}`);
  }

  async resetVM(vmId: string): Promise<void> {
    if (import.meta.env.VITE_ENABLE_MOCK_DATA === 'true') {
      console.log('Mock mode: Resetting VM', vmId);
      await new Promise(resolve => setTimeout(resolve, 2000));
      return;
    }
    // Reset is same as restart in production
    return apiClient.post(`/vm/restart/${vmId}`);
  }

  async getConsoleConfig(envId: string): Promise<ConsoleConfig> {
    if (import.meta.env.VITE_ENABLE_MOCK_DATA === 'true') {
      console.log('Mock mode: Getting console config for', envId);
      await new Promise(resolve => setTimeout(resolve, 500));
      // Return mock console config matching ConsoleConfig interface
      return {
        connection_type: 'vnc',
        ticket: 'mock-ticket-' + Date.now(),
        wsUrl: `ws://localhost:5900/vnc/${envId}`,
        port: 5900,
        ip_address: '192.168.1.101',
      };
    }
    // Production API uses environment ID
    return apiClient.get<ConsoleConfig>(`/vm/console/${envId}`);
  }

  async getVMStats(vmId: string): Promise<VM> {
    if (import.meta.env.VITE_ENABLE_MOCK_DATA === 'true') {
      console.log('Mock mode: Getting VM stats for', vmId);
      await new Promise(resolve => setTimeout(resolve, 300));
      return {
        id: vmId,
        vmid: parseInt(vmId) || 0,
        name: 'Mock VM',
        status: 'running',
        type: 'qemu',
        node: 'node1',
      } as VM;
    }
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