export const APP_NAME = 'Nevada Cyber Range';
export const APP_VERSION = '2.0.0';

export const API_ENDPOINTS = {
  AUTH: {
    LOGIN: '/auth/login',
    LOGOUT: '/auth/logout',
    ME: '/auth/me',
    REFRESH: '/auth/refresh',
  },
  VM: {
    LIST: '/vm/list',
    ENVIRONMENTS: '/vm/environments',
    START: (id: string) => `/vm/${id}/start`,
    STOP: (id: string) => `/vm/${id}/stop`,
    RESTART: (id: string) => `/vm/${id}/restart`,
    CONSOLE: (id: string) => `/vm/${id}/console`,
    STATS: (id: string) => `/vm/${id}/stats`,
  },
  COURSE: {
    LIST: '/courses',
    GET: (id: number) => `/courses/${id}`,
    ENROLLMENTS: '/courses/enrollments',
    ENVIRONMENTS: (id: number) => `/courses/${id}/environments`,
  },
  ADMIN: {
    COURSES: '/admin/courses',
    COURSE: (id: number) => `/admin/courses/${id}`,
    INSTRUCTORS: '/admin/instructors',
    PROVISION: '/admin/provision-vms',
    NODES: '/admin/nodes',
    TEMPLATES: '/admin/templates',
  },
};

export const VM_STATUS_COLORS = {
  running: 'text-green-600',
  stopped: 'text-gray-600',
  starting: 'text-blue-600',
  stopping: 'text-yellow-600',
  error: 'text-red-600',
};

export const ROLE_PERMISSIONS = {
  student: ['view_own_vms', 'control_own_vms', 'view_tasks'],
  instructor: ['view_student_vms', 'control_student_vms', 'view_courses'],
  admin: ['manage_courses', 'manage_users', 'provision_vms', 'view_all'],
};