import { apiClient } from './client';
import { Instructor, ClassCreationData, UserVMData } from '@/types/admin';

export interface Course {
  id: number;
  name: string;
  semester: string;
  year: number;
  instructor_id?: number;
  student_count?: number;
  running_vm_count?: number;
}

export interface ProxmoxNode {
  name: string;
  status: string;
  online: boolean;
  cpu_usage?: number;
  memory_used?: number;
  memory_total?: number;
  uptime?: number;
}

export interface ProxmoxTemplate {
  vmid: number;
  name: string;
  type: 'qemu' | 'lxc';
  description?: string;
  node?: string;
  disk_size?: number;
  memory?: number;
  cores?: number;
  created_date?: string;
}

export interface VMTemplateConfig {
  id?: number;
  name: string;
  description?: string;
  template_vmid: number;
  node: string;
  type: 'qemu' | 'lxc';
  default_cores: number;
  default_memory: number;
  default_disk_size: number;
  startup_script?: string;
  is_active: boolean;
}

export interface VMSchedule {
  id: number;
  environment_id: number;
  course_id?: number;
  schedule_type: 'start' | 'stop';
  time: string; // HH:MM format
  days: string[]; // ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
  is_active: boolean;
  created_date: string;
}

export interface VMSnapshot {
  id: number;
  environment_id: number;
  vmid: number;
  node: string;
  name: string;
  description?: string;
  size_bytes?: number;
  created_date: string;
  status: 'creating' | 'ready' | 'restoring' | 'deleting' | 'error';
}

export interface AdminUser {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  role: string;
  is_active: boolean;
  course_count?: number | null;
  enrollment_count?: number | null;
}

export interface SystemStats {
  users: {
    total_students: number;
    total_instructors: number;
    total_admins: number;
    total_users: number;
  };
  courses: {
    total_courses: number;
  };
  environments: {
    total: number;
    running: number;
    stopped: number;
  };
  proxmox: {
    total_nodes: number;
    online_nodes: number;
    offline_nodes: number;
    error?: string;
  };
}

export interface UserActivityLog {
  id: number;
  user_id: number;
  event_type: string;
  description: string;
  ip_address?: string;
  user_agent?: string;
  path?: string;
  method?: string;
  timestamp: string;
  metadata?: Record<string, unknown>;
}

class AdminService {
  // Course management
  async getAllCourses(): Promise<Course[]> {
    const response = await apiClient.get<{ courses: Course[] }>('/admin/courses');
    return response.courses;
  }

  async createCourse(data: { course_name: string; semester: string; year: number }): Promise<Course> {
    return apiClient.post<Course>('/admin/courses', data);
  }

  async updateCourse(courseId: number, data: Partial<ClassCreationData>): Promise<Course> {
    return apiClient.put<Course>(`/admin/courses/${courseId}`, data);
  }

  async deleteCourse(courseId: number): Promise<void> {
    return apiClient.delete(`/admin/courses/${courseId}`);
  }

  async assignInstructor(courseId: number, instructorId: number): Promise<void> {
    return apiClient.post(`/admin/courses/${courseId}/instructor`, { instructor_id: instructorId });
  }

  // Student management for courses
  async addStudentsToCourse(courseId: number, usernames: string[]): Promise<{
    message: string;
    added: string[];
    errors: string[];
  }> {
    return apiClient.post(`/admin/courses/${courseId}/students`, { usernames });
  }

  // Environment configuration
  async configureEnvironments(courseId: number, data: {
    node: string;
    environments: Array<{
      name: string;
      amount: number;
      template: string;
      type: 'qemu' | 'lxc';
    }>;
  }): Promise<{
    message: string;
    course_id: number;
    student_count: number;
  }> {
    return apiClient.post(`/admin/courses/${courseId}/environments`, data);
  }

  // Proxmox integration
  async getNodes(): Promise<ProxmoxNode[]> {
    const response = await apiClient.get<{ nodes: ProxmoxNode[] }>('/admin/nodes');
    return response.nodes;
  }

  async getTemplates(node: string): Promise<ProxmoxTemplate[]> {
    const response = await apiClient.get<{ templates: ProxmoxTemplate[] }>(`/admin/nodes/${node}/templates`);
    return response.templates;
  }

  // User management
  async getAllUsers(role?: string): Promise<AdminUser[]> {
    const params = role ? `?role=${role}` : '';
    const response = await apiClient.get<{ users: AdminUser[] }>(`/admin/users${params}`);
    return response.users;
  }

  async createUser(data: {
    username: string;
    email: string;
    first_name: string;
    last_name: string;
    role: string;
    password?: string;
  }): Promise<{
    id: number;
    username: string;
    email: string;
    role: string;
    message: string;
  }> {
    return apiClient.post('/admin/users', data);
  }

  async updateUser(userId: number, data: {
    email?: string;
    first_name?: string;
    last_name?: string;
    role?: string;
    is_active?: boolean;
  }): Promise<{
    id: number;
    username: string;
    email: string;
    role: string;
    is_active: boolean;
    message: string;
  }> {
    return apiClient.put(`/admin/users/${userId}`, data);
  }

