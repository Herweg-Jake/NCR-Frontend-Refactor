export type VMStatus = 'running' | 'stopped' | 'starting' | 'stopping' | 'error';
export type VMType = 'vm' | 'container' | 'lxc' | 'qemu';

export interface VM {
  id: string;
  vmid: number;
  name: string;
  status: VMStatus;
  type: VMType;
  node: string;
  env_id?: number;  // Environment ID for console access
  console_url?: string;  // Console URL path
  ip_address?: string;  // VM IP address
  uptime?: number;
  cpu?: number;
  memory?: number;
  maxmem?: number;
  disk?: number;
  maxdisk?: number;
  netin?: number;
  netout?: number;
  template?: string;
  vm_type?: VMType
}

export interface VMEnvironment {
  id: number;
  name: string;
  vms: VM[];
  courseId: number;
  courseName: string;
}

export interface VMOperation {
  action: 'start' | 'stop' | 'restart' | 'reset' | 'suspend' | 'resume';
  vmId: string;
}

export interface ConsoleConfig {
  connection_type?: 'ssh' | 'vnc' | 'rdp';
  ticket?: string;  // Make it optional with ?
  wsUrl?: string;
  password?: string;
  port?: number;
  ssh_username?: string;
  ssh_port?: number;
  ip_address?: string;
}