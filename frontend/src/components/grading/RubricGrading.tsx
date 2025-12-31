import React, { useState, useMemo, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { assignmentService, RubricScore } from '@/services/api/assignments';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/common/Card/Card';
import { Button } from '@/components/common/Button/Button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  ListChecks,
  Plus,
  Trash2,
  Save,
  Edit2,
  GripVertical,
  CheckCircle,
  AlertCircle,
} from 'lucide-react';

interface RubricGradingProps {
  assignmentId: number;
  maxPoints: number;
  onScoresChange?: (scores: RubricScore[], total: number) => void;
  initialScores?: RubricScore[];
  readOnly?: boolean;
}

interface CriterionFormData {
  name: string;
  description: string;
  max_points: number;
}

export const RubricGrading: React.FC<RubricGradingProps> = ({
  assignmentId,
  maxPoints,
  onScoresChange,
  initialScores = [],
  readOnly = false,
}) => {
  const queryClient = useQueryClient();
  const [scores, setScores] = useState<Record<number, RubricScore>>({});
  const [isEditing, setIsEditing] = useState(false);
  const [editingCriteria, setEditingCriteria] = useState<CriterionFormData[]>([]);
  const [rubricName, setRubricName] = useState('Grading Rubric');

  // Fetch rubric for assignment
  const { data: rubric, isLoading } = useQuery({
    queryKey: ['assignment-rubric', assignmentId],
    queryFn: () => assignmentService.getAssignmentRubric(assignmentId),
  });

  // Save rubric mutation
  const saveRubricMutation = useMutation({
    mutationFn: () => assignmentService.saveAssignmentRubric(assignmentId, {
      name: rubricName,
      criteria: editingCriteria.map((c, idx) => ({
        name: c.name,
        description: c.description || undefined,
        max_points: c.max_points,
        order: idx,
      })),
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['assignment-rubric', assignmentId] });
      setIsEditing(false);
    },
  });

  // Initialize scores from rubric or initial values
  useEffect(() => {
    if (rubric && initialScores.length > 0) {
      const scoreMap: Record<number, RubricScore> = {};
      initialScores.forEach(s => {
        scoreMap[s.criterion_id] = s;
      });
      setScores(scoreMap);
    } else if (rubric) {
      // Initialize with zeros
      const scoreMap: Record<number, RubricScore> = {};
      rubric.criteria.forEach(c => {
        scoreMap[c.id] = { criterion_id: c.id, points: 0 };
      });
      setScores(scoreMap);
    }
  }, [rubric, initialScores]);

  // Calculate total score
  const totalScore = useMemo(() => {
    return Object.values(scores).reduce((sum, s) => sum + (s.points || 0), 0);
  }, [scores]);

  // Notify parent of score changes
  useEffect(() => {
    if (onScoresChange && rubric) {
      onScoresChange(Object.values(scores), totalScore);
    }
  }, [scores, totalScore, onScoresChange, rubric]);

  // Update a criterion score
  const updateScore = (criterionId: number, points: number, comment?: string) => {
    setScores(prev => ({
      ...prev,
      [criterionId]: {
        criterion_id: criterionId,
        points: Math.max(0, points),
        comment,
      },
    }));
  };

  // Add criterion to editing list
  const addCriterion = () => {
    setEditingCriteria(prev => [
      ...prev,
      { name: '', description: '', max_points: 10 },
    ]);
  };

  // Remove criterion from editing list
  const removeCriterion = (index: number) => {
    setEditingCriteria(prev => prev.filter((_, i) => i !== index));
  };

  // Update criterion in editing list
  const updateCriterion = (index: number, field: keyof CriterionFormData, value: string | number) => {
    setEditingCriteria(prev => prev.map((c, i) =>
      i === index ? { ...c, [field]: value } : c
    ));
  };

  // Start editing
  const startEditing = () => {
    if (rubric) {
      setEditingCriteria(rubric.criteria.map(c => ({
        name: c.name,
        description: c.description || '',
        max_points: c.max_points,
      })));
      setRubricName(rubric.name);
    } else {
      setEditingCriteria([{ name: '', description: '', max_points: 10 }]);
      setRubricName('Grading Rubric');
    }
    setIsEditing(true);
  };

  // Calculate editing total
  const editingTotal = useMemo(() => {
    return editingCriteria.reduce((sum, c) => sum + (c.max_points || 0), 0);
  }, [editingCriteria]);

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

  // No rubric exists - show create option
  if (!rubric && !isEditing) {
    return (
      <Card>
        <CardContent className="p-6 text-center">
          <ListChecks className="h-10 w-10 mx-auto mb-2 text-gray-400" />
          <p className="text-gray-600 dark:text-gray-400 mb-4">
            No grading rubric configured
          </p>
          {!readOnly && (
            <Button variant="outline" onClick={startEditing}>
              <Plus className="h-4 w-4 mr-2" />
              Create Rubric
            </Button>
          )}
        </CardContent>
      </Card>
    );
  }

  // Editing mode
  if (isEditing) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ListChecks className="h-5 w-5" />
              Edit Rubric
            </div>
            <span className="text-sm font-normal text-gray-500">
              Total: {editingTotal} / {maxPoints} points
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label htmlFor="rubric-name">Rubric Name</Label>
            <Input
              id="rubric-name"
              value={rubricName}
              onChange={(e) => setRubricName(e.target.value)}
              placeholder="e.g., Grading Rubric"
            />
          </div>

          <div className="space-y-3">
            <Label>Criteria</Label>
            {editingCriteria.map((criterion, idx) => (
              <div
                key={idx}
                className="flex gap-3 p-3 bg-gray-50 dark:bg-gray-800 rounded-lg"
              >
                <div className="flex items-center text-gray-400">
                  <GripVertical className="h-4 w-4" />
                </div>
                <div className="flex-1 space-y-2">
                  <Input
                    value={criterion.name}
                    onChange={(e) => updateCriterion(idx, 'name', e.target.value)}
                    placeholder="Criterion name"
                  />
                  <Input
                    value={criterion.description}
                    onChange={(e) => updateCriterion(idx, 'description', e.target.value)}
                    placeholder="Description (optional)"
                  />
                </div>
                <div className="w-24">
                  <Input
                    type="number"
                    min={0}
                    value={criterion.max_points}
                    onChange={(e) => updateCriterion(idx, 'max_points', Number(e.target.value))}
                    placeholder="Points"
                  />
                  <span className="text-xs text-gray-500">points</span>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => removeCriterion(idx)}
                  className="text-red-600 hover:text-red-700"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>

          <Button variant="outline" onClick={addCriterion}>
            <Plus className="h-4 w-4 mr-2" />
            Add Criterion
          </Button>

          {editingTotal !== maxPoints && (
            <div className="flex items-center gap-2 p-3 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg">
              <AlertCircle className="h-5 w-5 text-yellow-600" />
              <span className="text-sm text-yellow-800 dark:text-yellow-200">
                Rubric total ({editingTotal}) doesn't match assignment max points ({maxPoints})
              </span>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-4 border-t">
            <Button variant="outline" onClick={() => setIsEditing(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() => saveRubricMutation.mutate()}
              isLoading={saveRubricMutation.isPending}
              disabled={editingCriteria.length === 0 || !rubricName.trim()}
            >
              <Save className="h-4 w-4 mr-2" />
              Save Rubric
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  // Grading mode with existing rubric
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ListChecks className="h-5 w-5" />
            {rubric?.name || 'Grading Rubric'}
          </div>
          <div className="flex items-center gap-3">
            <span className={`text-lg font-bold ${
              totalScore === rubric?.total_points
                ? 'text-green-600'
                : 'text-blue-600'
            }`}>
              {totalScore} / {rubric?.total_points}
            </span>
            {!readOnly && (
              <Button variant="ghost" size="sm" onClick={startEditing}>
                <Edit2 className="h-4 w-4" />
              </Button>
            )}
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {rubric?.criteria.map((criterion) => {
            const score = scores[criterion.id];
            const percentage = score ? (score.points / criterion.max_points) * 100 : 0;

            return (
              <div
                key={criterion.id}
                className="p-4 border border-gray-200 dark:border-gray-700 rounded-lg"
              >
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <h4 className="font-medium text-gray-900 dark:text-white">
                      {criterion.name}
                    </h4>
                    {criterion.description && (
                      <p className="text-sm text-gray-500 dark:text-gray-400">
                        {criterion.description}
                      </p>
                    )}
                  </div>
                  <div className="text-right">
                    <span className="text-sm text-gray-500">
                      {criterion.max_points} pts
                    </span>
                  </div>
                </div>

                {/* Score input */}
                <div className="flex items-center gap-4">
                  <div className="flex-1">
                    <input
                      type="range"
                      min={0}
                      max={criterion.max_points}
                      value={score?.points || 0}
                      onChange={(e) => updateScore(criterion.id, Number(e.target.value), score?.comment)}
                      disabled={readOnly}
                      className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer dark:bg-gray-700"
                    />
                    <div className="flex justify-between text-xs text-gray-500 mt-1">
                      <span>0</span>
                      <span>{criterion.max_points}</span>
                    </div>
                  </div>
                  <div className="w-20 text-center">
                    <Input
                      type="number"
                      min={0}
                      max={criterion.max_points}
                      value={score?.points || 0}
                      onChange={(e) => updateScore(criterion.id, Number(e.target.value), score?.comment)}
                      disabled={readOnly}
                      className="text-center"
                    />
                  </div>
                </div>

                {/* Progress bar */}
                <div className="mt-2 h-2 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      percentage >= 80
                        ? 'bg-green-500'
                        : percentage >= 60
                          ? 'bg-yellow-500'
                          : percentage >= 40
                            ? 'bg-orange-500'
                            : 'bg-red-500'
                    }`}
                    style={{ width: `${percentage}%` }}
                  />
                </div>

                {/* Comment field */}
                {!readOnly && (
                  <div className="mt-3">
                    <Input
                      placeholder="Add comment for this criterion..."
                      value={score?.comment || ''}
                      onChange={(e) => updateScore(criterion.id, score?.points || 0, e.target.value)}
                      className="text-sm"
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Summary */}
        <div className="mt-6 p-4 bg-gray-50 dark:bg-gray-800 rounded-lg">
          <div className="flex items-center justify-between">
            <span className="font-medium text-gray-700 dark:text-gray-300">
              Total Score
            </span>
            <div className="flex items-center gap-2">
              {totalScore === rubric?.total_points && (
                <CheckCircle className="h-5 w-5 text-green-600" />
              )}
              <span className="text-2xl font-bold text-gray-900 dark:text-white">
                {totalScore} / {rubric?.total_points}
              </span>
              <span className="text-gray-500">
                ({((totalScore / (rubric?.total_points || 1)) * 100).toFixed(1)}%)
              </span>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default RubricGrading;