  async deleteUser(userId: number): Promise<void> {
    return apiClient.delete(`/admin/users/${userId}`);
  }

  // System statistics
  async getSystemStats(): Promise<SystemStats> {
    return apiClient.get<SystemStats>('/admin/stats');
  }

  // VM provisioning (legacy method - consider deprecating)
  async provisionVMs(data: UserVMData): Promise<void> {
    return apiClient.post('/admin/provision-vms', data);
  }

  // YAML-based VM provisioning
  async provisionVMsFromYAML(yamlContent: string): Promise<{
    message: string;
    results: {
      total_vms: number;
      successful: number;
      failed: number;
      errors: string[];
      created_environments: Array<{
        student: string;
        environment: string;
        vmid: number;
        ip_address: string | null;
        node: string;
      }>;
    };
  }> {
    return apiClient.post('/admin/provision-yaml', { yaml_content: yamlContent });
  }

  // Bulk user creation
  async createUsersBulk(users: Array<{
    username: string;
    email: string;
    first_name: string;
    last_name: string;
    role: string;
  }>): Promise<{
    message: string;
    results: {
      total: number;
      successful: number;
      failed: number;
      errors: string[];
      created_users: Array<{
        id: number;
        username: string;
        email: string;
        role: string;
      }>;
    };
  }> {
    return apiClient.post('/admin/users/bulk', { users });
  }

  // Instructor management (if needed)
  async getInstructors(): Promise<Instructor[]> {
    const users = await this.getAllUsers('instructor');
    return users.map(user => ({
      id: user.id,
      username: user.username,
      name: `${user.first_name} ${user.last_name}`,
      email: user.email,
    }));
  }

  // User activity logs
  async getUserActivityLogs(userId: number, limit = 50): Promise<UserActivityLog[]> {
    const response = await apiClient.get<{ logs: UserActivityLog[] }>(
      `/admin/users/${userId}/activity`,
      { limit }
    );
    return response.logs;
  }

  // Get all recent activity logs (for admin dashboard)
  async getRecentActivityLogs(limit = 100): Promise<UserActivityLog[]> {
    const response = await apiClient.get<{ logs: UserActivityLog[] }>(
      '/admin/activity-logs',
      { limit }
    );
    return response.logs;
  }

  // Password reset by admin
  async resetUserPassword(userId: number, newPassword?: string): Promise<{
    message: string;
    temporary_password?: string;
  }> {
    return apiClient.post(`/admin/users/${userId}/reset-password`, {
      new_password: newPassword,
    });
  }

  // VM Template management
  async getVMTemplateConfigs(): Promise<VMTemplateConfig[]> {
    const response = await apiClient.get<{ templates: VMTemplateConfig[] }>('/admin/vm-templates');
    return response.templates;
  }

  async createVMTemplateConfig(config: Omit<VMTemplateConfig, 'id'>): Promise<VMTemplateConfig> {
    return apiClient.post('/admin/vm-templates', config);
  }

  async updateVMTemplateConfig(id: number, config: Partial<VMTemplateConfig>): Promise<VMTemplateConfig> {
    return apiClient.put(`/admin/vm-templates/${id}`, config);
  }

  async deleteVMTemplateConfig(id: number): Promise<void> {
    return apiClient.delete(`/admin/vm-templates/${id}`);
  }

  // VM Scheduling
  async getVMSchedules(courseId?: number): Promise<VMSchedule[]> {
    const params = courseId ? `?course_id=${courseId}` : '';
    const response = await apiClient.get<{ schedules: VMSchedule[] }>(`/admin/vm-schedules${params}`);
    return response.schedules;
  }

  async createVMSchedule(schedule: Omit<VMSchedule, 'id' | 'created_date'>): Promise<VMSchedule> {
    return apiClient.post('/admin/vm-schedules', schedule);
  }

  async updateVMSchedule(id: number, schedule: Partial<VMSchedule>): Promise<VMSchedule> {
    return apiClient.put(`/admin/vm-schedules/${id}`, schedule);
  }

  async deleteVMSchedule(id: number): Promise<void> {
    return apiClient.delete(`/admin/vm-schedules/${id}`);
  }

  // VM Snapshots
  async getVMSnapshots(environmentId?: number): Promise<VMSnapshot[]> {
    const params = environmentId ? `?environment_id=${environmentId}` : '';
    const response = await apiClient.get<{ snapshots: VMSnapshot[] }>(`/admin/vm-snapshots${params}`);
    return response.snapshots;
  }

  async createVMSnapshot(data: { environment_id: number; name: string; description?: string }): Promise<VMSnapshot> {
    return apiClient.post('/admin/vm-snapshots', data);
  }

  async restoreVMSnapshot(snapshotId: number): Promise<{ message: string }> {
    return apiClient.post(`/admin/vm-snapshots/${snapshotId}/restore`);
  }

  async deleteVMSnapshot(snapshotId: number): Promise<void> {
    return apiClient.delete(`/admin/vm-snapshots/${snapshotId}`);
  }
}

export const adminService = new AdminService();
