import { apiClient } from './client';

// ============================================================================
// Assignment Types
// ============================================================================

export interface AssignmentTask {
  id?: number;
  title: string;
  description?: string;
  points: number;
  is_required: boolean;
  validation_script?: string;
}

export interface Assignment {
  id: number;
  title: string;
  description?: string;
  instructions?: string;
  due_date?: string;
  max_points: number;
  is_published: boolean;
  allow_late_submission: boolean;
  late_penalty_percent: number;
  created_date: string;
  course?: {
    id: number;
    name: string;
  };
  tasks?: AssignmentTask[];
  my_submission?: {
    id: number;
    submitted_date: string;
    is_late: boolean;
    status: string;
    grade?: {
      points_earned: number;
      percentage: number;
    };
  };
}

export interface AssignmentCreate {
  course_id: number;
  title: string;
  description?: string;
  instructions?: string;
  due_date?: string;
  max_points: number;
  allow_late_submission: boolean;
  late_penalty_percent: number;
  tasks: AssignmentTask[];
}

export interface Submission {
  id: number;
  assignment: {
    id: number;
    title: string;
    due_date?: string;
    max_points: number;
  };
  submitted_date: string;
  is_late: boolean;
  status: string;
  grade?: {
    points_earned: number;
    percentage: number;
    feedback?: string;
  };
}

export interface SubmissionWithStudent {
  id: number;
  student: {
    id: number;
    username: string;
    name: string;
  };
  submitted_date: string;
  is_late: boolean;
  status: string;
  grade?: {
    points_earned: number;
    percentage: number;
    feedback?: string;
    graded_date: string;
  };
}

export interface GradeSubmission {
  submission_id: number;
  points_earned: number;
  feedback?: string;
  rubric_scores?: RubricScore[];
}

// Rubric types for structured grading
export interface RubricCriterion {
  id: number;
  name: string;
  description?: string;
  max_points: number;
  order: number;
}

export interface RubricScore {
  criterion_id: number;
  points: number;
  comment?: string;
}

export interface Rubric {
  id: number;
  assignment_id: number;
  name: string;
  criteria: RubricCriterion[];
  total_points: number;
}

// ============================================================================
// Assignment Service
// ============================================================================

class AssignmentService {
  /**
   * Get all assignments for a course
   */
  async getCourseAssignments(courseId: number, includeUnpublished = false): Promise<Assignment[]> {
    const response = await apiClient.get<{ assignments: Assignment[] }>(
      `/assignments/course/${courseId}`,
      { include_unpublished: includeUnpublished }
    );
    return response.assignments;
  }

  /**
   * Get a single assignment by ID
   */
  async getAssignment(assignmentId: number): Promise<Assignment> {
    return apiClient.get<Assignment>(`/assignments/${assignmentId}`);
  }

  /**
   * Create a new assignment (instructor/admin)
   */
  async createAssignment(assignment: AssignmentCreate): Promise<{ id: number; assignment: Assignment }> {
    return apiClient.post('/assignments', assignment);
  }

  /**
   * Update an assignment (instructor/admin)
   */
  async updateAssignment(
    assignmentId: number,
    updates: Partial<AssignmentCreate>
  ): Promise<{ message: string }> {
    return apiClient.put(`/assignments/${assignmentId}`, updates);
  }

  /**
   * Delete an assignment (instructor/admin)
   */
  async deleteAssignment(assignmentId: number): Promise<{ message: string }> {
    return apiClient.delete(`/assignments/${assignmentId}`);
  }

  /**
   * Publish an assignment (instructor/admin)
   */
  async publishAssignment(assignmentId: number): Promise<{ message: string }> {
    return apiClient.post(`/assignments/${assignmentId}/publish`);
  }

  /**
   * Submit an assignment (student)
   */
  async submitAssignment(assignmentId: number, submissionData: any): Promise<{
    id: number;
    message: string;
    is_late: boolean;
  }> {
    return apiClient.post('/submissions', {
      assignment_id: assignmentId,
      submission_data: submissionData,
    });
  }

  /**
   * Get my submissions (student)
   */
  async getMySubmissions(courseId?: number): Promise<Submission[]> {
    const response = await apiClient.get<{ submissions: Submission[] }>(
      '/submissions/my',
      courseId ? { course_id: courseId } : undefined
    );
    return response.submissions;
  }

  /**
   * Get all submissions for an assignment (instructor)
   */
  async getAssignmentSubmissions(assignmentId: number): Promise<SubmissionWithStudent[]> {
    const response = await apiClient.get<{ submissions: SubmissionWithStudent[] }>(
      `/assignments/${assignmentId}/submissions`
    );
    return response.submissions;
  }

  /**
   * Grade a submission (instructor)
   */
  async gradeSubmission(gradeData: GradeSubmission): Promise<{ message: string }> {
    return apiClient.post(`/submissions/${gradeData.submission_id}/grade`, gradeData);
  }

  /**
   * Get rubric for an assignment
   */
  async getAssignmentRubric(assignmentId: number): Promise<Rubric | null> {
    try {
      return await apiClient.get<Rubric>(`/assignments/${assignmentId}/rubric`);
    } catch {
      return null; // No rubric exists
    }
  }

  /**
   * Create or update rubric for an assignment
   */
  async saveAssignmentRubric(
    assignmentId: number,
    rubric: { name: string; criteria: Omit<RubricCriterion, 'id'>[] }
  ): Promise<Rubric> {
    return apiClient.post(`/assignments/${assignmentId}/rubric`, rubric);
  }

  /**
   * Delete rubric from an assignment
   */
  async deleteAssignmentRubric(assignmentId: number): Promise<{ message: string }> {
    return apiClient.delete(`/assignments/${assignmentId}/rubric`);
  }
}

export const assignmentService = new AssignmentService();
