import { VMType } from './vm';

export interface Course {
  id: number;
  name: string;
  semester: string;
  year: number;
  node?: string;
  instructorId?: string;
  instructorName?: string;
  studentCount?: number;
  environments: CourseEnvironment[];
}

export interface CourseEnvironment {
  id: number;
  name: string;
  description?: string;
  vmCount: number;
  template: string;
  type: VMType;
}

export interface Enrollment {
  id: number;
  courseId: number;
  userId: string;
  role: 'student' | 'instructor';
  enrolledAt: Date;
}