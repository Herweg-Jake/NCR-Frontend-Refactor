export interface APIResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
  detail?: string;
  code?: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface WSMessage {
  type: 'error' | 'vm_status' | 'vm_stats' | 'notification' | 'auth_success' | 'auth_error' | 'ping' | 'pong' | 'subscribe' | 'unsubscribe' | 'message';
  data?: any;
}