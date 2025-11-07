import { apiClient } from './client';
import { Course, CourseEnvironment, Enrollment } from '@/types/course';

class CourseService {
  async getCourses(): Promise<Course[]> {
    return apiClient.get<Course[]>('/courses');
  }

  async getCourse(courseId: number): Promise<Course> {
    return apiClient.get<Course>(`/courses/${courseId}`);
  }

  async getEnrollments(): Promise<Enrollment[]> {
    return apiClient.get<Enrollment[]>('/courses/enrollments');
  }

  async getEnvironments(courseId: number): Promise<CourseEnvironment[]> {
    return apiClient.get<CourseEnvironment[]>(`/courses/${courseId}/environments`);
  }
}

export const courseService = new CourseService();