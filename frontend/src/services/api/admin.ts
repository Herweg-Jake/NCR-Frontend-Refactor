import { apiClient } from './client';
import { Course, Instructor, ClassCreationData, UserVMData } from '@/types/admin';

class AdminService {
  // Course management
  async getAllCourses(): Promise<Course[]> {
    return apiClient.get<Course[]>('/admin/courses');
  }

  async createCourse(data: ClassCreationData): Promise<Course> {
    return apiClient.post<Course>('/admin/courses', data);
  }

  async updateCourse(courseId: number, data: Partial<ClassCreationData>): Promise<Course> {
    return apiClient.put<Course>(`/admin/courses/${courseId}`, data);
  }

  async deleteCourse(courseId: number): Promise<void> {
    return apiClient.delete(`/admin/courses/${courseId}`);
  }

  // Instructor management
  async getInstructors(): Promise<Instructor[]> {
    return apiClient.get<Instructor[]>('/admin/instructors');
  }

  async assignInstructor(courseId: number, instructorId: string): Promise<void> {
    return apiClient.post(`/admin/courses/${courseId}/instructors`, { instructorId });
  }

  // VM provisioning
  async provisionVMs(data: UserVMData): Promise<void> {
    return apiClient.post('/admin/provision-vms', data);
  }

  async getNodes(): Promise<string[]> {
    return apiClient.get<string[]>('/admin/nodes');
  }

  async getTemplates(node: string): Promise<string[]> {
    return apiClient.get<string[]>(`/admin/templates`, { node });
  }
}

export const adminService = new AdminService();