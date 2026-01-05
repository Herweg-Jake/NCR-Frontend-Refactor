import { apiClient } from './client';
import { ProxyRoute, ProxyService as ProxyServiceType } from '@/types/proxy';

class ProxyServiceImpl {
  async getRoutes(): Promise<ProxyRoute[]> {
    // This would connect to the NCR-Proxy service
    const proxyUrl = import.meta.env.VITE_PROXY_URL || 'http://localhost:8001';
    return apiClient.get<ProxyRoute[]>(`${proxyUrl}/routes`);
  }

  async addRoute(route: ProxyRoute): Promise<void> {
    const proxyUrl = import.meta.env.VITE_PROXY_URL || 'http://localhost:8001';
    return apiClient.post(`${proxyUrl}/routes`, route);
  }

  async updateRoute(containerId: string, services: ProxyServiceType[]): Promise<void> {
    const proxyUrl = import.meta.env.VITE_PROXY_URL || 'http://localhost:8001';
    return apiClient.put(`${proxyUrl}/routes/${containerId}/services`, services);
  }

  async deleteRoute(containerId: string): Promise<void> {
    const proxyUrl = import.meta.env.VITE_PROXY_URL || 'http://localhost:8001';
    return apiClient.delete(`${proxyUrl}/routes/${containerId}`);
  }

  async reloadRoutes(): Promise<void> {
    const proxyUrl = import.meta.env.VITE_PROXY_URL || 'http://localhost:8001';
    return apiClient.post(`${proxyUrl}/routes/reload`);
  }
}

export const proxyService = new ProxyServiceImpl();