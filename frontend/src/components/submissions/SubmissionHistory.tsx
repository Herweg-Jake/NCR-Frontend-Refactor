import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { assignmentService, Submission } from '@/services/api/assignments';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/common/Card/Card';
import {
  Clock,
  CheckCircle,
  XCircle,
  AlertCircle,
  FileText,
  Calendar,
  Award,
} from 'lucide-react';

interface SubmissionHistoryProps {
  courseId?: number;
  showTitle?: boolean;
}

// Get status badge styling
const getStatusStyles = (status: string) => {
  switch (status) {
    case 'graded':
      return 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200';
    case 'submitted':
      return 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200';
    case 'returned':
      return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200';
    case 'rejected':
      return 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200';
    default:
      return 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-200';
  }
};

// Get status icon
const getStatusIcon = (status: string) => {
  switch (status) {
    case 'graded':
      return CheckCircle;
    case 'submitted':
      return Clock;
    case 'returned':
      return AlertCircle;
    case 'rejected':
      return XCircle;
    default:
      return FileText;
  }
};

export const SubmissionHistory: React.FC<SubmissionHistoryProps> = ({
  courseId,
  showTitle = true,
}) => {
  const { data: submissions, isLoading, error } = useQuery({
    queryKey: ['my-submissions', courseId],
    queryFn: () => assignmentService.getMySubmissions(courseId),
  });

  if (isLoading) {
    return (
      <Card>
        <CardContent className="p-6">
          <div className="flex justify-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <Card>
        <CardContent className="p-6 text-center">
          <AlertCircle className="h-10 w-10 mx-auto mb-2 text-red-500" />
          <p className="text-gray-600 dark:text-gray-400">Failed to load submission history</p>
        </CardContent>
      </Card>
    );
  }

  if (!submissions || submissions.length === 0) {
    return (
      <Card>
        {showTitle && (
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Clock className="h-5 w-5" />
              Submission History
            </CardTitle>
          </CardHeader>
        )}
        <CardContent className="p-6 text-center">
          <FileText className="h-10 w-10 mx-auto mb-2 text-gray-400" />
          <p className="text-gray-600 dark:text-gray-400">No submissions yet</p>
        </CardContent>
      </Card>
    );
  }

  // Group submissions by assignment
  const groupedSubmissions = submissions.reduce<Record<number, Submission[]>>((acc, sub) => {
    const key = sub.assignment.id;
    if (!acc[key]) acc[key] = [];
    acc[key].push(sub);
    return acc;
  }, {});

  return (
    <Card>
      {showTitle && (
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="h-5 w-5" />
            Submission History
          </CardTitle>
        </CardHeader>
      )}
      <CardContent className="p-0">
        <div className="divide-y divide-gray-200 dark:divide-gray-700">
          {Object.entries(groupedSubmissions).map(([assignmentId, subs]) => {
            // Get latest submission
            const latestSubmission = subs[0];
            const StatusIcon = getStatusIcon(latestSubmission.status);

            return (
              <div key={assignmentId} className="p-4 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className={`p-2 rounded-full ${
                      latestSubmission.status === 'graded'
                        ? 'bg-green-100 dark:bg-green-900'
                        : 'bg-blue-100 dark:bg-blue-900'
                    }`}>
                      <StatusIcon className={`h-4 w-4 ${
                        latestSubmission.status === 'graded'
                          ? 'text-green-600 dark:text-green-400'
                          : 'text-blue-600 dark:text-blue-400'
                      }`} />
                    </div>
                    <div className="min-w-0">
                      <h4 className="font-medium text-gray-900 dark:text-white truncate">
                        {latestSubmission.assignment.title}
                      </h4>
                      <div className="flex flex-wrap items-center gap-2 mt-1 text-sm text-gray-500 dark:text-gray-400">
                        <span className="flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5" />
                          {new Date(latestSubmission.submitted_date).toLocaleDateString()}
                        </span>
                        {latestSubmission.is_late && (
                          <span className="px-1.5 py-0.5 text-xs bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-200 rounded">
                            Late
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-2">
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusStyles(latestSubmission.status)}`}>
                      {latestSubmission.status.charAt(0).toUpperCase() + latestSubmission.status.slice(1)}
                    </span>

                    {latestSubmission.grade && (
                      <div className="flex items-center gap-1 text-sm">
                        <Award className="h-4 w-4 text-green-600" />
                        <span className="font-medium text-green-600 dark:text-green-400">
                          {latestSubmission.grade.points_earned}/{latestSubmission.assignment.max_points}
                        </span>
                        <span className="text-gray-500 dark:text-gray-400">
                          ({latestSubmission.grade.percentage.toFixed(0)}%)
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Feedback section if graded */}
                {latestSubmission.grade?.feedback && (
                  <div className="mt-3 ml-11 p-3 bg-gray-50 dark:bg-gray-800 rounded-md">
                    <p className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase mb-1">
                      Instructor Feedback
                    </p>
                    <p className="text-sm text-gray-700 dark:text-gray-300">
                      {latestSubmission.grade.feedback}
                    </p>
                  </div>
                )}

                {/* Show submission count if multiple attempts */}
                {subs.length > 1 && (
                  <p className="mt-2 ml-11 text-xs text-gray-500 dark:text-gray-400">
                    {subs.length} submission attempts
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
};

export default SubmissionHistory;
