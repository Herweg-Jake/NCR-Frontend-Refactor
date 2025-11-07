export interface ProxyRoute {
  containerId: string;
  services: ProxyService[];
}

export interface ProxyService {
  name: string;
  port: number;
  protocol: 'http' | 'https' | 'tcp' | 'ws';
  path?: string;
}