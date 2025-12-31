import React, { useState, useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { assignmentService, SubmissionWithStudent } from '@/services/api/assignments';
import { Card, CardContent } from '@/components/common/Card/Card';
import { Button } from '@/components/common/Button/Button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/common/Modal/Modal';
import {
  ArrowLeft,
  CheckCircle,
  Clock,
  AlertCircle,
  Search,
  Download,
  User,
  Calendar,
  CheckSquare,
  XSquare,
  Zap,
  ListChecks,
  ChevronRight,
} from 'lucide-react';
import { RubricGrading } from '@/components/grading/RubricGrading';
import { RubricScore } from '@/services/api/assignments';

type FilterStatus = 'all' | 'submitted' | 'graded' | 'pending';

export const GradingDashboard: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<FilterStatus>('all');
  const [selectedSubmission, setSelectedSubmission] = useState<SubmissionWithStudent | null>(null);
  const [gradeInput, setGradeInput] = useState('');
  const [feedbackInput, setFeedbackInput] = useState('');

  // Bulk grading state
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkGradeInput, setBulkGradeInput] = useState('');
  const [bulkFeedbackInput, setBulkFeedbackInput] = useState('');
  const [bulkGradingProgress, setBulkGradingProgress] = useState<{ current: number; total: number } | null>(null);

  // Rubric grading state
  const [showRubricModal, setShowRubricModal] = useState(false);
  const [rubricScores, setRubricScores] = useState<RubricScore[]>([]);
  const [rubricTotal, setRubricTotal] = useState(0);

  // Fetch assignment details
  const { data: assignment } = useQuery({
    queryKey: ['assignment', id],
    queryFn: () => assignmentService.getAssignment(Number(id)),
    enabled: !!id,
  });

  // Fetch submissions
  const { data: submissions, isLoading } = useQuery({
    queryKey: ['assignment-submissions', id],
    queryFn: () => assignmentService.getAssignmentSubmissions(Number(id)),
    enabled: !!id,
  });

  // Grade mutation
  const gradeMutation = useMutation({
    mutationFn: (data: { submission_id: number; points_earned: number; feedback?: string }) =>
      assignmentService.gradeSubmission(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['assignment-submissions', id] });
      setSelectedSubmission(null);
      setGradeInput('');
      setFeedbackInput('');
    },
  });

  // Filter and search submissions
  const filteredSubmissions = useMemo(() => {
    return submissions?.filter((sub) => {
      // Search filter
      const matchesSearch =
        sub.student.username.toLowerCase().includes(searchTerm.toLowerCase()) ||
        sub.student.name.toLowerCase().includes(searchTerm.toLowerCase());

      // Status filter
      let matchesStatus = true;
      if (filterStatus === 'graded') {
        matchesStatus = sub.status === 'graded';
      } else if (filterStatus === 'pending') {
        matchesStatus = sub.status === 'submitted';
      } else if (filterStatus === 'submitted') {
        matchesStatus = sub.status !== 'graded';
      }

      return matchesSearch && matchesStatus;
    });
  }, [submissions, searchTerm, filterStatus]);


  // Toggle submission selection
  const toggleSelection = (id: number) => {
    const newSelection = new Set(selectedIds);
    if (newSelection.has(id)) {
      newSelection.delete(id);
    } else {
      newSelection.add(id);
    }
    setSelectedIds(newSelection);
  };

  // Select all filtered submissions
  const selectAllFiltered = () => {
    if (!filteredSubmissions) return;
    const newSelection = new Set(filteredSubmissions.map(s => s.id));
    setSelectedIds(newSelection);
  };

  // Clear selection
  const clearSelection = () => {
    setSelectedIds(new Set());
  };

  // Execute bulk grading
  const executeBulkGrade = async () => {
    if (!bulkGradeInput || selectedIds.size === 0) return;

    const points = Number(bulkGradeInput);
    const total = selectedIds.size;
    setBulkGradingProgress({ current: 0, total });

    let current = 0;
    for (const subId of selectedIds) {
      try {
        await assignmentService.gradeSubmission({
          submission_id: subId,
          points_earned: points,
          feedback: bulkFeedbackInput || undefined,
        });
        current++;
        setBulkGradingProgress({ current, total });
      } catch {
        // Continue with others if one fails
      }
    }

    // Refresh and clean up
    queryClient.invalidateQueries({ queryKey: ['assignment-submissions', id] });
    setShowBulkModal(false);
    setBulkGradeInput('');
    setBulkFeedbackInput('');
    setBulkGradingProgress(null);
    setSelectedIds(new Set());
  };

  // Calculate statistics
  const stats = {
    total: submissions?.length || 0,
    graded: submissions?.filter((s) => s.status === 'graded').length || 0,
    pending: submissions?.filter((s) => s.status === 'submitted').length || 0,
    late: submissions?.filter((s) => s.is_late).length || 0,
  };

  const averageGrade =
    submissions?.filter((s) => s.grade).reduce((acc, s) => acc + (s.grade?.percentage || 0), 0) /
      (stats.graded || 1) || 0;

  const handleGradeSubmit = () => {
    if (!selectedSubmission || !gradeInput) return;

    gradeMutation.mutate({
      submission_id: selectedSubmission.id,
      points_earned: Number(gradeInput),
      feedback: feedbackInput || undefined,
    });
  };

  const handleExportGrades = () => {
    if (!submissions || !assignment) return;

    const csvContent = [
      ['Student', 'Username', 'Submitted', 'Late', 'Points', 'Percentage', 'Status'].join(','),
      ...submissions.map((s) =>
        [
          s.student.name,
          s.student.username,
          new Date(s.submitted_date).toLocaleDateString(),
          s.is_late ? 'Yes' : 'No',
          s.grade?.points_earned || '',
          s.grade?.percentage?.toFixed(1) || '',
          s.status,
        ].join(',')
      ),
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${assignment.title.replace(/\s+/g, '_')}_grades.csv`;
    a.click();
  };

  if (isLoading) {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8 max-w-6xl">
      {/* Header */}
      <div className="flex items-center gap-4 mb-6">
        <Button variant="ghost" size="sm" onClick={() => navigate(`/assignments/${id}`)}>
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back to Assignment
        </Button>
      </div>

      <div className="flex justify-between items-start mb-8">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-2">
            Grading: {assignment?.title}
          </h1>
          <p className="text-gray-600 dark:text-gray-400">
            Review and grade student submissions
          </p>
        </div>

        <Button variant="outline" onClick={handleExportGrades} disabled={!submissions?.length}>
          <Download className="h-4 w-4 mr-2" />
          Export CSV
        </Button>
      </div>

      {/* Statistics */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-8">
        <Card>
          <CardContent className="p-4 text-center">
            <p className="text-3xl font-bold text-blue-600">{stats.total}</p>
            <p className="text-sm text-gray-600 dark:text-gray-400">Total</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <p className="text-3xl font-bold text-green-600">{stats.graded}</p>
            <p className="text-sm text-gray-600 dark:text-gray-400">Graded</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <p className="text-3xl font-bold text-yellow-600">{stats.pending}</p>
            <p className="text-sm text-gray-600 dark:text-gray-400">Pending</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <p className="text-3xl font-bold text-orange-600">{stats.late}</p>
            <p className="text-sm text-gray-600 dark:text-gray-400">Late</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <p className="text-3xl font-bold text-purple-600">{averageGrade.toFixed(1)}%</p>
            <p className="text-sm text-gray-600 dark:text-gray-400">Average</p>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-4 mb-6">
        <div className="flex-1 min-w-[200px]">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
            <Input
              placeholder="Search by name or username..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10"
            />
          </div>
        </div>

        <div className="flex gap-2">
          <Button
            variant={filterStatus === 'all' ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setFilterStatus('all')}
          >
            All
          </Button>
          <Button
            variant={filterStatus === 'pending' ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setFilterStatus('pending')}
          >
            <Clock className="h-4 w-4 mr-1" />
            Pending
          </Button>
          <Button
            variant={filterStatus === 'graded' ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setFilterStatus('graded')}
          >
            <CheckCircle className="h-4 w-4 mr-1" />
            Graded
          </Button>
        </div>

        <div className="flex gap-2 border-l border-gray-200 dark:border-gray-700 pl-4">
          <Button variant="outline" size="sm" onClick={selectAllFiltered}>
            <CheckSquare className="h-4 w-4 mr-1" />
            Select All
          </Button>
          {selectedIds.size > 0 && (
            <>
              <Button variant="outline" size="sm" onClick={clearSelection}>
                <XSquare className="h-4 w-4 mr-1" />
                Clear ({selectedIds.size})
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setBulkGradeInput('');
                  setBulkFeedbackInput('');
                  setShowBulkModal(true);
                }}
              >
                <Zap className="h-4 w-4 mr-1" />
                Bulk Grade
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Submissions List */}
      <div className="grid gap-4">
        {!filteredSubmissions || filteredSubmissions.length === 0 ? (
          <Card>
            <CardContent className="p-8 text-center">
              <AlertCircle className="h-12 w-12 mx-auto mb-4 text-gray-400" />
              <p className="text-lg font-medium text-gray-900 dark:text-white">
                No submissions found
              </p>
              <p className="text-gray-600 dark:text-gray-400">
                {searchTerm || filterStatus !== 'all'
                  ? 'Try adjusting your filters'
                  : 'No students have submitted this assignment yet'}
              </p>
            </CardContent>
          </Card>
        ) : (
          filteredSubmissions.map((submission) => (
            <Card
              key={submission.id}
              className={`cursor-pointer transition-colors ${
                selectedSubmission?.id === submission.id
                  ? 'border-blue-500 ring-2 ring-blue-200'
                  : selectedIds.has(submission.id)
                    ? 'border-blue-300 bg-blue-50 dark:bg-blue-900/20'
                    : 'hover:border-gray-400'
              }`}
              onClick={() => {
                setSelectedSubmission(submission);
                setGradeInput(submission.grade?.points_earned?.toString() || '');
                setFeedbackInput(submission.grade?.feedback || '');
              }}
            >
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(submission.id)}
                      onChange={(e) => {
                        e.stopPropagation();
                        toggleSelection(submission.id);
                      }}
                      onClick={(e) => e.stopPropagation()}
                      className="h-5 w-5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                    />
                    <div className="w-10 h-10 rounded-full bg-blue-100 dark:bg-blue-900 flex items-center justify-center">
                      <User className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                    </div>
                    <div>
                      <p className="font-medium text-gray-900 dark:text-white">
                        {submission.student.name}
                      </p>
                      <p className="text-sm text-gray-600 dark:text-gray-400">
                        @{submission.student.username}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <div className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
                        <Calendar className="h-4 w-4" />
                        {new Date(submission.submitted_date).toLocaleDateString()}
                      </div>
                      {submission.is_late && (
                        <span className="text-xs text-orange-600 font-medium">Late</span>
                      )}
                    </div>

                    {submission.grade ? (
                      <div className="text-right min-w-[80px]">
                        <p className="text-xl font-bold text-green-600">
                          {submission.grade.points_earned}
                        </p>
                        <p className="text-xs text-gray-600">
                          {submission.grade.percentage.toFixed(1)}%
                        </p>
                      </div>
                    ) : (
                      <span className="px-3 py-1 bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200 rounded-full text-sm font-medium">
                        Pending
                      </span>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      {/* Grading Panel */}
      {selectedSubmission && (
        <div className="fixed bottom-0 left-0 right-0 bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-700 p-4 shadow-lg">
          <div className="container mx-auto max-w-6xl">
            <div className="flex items-center gap-6">
              <div className="flex-1">
                <p className="font-medium text-gray-900 dark:text-white">
                  Grading: {selectedSubmission.student.name}
                </p>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Submitted {new Date(selectedSubmission.submitted_date).toLocaleString()}
                </p>
              </div>

              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2">
                  <Label htmlFor="grade">Points:</Label>
                  <Input
                    id="grade"
                    type="number"
                    min="0"
                    max={assignment?.max_points}
                    value={gradeInput}
                    onChange={(e) => setGradeInput(e.target.value)}
                    className="w-24"
                    placeholder="0"
                  />
                  <span className="text-gray-600 dark:text-gray-400">
                    / {assignment?.max_points}
                  </span>
                </div>

                <Input
                  placeholder="Feedback (optional)"
                  value={feedbackInput}
                  onChange={(e) => setFeedbackInput(e.target.value)}
                  className="w-64"
                />

                <Button
                  variant="outline"
                  onClick={() => setSelectedSubmission(null)}
                >
                  Cancel
                </Button>

                <Button
                  variant="primary"
                  onClick={handleGradeSubmit}
                  isLoading={gradeMutation.isPending}
                  disabled={!gradeInput}
                >
                  <CheckCircle className="h-4 w-4 mr-2" />
                  {selectedSubmission.grade ? 'Update Grade' : 'Save Grade'}
                </Button>

                <Button
                  variant="outline"
                  onClick={() => setShowRubricModal(true)}
                  title="Use rubric grading"
                >
                  <ListChecks className="h-4 w-4 mr-1" />
                  Rubric
                  <ChevronRight className="h-4 w-4 ml-1" />
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Grading Modal */}
      <Modal
        isOpen={showBulkModal}
        onClose={() => {
          if (!bulkGradingProgress) {
            setShowBulkModal(false);
            setBulkGradeInput('');
            setBulkFeedbackInput('');
          }
        }}
        title="Bulk Grade Submissions"
      >
        <div className="space-y-4">
          <p className="text-gray-600 dark:text-gray-400">
            Apply the same grade to{' '}
            <span className="font-semibold text-gray-900 dark:text-white">
              {selectedIds.size} selected submission{selectedIds.size !== 1 ? 's' : ''}
            </span>.
          </p>

          {/* Quick grade buttons */}
          <div className="flex flex-wrap gap-2">
            <span className="text-sm text-gray-500 mr-2">Quick:</span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setBulkGradeInput(String(assignment?.max_points || 100))}
            >
              Full Marks ({assignment?.max_points})
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setBulkGradeInput(String(Math.round((assignment?.max_points || 100) * 0.9)))}
            >
              90%
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setBulkGradeInput(String(Math.round((assignment?.max_points || 100) * 0.8)))}
            >
              80%
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setBulkGradeInput(String(Math.round((assignment?.max_points || 100) * 0.7)))}
            >
              70%
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setBulkGradeInput('0')}
            >
              Zero
            </Button>
          </div>

          <div className="flex items-center gap-2">
            <Label htmlFor="bulk-grade">Points:</Label>
            <Input
              id="bulk-grade"
              type="number"
              min="0"
              max={assignment?.max_points}
              value={bulkGradeInput}
              onChange={(e) => setBulkGradeInput(e.target.value)}
              className="w-24"
              placeholder="0"
              disabled={!!bulkGradingProgress}
            />
            <span className="text-gray-600 dark:text-gray-400">/ {assignment?.max_points}</span>
          </div>

          <div>
            <Label htmlFor="bulk-feedback">Feedback (optional, applied to all)</Label>
            <textarea
              id="bulk-feedback"
              value={bulkFeedbackInput}
              onChange={(e) => setBulkFeedbackInput(e.target.value)}
              rows={3}
              className="w-full mt-1 px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 text-gray-900 dark:text-white"
              placeholder="Optional feedback..."
              disabled={!!bulkGradingProgress}
            />
          </div>

          {/* Progress indicator */}
          {bulkGradingProgress && (
            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <span>Grading...</span>
                <span>{bulkGradingProgress.current} / {bulkGradingProgress.total}</span>
              </div>
              <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
                <div
                  className="bg-blue-600 h-2 rounded-full transition-all"
                  style={{ width: `${(bulkGradingProgress.current / bulkGradingProgress.total) * 100}%` }}
                />
              </div>
            </div>
          )}

          {/* Warning */}
          <div className="flex items-start gap-2 p-3 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg">
            <AlertCircle className="h-5 w-5 text-yellow-600 flex-shrink-0 mt-0.5" />
            <p className="text-sm text-yellow-800 dark:text-yellow-200">
              This will overwrite any existing grades for the selected submissions.
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t border-gray-200 dark:border-gray-700">
            <Button
              variant="outline"
              onClick={() => {
                setShowBulkModal(false);
                setBulkGradeInput('');
                setBulkFeedbackInput('');
              }}
              disabled={!!bulkGradingProgress}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={executeBulkGrade}
              disabled={!bulkGradeInput || !!bulkGradingProgress}
            >
              <Zap className="h-4 w-4 mr-2" />
              {bulkGradingProgress ? 'Grading...' : `Grade ${selectedIds.size} Submission${selectedIds.size !== 1 ? 's' : ''}`}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Rubric Grading Modal */}
      <Modal
        isOpen={showRubricModal}
        onClose={() => setShowRubricModal(false)}
        title="Rubric Grading"
        size="lg"
      >
        <div className="space-y-4">
          {selectedSubmission && (
            <div className="flex items-center gap-3 p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
              <User className="h-5 w-5 text-blue-600" />
              <div>
                <p className="font-medium text-gray-900 dark:text-white">
                  {selectedSubmission.student.name}
                </p>
                <p className="text-sm text-gray-500">
                  Submitted {new Date(selectedSubmission.submitted_date).toLocaleString()}
                </p>
              </div>
            </div>
          )}

          <RubricGrading
            assignmentId={Number(id)}
            maxPoints={assignment?.max_points || 100}
            onScoresChange={(scores, total) => {
              setRubricScores(scores);
              setRubricTotal(total);
            }}
            initialScores={rubricScores}
          />

          <div className="flex justify-between items-center pt-4 border-t border-gray-200 dark:border-gray-700">
            <p className="text-sm text-gray-600 dark:text-gray-400">
              Total: <span className="font-bold text-gray-900 dark:text-white">{rubricTotal}</span> / {assignment?.max_points}
            </p>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setShowRubricModal(false)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  // Apply rubric total to grade
                  setGradeInput(rubricTotal.toString());
                  setShowRubricModal(false);
                }}
              >
                <CheckCircle className="h-4 w-4 mr-2" />
                Apply Score
              </Button>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default GradingDashboard;
