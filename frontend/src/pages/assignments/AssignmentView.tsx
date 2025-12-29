import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { assignmentService } from '@/services/api/assignments';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/common/Card/Card';
import { Button } from '@/components/common/Button/Button';
import { StatusBadge } from '@/components/common/StatusBadge/StatusBadge';
import {
  ArrowLeft,
  Calendar,
  Clock,
  CheckCircle,
  Edit,
  Send,
  FileText,
  AlertTriangle,
  Users,
} from 'lucide-react';

export const AssignmentView: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const isInstructor = user?.role === 'instructor' || user?.role === 'admin';

  const [submissionData, setSubmissionData] = useState<string>('');
  const [showSubmitForm, setShowSubmitForm] = useState(false);

  // Fetch assignment details
  const { data: assignment, isLoading, error } = useQuery({
    queryKey: ['assignment', id],
    queryFn: () => assignmentService.getAssignment(Number(id)),
    enabled: !!id,
  });

  // Submit mutation
  const submitMutation = useMutation({
    mutationFn: (data: string) =>
      assignmentService.submitAssignment(Number(id), { content: data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['assignment', id] });
      setShowSubmitForm(false);
      setSubmissionData('');
    },
  });

  // Publish mutation
  const publishMutation = useMutation({
    mutationFn: () => assignmentService.publishAssignment(Number(id)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['assignment', id] });
    },
  });

  if (isLoading) {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (error || !assignment) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="text-center py-12">
          <AlertTriangle className="h-16 w-16 mx-auto mb-4 text-red-500" />
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">
            Assignment Not Found
          </h2>
          <p className="text-gray-600 dark:text-gray-400 mb-4">
            The assignment you're looking for doesn't exist or you don't have access.
          </p>
          <Button onClick={() => navigate('/assignments')}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Assignments
          </Button>
        </div>
      </div>
    );
  }

  const getDueStatus = () => {
    if (!assignment.due_date) return null;
    const dueDate = new Date(assignment.due_date);
    const now = new Date();
    const hoursUntilDue = (dueDate.getTime() - now.getTime()) / (1000 * 60 * 60);

    if (hoursUntilDue < 0) {
      return { status: 'overdue', color: 'text-red-600 bg-red-50', text: 'Overdue' };
    } else if (hoursUntilDue < 24) {
      return { status: 'urgent', color: 'text-orange-600 bg-orange-50', text: 'Due Soon' };
    }
    return { status: 'upcoming', color: 'text-blue-600 bg-blue-50', text: 'Upcoming' };
  };

  const dueStatus = getDueStatus();
  const hasSubmission = assignment.my_submission;
  const isGraded = hasSubmission?.grade !== undefined;
  const canSubmit = !isInstructor && (!hasSubmission || hasSubmission.status === 'returned');
  const isPastDue = dueStatus?.status === 'overdue' && !assignment.allow_late_submission;

  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
      {/* Header */}
      <div className="flex items-center gap-4 mb-6">
        <Button variant="ghost" size="sm" onClick={() => navigate('/assignments')}>
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back
        </Button>
      </div>

      {/* Title Card */}
      <Card className="mb-6">
        <CardContent className="p-6">
          <div className="flex justify-between items-start">
            <div className="flex-1">
              <div className="flex items-center gap-3 mb-2">
                <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
                  {assignment.title}
                </h1>
                {!assignment.is_published && (
                  <span className="px-2 py-1 text-xs font-medium bg-yellow-100 text-yellow-800 rounded">
                    Draft
                  </span>
                )}
              </div>
              {assignment.course && (
                <p className="text-gray-600 dark:text-gray-400">
                  {assignment.course.name}
                </p>
              )}
            </div>

            <div className="text-right">
              <div className="text-3xl font-bold text-blue-600">
                {assignment.max_points}
                <span className="text-lg text-gray-600 dark:text-gray-400"> pts</span>
              </div>
            </div>
          </div>

          {/* Meta Info */}
          <div className="flex flex-wrap gap-4 mt-4 pt-4 border-t border-gray-200 dark:border-gray-700">
            {assignment.due_date && (
              <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full ${dueStatus?.color}`}>
                <Calendar className="h-4 w-4" />
                <span className="text-sm font-medium">
                  Due: {new Date(assignment.due_date).toLocaleString()}
                </span>
              </div>
            )}

            {assignment.allow_late_submission && (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300">
                <Clock className="h-4 w-4" />
                <span className="text-sm">
                  Late penalty: {assignment.late_penalty_percent}%
                </span>
              </div>
            )}
          </div>

          {/* Instructor Actions */}
          {isInstructor && (
            <div className="flex gap-3 mt-4 pt-4 border-t border-gray-200 dark:border-gray-700">
              <Button variant="outline" onClick={() => navigate(`/assignments/${id}/edit`)}>
                <Edit className="h-4 w-4 mr-2" />
                Edit
              </Button>
              {!assignment.is_published && (
                <Button
                  variant="primary"
                  onClick={() => publishMutation.mutate()}
                  isLoading={publishMutation.isPending}
                >
                  <Send className="h-4 w-4 mr-2" />
                  Publish
                </Button>
              )}
              <Button variant="secondary" onClick={() => navigate(`/assignments/${id}/submissions`)}>
                <Users className="h-4 w-4 mr-2" />
                View Submissions
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Description */}
      {assignment.description && (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Description</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-gray-700 dark:text-gray-300 whitespace-pre-wrap">
              {assignment.description}
            </p>
          </CardContent>
        </Card>
      )}

      {/* Instructions */}
      {assignment.instructions && (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Instructions</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="prose dark:prose-invert max-w-none">
              <pre className="whitespace-pre-wrap font-sans text-gray-700 dark:text-gray-300">
                {assignment.instructions}
              </pre>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Tasks */}
      {assignment.tasks && assignment.tasks.length > 0 && (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Tasks</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {assignment.tasks.map((task, index) => (
                <div
                  key={task.id || index}
                  className="p-4 border border-gray-200 dark:border-gray-700 rounded-lg"
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 flex items-center justify-center bg-blue-100 dark:bg-blue-900 text-blue-600 dark:text-blue-400 rounded-full text-sm font-medium">
                          {index + 1}
                        </span>
                        <h4 className="font-semibold text-gray-900 dark:text-white">
                          {task.title}
                        </h4>
                        {task.is_required && (
                          <span className="text-xs text-red-600">*Required</span>
                        )}
                      </div>
                      {task.description && (
                        <p className="mt-2 text-sm text-gray-600 dark:text-gray-400 ml-8">
                          {task.description}
                        </p>
                      )}
                    </div>
                    <span className="text-sm font-medium text-blue-600">
                      {task.points} pts
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Student Submission Status */}
      {!isInstructor && (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Your Submission</CardTitle>
          </CardHeader>
          <CardContent>
            {hasSubmission ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <CheckCircle className="h-5 w-5 text-green-600" />
                    <span className="font-medium text-gray-900 dark:text-white">
                      Submitted on {new Date(hasSubmission.submitted_date).toLocaleString()}
                    </span>
                  </div>
                  {hasSubmission.is_late && (
                    <span className="px-2 py-1 text-xs font-medium bg-orange-100 text-orange-800 rounded">
                      Late
                    </span>
                  )}
                </div>

                {isGraded && hasSubmission.grade && (
                  <div className="p-4 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg">
                    <div className="flex items-center justify-between">
                      <span className="text-gray-700 dark:text-gray-300">Grade</span>
                      <span className="text-2xl font-bold text-green-600">
                        {hasSubmission.grade.points_earned} / {assignment.max_points}
                        <span className="text-sm ml-2">
                          ({hasSubmission.grade.percentage.toFixed(1)}%)
                        </span>
                      </span>
                    </div>
                  </div>
                )}

                {!isGraded && (
                  <div className="p-4 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg">
                    <p className="text-blue-700 dark:text-blue-300">
                      Your submission is pending grading.
                    </p>
                  </div>
                )}
              </div>
            ) : showSubmitForm ? (
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Your Response
                  </label>
                  <textarea
                    value={submissionData}
                    onChange={(e) => setSubmissionData(e.target.value)}
                    placeholder="Enter your submission..."
                    rows={8}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-800 dark:text-white"
                  />
                </div>

                {dueStatus?.status === 'overdue' && assignment.allow_late_submission && (
                  <div className="flex items-center gap-2 p-3 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg">
                    <AlertTriangle className="h-5 w-5 text-yellow-600" />
                    <span className="text-sm text-yellow-800 dark:text-yellow-200">
                      This submission will be marked as late ({assignment.late_penalty_percent}%
                      penalty)
                    </span>
                  </div>
                )}

                <div className="flex gap-3">
                  <Button variant="outline" onClick={() => setShowSubmitForm(false)}>
                    Cancel
                  </Button>
                  <Button
                    variant="primary"
                    onClick={() => submitMutation.mutate(submissionData)}
                    isLoading={submitMutation.isPending}
                    disabled={!submissionData.trim()}
                  >
                    <Send className="h-4 w-4 mr-2" />
                    Submit
                  </Button>
                </div>
              </div>
            ) : (
              <div className="text-center py-8">
                <FileText className="h-12 w-12 mx-auto mb-4 text-gray-400" />
                <p className="text-gray-600 dark:text-gray-400 mb-4">
                  You haven't submitted this assignment yet.
                </p>
                {canSubmit && !isPastDue ? (
                  <Button variant="primary" onClick={() => setShowSubmitForm(true)}>
                    <Send className="h-4 w-4 mr-2" />
                    Start Submission
                  </Button>
                ) : isPastDue ? (
                  <p className="text-red-600">
                    This assignment is past due and late submissions are not allowed.
                  </p>
                ) : null}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default AssignmentView;
