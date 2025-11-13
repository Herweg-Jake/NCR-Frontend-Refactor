import { VMStatus, VMType } from './vm';

export interface InstructorCourse {
  id: number;
  name: string;
  semester: string;
  year: number;
  student_count: number;
  running_vm_count: number;
}

export interface StudentEnvironment {
  id: number;
  name: string;
  status: VMStatus;
  vm_type: VMType;
  ip_address?: string;
  vmid: number;
  created_date: string;
  last_accessed?: string;
  uptime_metrics: {
    uptime_hours: number;
    days_active: number;
    avg_usage_hours_per_day: number;
    last_7_days_usage_hours: number;
  };
}

export interface StudentWithEnvironments {
  id: number;
  username: string;
  name: string;
  email: string;
  environments: StudentEnvironment[];
}

export interface CourseDetails {
  id: number;
  name: string;
  semester: string;
  year: number;
}

export interface CourseStudents {
  course: CourseDetails;
  students: StudentWithEnvironments[];
}

export interface CourseStats {
  course: CourseDetails;
  stats: {
    student_count: number;
    environment_count: number;
    environment_status: {
      [key: string]: number;
    };
    recent_activity: Array<{
      environment_id: number;
      environment_name: string;
      student_name: string;
      student_id: number;
      last_accessed: string;
      status: VMStatus;
    }>;
  };
}

export interface VMControlRequest {
  action: 'start' | 'stop' | 'restart';
}

export interface BatchControlRequest {
  action: 'start_all' | 'stop_all';
}

export interface BatchControlResponse {
  message: string;
  success_count: number;
  error_count: number;
  total_vms: number;
}
