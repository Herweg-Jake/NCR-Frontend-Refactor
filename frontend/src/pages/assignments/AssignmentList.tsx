import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { assignmentService, Assignment } from '@/services/api/assignments';
import { Card } from '@/components/common/Card';
import { Plus, Calendar, CheckCircle, Clock, AlertCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export const AssignmentList: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [selectedCourse, setSelectedCourse] = useState<number | null>(null);
  const isInstructor = user?.role === 'instructor' || user?.role === 'admin';

  // Fetch assignments (placeholder - would need course selection)
  const { data: assignments, isLoading } = useQuery({
    queryKey: ['assignments', selectedCourse],
    queryFn: () => selectedCourse ? assignmentService.getCourseAssignments(selectedCourse) : Promise.resolve([]),
    enabled: !!selectedCourse,
  });

  const handleCreateAssignment = () => {
    navigate('/assignments/create');
  };

  const handleViewAssignment = (assignmentId: number) => {
    navigate(`/assignments/${assignmentId}`);
  };

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-2">
            Assignments
          </h1>
          <p className="text-gray-600 dark:text-gray-400">
            {isInstructor ? 'Manage course assignments' : 'View and submit your assignments'}
          </p>
        </div>

        {isInstructor && (
          <button
            onClick={handleCreateAssignment}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            <Plus className="h-5 w-5" />
            Create Assignment
          </button>
        )}
      </div>

      {!selectedCourse ? (
        <div className="text-center py-12">
          <Calendar className="h-16 w-16 mx-auto mb-4 text-gray-400" />
          <p className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
            Select a Course
          </p>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Choose a course to view assignments
          </p>
        </div>
      ) : isLoading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
        </div>
      ) : !assignments || assignments.length === 0 ? (
        <div className="text-center py-12">
          <CheckCircle className="h-16 w-16 mx-auto mb-4 text-gray-400" />
          <p className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
            No Assignments
          </p>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            {isInstructor ? 'Create your first assignment to get started' : 'No assignments have been published yet'}
          </p>
        </div>
      ) : (
        <div className="grid gap-4">
          {assignments.map((assignment) => (
            <AssignmentCard
              key={assignment.id}
              assignment={assignment}
              onClick={() => handleViewAssignment(assignment.id)}
              isInstructor={isInstructor}
            />
          ))}
        </div>
      )}
    </div>
  );
};

// ============================================================================
// Assignment Card Component
// ============================================================================

interface AssignmentCardProps {
  assignment: Assignment;
  onClick: () => void;
  isInstructor: boolean;
}

const AssignmentCard: React.FC<AssignmentCardProps> = ({ assignment, onClick, isInstructor }) => {
  const getDueStatus = () => {
    if (!assignment.due_date) return null;

    const dueDate = new Date(assignment.due_date);
    const now = new Date();
    const hoursUntilDue = (dueDate.getTime() - now.getTime()) / (1000 * 60 * 60);

    if (hoursUntilDue < 0) {
      return { status: 'overdue', color: 'text-red-600', icon: AlertCircle, text: 'Overdue' };
    } else if (hoursUntilDue < 24) {
      return { status: 'urgent', color: 'text-orange-600', icon: Clock, text: 'Due soon' };
    } else {
      return { status: 'upcoming', color: 'text-blue-600', icon: Calendar, text: 'Upcoming' };
    }
  };

  const dueStatus = getDueStatus();
  const hasSubmission = assignment.my_submission;
  const isGraded = hasSubmission?.grade !== undefined;

  return (
    <Card
      onClick={onClick}
      className="cursor-pointer hover:border-blue-500 transition-colors"
    >
      <div className="p-6">
        <div className="flex justify-between items-start mb-4">
          <div className="flex-1">
            <div className="flex items-center gap-3 mb-2">
              <h3 className="text-xl font-semibold text-gray-900 dark:text-white">
                {assignment.title}
              </h3>
              {!assignment.is_published && isInstructor && (
                <span className="px-2 py-1 text-xs font-medium bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-300 rounded">
                  Draft
                </span>
              )}
            </div>
            {assignment.description && (
              <p className="text-sm text-gray-600 dark:text-gray-400 line-clamp-2">
                {assignment.description}
              </p>
            )}
          </div>

          <div className="text-right ml-4">
            <div className="text-2xl font-bold text-blue-600">
              {assignment.max_points}
              <span className="text-sm text-gray-600 dark:text-gray-400"> pts</span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            {/* Due Date */}
            {assignment.due_date && dueStatus && (
              <div className="flex items-center gap-2">
                {React.createElement(dueStatus.icon, { className: `h-4 w-4 ${dueStatus.color}` })}
                <div>
                  <p className="text-xs text-gray-600 dark:text-gray-400">Due Date</p>
                  <p className={`text-sm font-medium ${dueStatus.color}`}>
                    {new Date(assignment.due_date).toLocaleDateString()}
                  </p>
                </div>
              </div>
            )}

            {/* Course */}
            {assignment.course && (
              <div>
                <p className="text-xs text-gray-600 dark:text-gray-400">Course</p>
                <p className="text-sm font-medium text-gray-900 dark:text-white">
                  {assignment.course.name}
                </p>
              </div>
            )}
          </div>

          {/* Student Submission Status */}
          {!isInstructor && (
            <div>
              {isGraded ? (
                <div className="text-right">
                  <p className="text-xs text-gray-600 dark:text-gray-400">Grade</p>
                  <p className="text-lg font-bold text-green-600">
                    {assignment.my_submission?.grade?.points_earned}/{assignment.max_points}
                  </p>
                  <p className="text-xs text-gray-600">
                    {assignment.my_submission?.grade?.percentage.toFixed(1)}%
                  </p>
                </div>
              ) : hasSubmission ? (
                <span className="px-3 py-1 bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300 rounded-full text-sm font-medium">
                  Submitted
                </span>
              ) : (
                <span className="px-3 py-1 bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300 rounded-full text-sm font-medium">
                  Not Submitted
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </Card>
  );
};

export default AssignmentList;
