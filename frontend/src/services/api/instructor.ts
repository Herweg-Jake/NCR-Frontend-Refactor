import { apiClient } from './client';
import {
  InstructorCourse,
  CourseStudents,
  CourseStats,
  StudentWithEnvironments,
  VMControlRequest,
  BatchControlRequest,
  BatchControlResponse,
  StudentEnvironment,
} from '@/types/instructor';

class InstructorService {
  // Get all courses for the instructor
  async getCourses(): Promise<InstructorCourse[]> {
    const response = await apiClient.get<{ courses: InstructorCourse[] }>('/instructor/courses');
    return response.courses;
  }

  // Get students for a specific course
  async getCourseStudents(courseId: number): Promise<CourseStudents> {
    return apiClient.get<CourseStudents>(`/instructor/course/${courseId}/students`);
  }

  // Get statistics for a specific course
  async getCourseStats(courseId: number): Promise<CourseStats> {
    return apiClient.get<CourseStats>(`/instructor/course/${courseId}/stats`);
  }

  // Get detailed information about a specific environment
  async getEnvironmentDetails(envId: number): Promise<{
    environment: StudentEnvironment;
    student: {
      id: number;
      username: string;
      name: string;
      email: string;
    };
    course: {
      id: number;
      name: string;
      semester: string;
      year: number;
    };
  }> {
    return apiClient.get(`/instructor/environment/${envId}`);
  }

  // Control a student's VM (start/stop/restart)
  async controlVM(envId: number, action: 'start' | 'stop' | 'restart'): Promise<{
    status: string;
    message: string;
  }> {
    return apiClient.post(`/instructor/environment/${envId}/control`, { action });
  }

  // Batch control VMs in a course (start all / stop all)
  async batchControlVMs(
    courseId: number,
    action: 'start_all' | 'stop_all'
  ): Promise<BatchControlResponse> {
    return apiClient.post(`/instructor/course/${courseId}/batch-control`, { action });
  }
}

export const instructorService = new InstructorService();
