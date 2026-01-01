import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { assignmentService, AssignmentCreate } from '@/services/api/assignments';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/common/Card/Card';
import { Button } from '@/components/common/Button/Button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Plus,
  Trash2,
  GripVertical,
  Save,
  Send,
  ArrowLeft,
  AlertCircle,
  Eye,
  Edit3,
  Calendar,
  CheckCircle,
  Clock,
  Upload,
  FileText,
  Image,
  FileCode,
  FileArchive,
  Paperclip,
  X,
  Download,
  ChevronUp,
  ChevronDown,
} from 'lucide-react';

interface TaskFormData {
  id?: number;
  title: string;
  description: string;
  points: number;
  is_required: boolean;
  order: number;
}

interface AttachmentFile {
  id: string;
  name: string;
  size: number;
  type: string;
  file?: File; // For new uploads
  url?: string; // For existing attachments
}

interface DragState {
  draggedIndex: number | null;
  dragOverIndex: number | null;
}

// Get appropriate icon for file type
const getFileIcon = (type: string) => {
  if (type.startsWith('image/')) return Image;
  if (type.includes('zip') || type.includes('tar') || type.includes('rar')) return FileArchive;
  if (type.includes('javascript') || type.includes('python') || type.includes('java') || type.includes('text/x-')) return FileCode;
  return FileText;
};

// Format file size for display
const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

interface FormData {
  title: string;
  description: string;
  instructions: string;
  due_date: string;
  max_points: number;
  allow_late_submission: boolean;
  late_penalty_percent: number;
  tasks: TaskFormData[];
}

const initialFormData: FormData = {
  title: '',
  description: '',
  instructions: '',
  due_date: '',
  max_points: 100,
  allow_late_submission: false,
  late_penalty_percent: 10,
  tasks: [],
};

export const AssignmentEditor: React.FC = () => {
  const { id, courseId } = useParams<{ id?: string; courseId?: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const isEditing = !!id;

  const [formData, setFormData] = useState<FormData>(initialFormData);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [showPreview, setShowPreview] = useState(false);
  const [attachments, setAttachments] = useState<AttachmentFile[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [taskDragState, setTaskDragState] = useState<DragState>({
    draggedIndex: null,
    dragOverIndex: null,
  });
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Handle file selection
  const handleFileSelect = useCallback((selectedFiles: FileList | null) => {
    if (!selectedFiles) return;

    const newFiles: AttachmentFile[] = Array.from(selectedFiles).map(file => ({
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      name: file.name,
      size: file.size,
      type: file.type,
      file,
    }));

    setAttachments(prev => [...prev, ...newFiles]);
  }, []);

  // Handle drag events
  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    handleFileSelect(e.dataTransfer.files);
  }, [handleFileSelect]);

  const removeAttachment = (id: string) => {
    setAttachments(prev => prev.filter(a => a.id !== id));
  };

  // Task drag and drop handlers
  const handleTaskDragStart = (e: React.DragEvent, index: number) => {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(index));
    setTaskDragState({ draggedIndex: index, dragOverIndex: null });
  };

  const handleTaskDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (taskDragState.dragOverIndex !== index) {
      setTaskDragState(prev => ({ ...prev, dragOverIndex: index }));
    }
  };

  const handleTaskDragEnd = () => {
    setTaskDragState({ draggedIndex: null, dragOverIndex: null });
  };

  const handleTaskDrop = (e: React.DragEvent, dropIndex: number) => {
    e.preventDefault();
    const dragIndex = taskDragState.draggedIndex;

    if (dragIndex === null || dragIndex === dropIndex) {
      setTaskDragState({ draggedIndex: null, dragOverIndex: null });
      return;
    }

    setFormData(prev => {
      const newTasks = [...prev.tasks];
      const [draggedTask] = newTasks.splice(dragIndex, 1);
      newTasks.splice(dropIndex, 0, draggedTask);

      // Update order values
      return {
        ...prev,
        tasks: newTasks.map((task, i) => ({ ...task, order: i })),
      };
    });

    setTaskDragState({ draggedIndex: null, dragOverIndex: null });
  };

  const moveTask = (fromIndex: number, direction: 'up' | 'down') => {
    const toIndex = direction === 'up' ? fromIndex - 1 : fromIndex + 1;
    if (toIndex < 0 || toIndex >= formData.tasks.length) return;

    setFormData(prev => {
      const newTasks = [...prev.tasks];
      [newTasks[fromIndex], newTasks[toIndex]] = [newTasks[toIndex], newTasks[fromIndex]];
      return {
        ...prev,
        tasks: newTasks.map((task, i) => ({ ...task, order: i })),
      };
    });
  };

  // Fetch existing assignment if editing
  const { data: existingAssignment, isLoading } = useQuery({
    queryKey: ['assignment', id],
    queryFn: () => assignmentService.getAssignment(Number(id)),
    enabled: isEditing,
  });

  // Load existing assignment data
  useEffect(() => {
    if (existingAssignment) {
      setFormData({
        title: existingAssignment.title,
        description: existingAssignment.description || '',
        instructions: existingAssignment.instructions || '',
        due_date: existingAssignment.due_date
          ? new Date(existingAssignment.due_date).toISOString().slice(0, 16)
          : '',
        max_points: existingAssignment.max_points,
        allow_late_submission: existingAssignment.allow_late_submission,
        late_penalty_percent: existingAssignment.late_penalty_percent,
        tasks: existingAssignment.tasks?.map((t, i) => ({
          id: t.id,
          title: t.title,
          description: t.description || '',
          points: t.points,
          is_required: t.is_required,
          order: i,
        })) || [],
      });
    }
  }, [existingAssignment]);

  // Create mutation
  const createMutation = useMutation({
    mutationFn: (data: AssignmentCreate) => assignmentService.createAssignment(data),
    onSuccess: (response) => {
      queryClient.invalidateQueries({ queryKey: ['assignments'] });
      navigate(`/assignments/${response.id}`);
    },
  });

  // Update mutation
  const updateMutation = useMutation({
    mutationFn: (data: Partial<AssignmentCreate>) =>
      assignmentService.updateAssignment(Number(id), data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['assignment', id] });
      navigate(`/assignments/${id}`);
    },
  });

  // Publish mutation
  const publishMutation = useMutation({
    mutationFn: () => assignmentService.publishAssignment(Number(id)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['assignment', id] });
    },
  });

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value, type } = e.target;
    const checked = (e.target as HTMLInputElement).checked;

    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : type === 'number' ? Number(value) : value,
    }));

    // Clear error when user types
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
  };

  const handleAddTask = () => {
    setFormData((prev) => ({
      ...prev,
      tasks: [
        ...prev.tasks,
        {
          title: '',
          description: '',
          points: 10,
          is_required: true,
          order: prev.tasks.length,
        },
      ],
    }));
  };

  const handleRemoveTask = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((_, i) => i !== index).map((t, i) => ({ ...t, order: i })),
    }));
  };

  const handleTaskChange = (
    index: number,
    field: keyof TaskFormData,
    value: string | number | boolean
  ) => {
    setFormData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((task, i) =>
        i === index ? { ...task, [field]: value } : task
      ),
    }));
  };

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!formData.title.trim()) {
      newErrors.title = 'Title is required';
    }

    if (!courseId && !existingAssignment?.course?.id) {
      newErrors.course = 'Course is required';
    }

    if (formData.max_points < 1) {
      newErrors.max_points = 'Max points must be at least 1';
    }

    if (formData.allow_late_submission && formData.late_penalty_percent < 0) {
      newErrors.late_penalty_percent = 'Late penalty cannot be negative';
    }

    // Validate tasks
    formData.tasks.forEach((task, index) => {
      if (!task.title.trim()) {
        newErrors[`task_${index}_title`] = 'Task title is required';
      }
      if (task.points < 0) {
        newErrors[`task_${index}_points`] = 'Points cannot be negative';
      }
    });

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSave = (publish = false) => {
    if (!validateForm()) return;

    const submitData: AssignmentCreate = {
      course_id: Number(courseId) || existingAssignment?.course?.id || 0,
      title: formData.title,
      description: formData.description || undefined,
      instructions: formData.instructions || undefined,
      due_date: formData.due_date || undefined,
      max_points: formData.max_points,
      allow_late_submission: formData.allow_late_submission,
      late_penalty_percent: formData.late_penalty_percent,
      tasks: formData.tasks.map((t) => ({
        id: t.id,
        title: t.title,
        description: t.description || undefined,
        points: t.points,
        is_required: t.is_required,
      })),
    };

    if (isEditing) {
      updateMutation.mutate(submitData, {
        onSuccess: () => {
          if (publish) {
            publishMutation.mutate();
          }
        },
      });
    } else {
      createMutation.mutate(submitData);
    }
  };

  const calculateTotalPoints = () => {
    return formData.tasks.reduce((sum, task) => sum + task.points, 0);
  };

  if (isLoading) {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
      {/* Header */}
      <div className="flex items-center gap-4 mb-8">
        <Button variant="ghost" size="sm" onClick={() => navigate(-1)}>
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back
        </Button>
        <div className="flex-1">
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
            {isEditing ? 'Edit Assignment' : 'Create Assignment'}
          </h1>
        </div>
        <Button
          variant={showPreview ? 'primary' : 'outline'}
          size="sm"
          onClick={() => setShowPreview(!showPreview)}
        >
          {showPreview ? (
            <>
              <Edit3 className="h-4 w-4 mr-2" />
              Edit
            </>
          ) : (
            <>
              <Eye className="h-4 w-4 mr-2" />
              Preview
            </>
          )}
        </Button>
      </div>

      {/* Preview Mode */}
      {showPreview ? (
        <div className="space-y-6">
          <Card>
            <CardContent className="p-6">
              {/* Preview Header */}
              <div className="flex items-center gap-2 mb-4 text-sm text-blue-600 dark:text-blue-400">
                <Eye className="h-4 w-4" />
                <span>Preview Mode - This is how students will see the assignment</span>
              </div>

              {/* Title and Description */}
              <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">
                {formData.title || 'Untitled Assignment'}
              </h2>
              {formData.description && (
                <p className="text-gray-600 dark:text-gray-400 mb-6">
                  {formData.description}
                </p>
              )}

              {/* Meta Info */}
              <div className="flex flex-wrap gap-4 mb-6 text-sm">
                <div className="flex items-center gap-2 text-gray-600 dark:text-gray-400">
                  <Calendar className="h-4 w-4" />
                  <span>
                    Due: {formData.due_date
                      ? new Date(formData.due_date).toLocaleString()
                      : 'No due date set'}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-gray-600 dark:text-gray-400">
                  <CheckCircle className="h-4 w-4" />
                  <span>{formData.max_points} points</span>
                </div>
                {formData.allow_late_submission && (
                  <div className="flex items-center gap-2 text-orange-600 dark:text-orange-400">
                    <Clock className="h-4 w-4" />
                    <span>Late submissions: -{formData.late_penalty_percent}%</span>
                  </div>
                )}
              </div>

              {/* Instructions */}
              {formData.instructions && (
                <div className="mb-6">
                  <h3 className="font-semibold text-gray-900 dark:text-white mb-2">
                    Instructions
                  </h3>
                  <div className="p-4 bg-gray-50 dark:bg-gray-800 rounded-lg whitespace-pre-wrap text-gray-700 dark:text-gray-300">
                    {formData.instructions}
                  </div>
                </div>
              )}

              {/* Attachments Preview */}
              {attachments.length > 0 && (
                <div className="mb-6">
                  <h3 className="font-semibold text-gray-900 dark:text-white mb-3 flex items-center gap-2">
                    <Paperclip className="h-4 w-4" />
                    Materials ({attachments.length})
                  </h3>
                  <div className="grid gap-2">
                    {attachments.map((attachment) => {
                      const FileIcon = getFileIcon(attachment.type);
                      return (
                        <div
                          key={attachment.id}
                          className="flex items-center gap-3 p-3 bg-gray-50 dark:bg-gray-800 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 cursor-pointer"
                        >
                          <FileIcon className="h-5 w-5 text-blue-500" />
                          <span className="flex-1 text-sm text-gray-900 dark:text-white">
                            {attachment.name}
                          </span>
                          <span className="text-xs text-gray-500">
                            {formatFileSize(attachment.size)}
                          </span>
                          <Download className="h-4 w-4 text-gray-400" />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Tasks Preview */}
              {formData.tasks.length > 0 && (
                <div>
                  <h3 className="font-semibold text-gray-900 dark:text-white mb-3">
                    Tasks ({formData.tasks.length})
                  </h3>
                  <div className="space-y-3">
                    {formData.tasks.map((task, index) => (
                      <div
                        key={index}
                        className="p-4 border border-gray-200 dark:border-gray-700 rounded-lg"
                      >
                        <div className="flex justify-between items-start mb-2">
                          <div className="flex items-center gap-2">
                            <span className="w-6 h-6 flex items-center justify-center bg-blue-100 dark:bg-blue-900 text-blue-600 dark:text-blue-400 rounded-full text-sm font-medium">
                              {index + 1}
                            </span>
                            <span className="font-medium text-gray-900 dark:text-white">
                              {task.title || 'Untitled Task'}
                            </span>
                            {task.is_required && (
                              <span className="text-xs px-2 py-0.5 bg-red-100 dark:bg-red-900 text-red-600 dark:text-red-400 rounded">
                                Required
                              </span>
                            )}
                          </div>
                          <span className="text-sm font-medium text-gray-600 dark:text-gray-400">
                            {task.points} pts
                          </span>
                        </div>
                        {task.description && (
                          <p className="text-sm text-gray-600 dark:text-gray-400 ml-8">
                            {task.description}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Empty State */}
              {!formData.title && formData.tasks.length === 0 && (
                <div className="text-center py-8 text-gray-500">
                  <Eye className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p>Start adding content to see the preview</p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Preview Actions */}
          <div className="flex justify-end gap-4">
            <Button variant="outline" onClick={() => setShowPreview(false)}>
              <Edit3 className="h-4 w-4 mr-2" />
              Back to Editing
            </Button>
            <Button
              variant="secondary"
              onClick={() => handleSave(false)}
              isLoading={createMutation.isPending || updateMutation.isPending}
            >
              <Save className="h-4 w-4 mr-2" />
              Save as Draft
            </Button>
          </div>
        </div>
      ) : (
      <div className="space-y-6">
        {/* Basic Information */}
        <Card>
          <CardHeader>
            <CardTitle>Basic Information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label htmlFor="title">Title *</Label>
              <Input
                id="title"
                name="title"
                value={formData.title}
                onChange={handleInputChange}
                placeholder="Enter assignment title"
                className={errors.title ? 'border-red-500' : ''}
              />
              {errors.title && (
                <p className="text-sm text-red-500 mt-1">{errors.title}</p>
              )}
            </div>

            <div>
              <Label htmlFor="description">Description</Label>
              <textarea
                id="description"
                name="description"
                value={formData.description}
                onChange={handleInputChange}
                placeholder="Brief description of the assignment"
                rows={3}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-800 dark:text-white"
              />
            </div>

            <div>
              <Label htmlFor="instructions">Instructions</Label>
              <textarea
                id="instructions"
                name="instructions"
                value={formData.instructions}
                onChange={handleInputChange}
                placeholder="Detailed instructions for completing the assignment"
                rows={6}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-800 dark:text-white"
              />
            </div>
          </CardContent>
        </Card>

        {/* Settings */}
        <Card>
          <CardHeader>
            <CardTitle>Settings</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="due_date">Due Date</Label>
                <Input
                  id="due_date"
                  name="due_date"
                  type="datetime-local"
                  value={formData.due_date}
                  onChange={handleInputChange}
                />
              </div>

              <div>
                <Label htmlFor="max_points">Max Points</Label>
                <Input
                  id="max_points"
                  name="max_points"
                  type="number"
                  min="1"
                  value={formData.max_points}
                  onChange={handleInputChange}
                  className={errors.max_points ? 'border-red-500' : ''}
                />
                {errors.max_points && (
                  <p className="text-sm text-red-500 mt-1">{errors.max_points}</p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-4">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  name="allow_late_submission"
                  checked={formData.allow_late_submission}
                  onChange={handleInputChange}
                  className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                />
                <span className="text-sm text-gray-700 dark:text-gray-300">
                  Allow late submissions
                </span>
              </label>

              {formData.allow_late_submission && (
                <div className="flex items-center gap-2">
                  <Label htmlFor="late_penalty_percent" className="whitespace-nowrap">
                    Late penalty:
                  </Label>
                  <Input
                    id="late_penalty_percent"
                    name="late_penalty_percent"
                    type="number"
                    min="0"
                    max="100"
                    value={formData.late_penalty_percent}
                    onChange={handleInputChange}
                    className="w-20"
                  />
                  <span className="text-sm text-gray-600 dark:text-gray-400">%</span>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Attachments */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <Paperclip className="h-5 w-5" />
                Attachments
              </CardTitle>
              <span className="text-sm text-gray-500">
                {attachments.length} file{attachments.length !== 1 ? 's' : ''}
              </span>
            </div>
          </CardHeader>
          <CardContent>
            {/* Drag and drop zone */}
            <div
              className={`border-2 border-dashed rounded-lg p-6 text-center transition-colors ${
                isDragging
                  ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20'
                  : 'border-gray-300 dark:border-gray-600'
              }`}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
            >
              <Upload className="h-8 w-8 mx-auto mb-3 text-gray-400" />
              <p className="text-gray-600 dark:text-gray-400 mb-2">
                Drag and drop files here, or{' '}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-blue-600 hover:text-blue-700 font-medium"
                >
                  browse
                </button>
              </p>
              <p className="text-xs text-gray-500">
                PDF, Word, images, or any other materials for students
              </p>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => handleFileSelect(e.target.files)}
              />
            </div>

            {/* Attachment list */}
            {attachments.length > 0 && (
              <div className="mt-4 space-y-2">
                {attachments.map((attachment) => {
                  const FileIcon = getFileIcon(attachment.type);
                  return (
                    <div
                      key={attachment.id}
                      className="flex items-center gap-3 p-3 bg-gray-50 dark:bg-gray-800 rounded-lg group"
                    >
                      <FileIcon className="h-5 w-5 text-gray-500 flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-900 dark:text-white truncate">
                          {attachment.name}
                        </p>
                        <p className="text-xs text-gray-500">
                          {formatFileSize(attachment.size)}
                        </p>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => removeAttachment(attachment.id)}
                        className="opacity-0 group-hover:opacity-100 text-red-600 hover:text-red-700"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Tasks */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Tasks</CardTitle>
              <div className="text-sm text-gray-600 dark:text-gray-400">
                Total: {calculateTotalPoints()} / {formData.max_points} points
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {formData.tasks.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                <p className="mb-4">No tasks added yet</p>
                <Button variant="outline" onClick={handleAddTask}>
                  <Plus className="h-4 w-4 mr-2" />
                  Add First Task
                </Button>
              </div>
            ) : (
              <>
                {formData.tasks.map((task, index) => (
                  <div
                    key={index}
                    draggable
                    onDragStart={(e) => handleTaskDragStart(e, index)}
                    onDragOver={(e) => handleTaskDragOver(e, index)}
                    onDragEnd={handleTaskDragEnd}
                    onDrop={(e) => handleTaskDrop(e, index)}
                    className={`p-4 border rounded-lg space-y-3 transition-all ${
                      taskDragState.draggedIndex === index
                        ? 'opacity-50 border-blue-500 bg-blue-50 dark:bg-blue-900/20'
                        : taskDragState.dragOverIndex === index && taskDragState.draggedIndex !== null
                        ? 'border-blue-400 border-2 bg-blue-50 dark:bg-blue-900/10'
                        : 'border-gray-200 dark:border-gray-700'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <GripVertical className="h-5 w-5 text-gray-400 cursor-grab hover:text-gray-600 dark:hover:text-gray-300" />
                      <span className="font-medium text-gray-700 dark:text-gray-300">
                        Task {index + 1}
                      </span>
                      <div className="flex-1" />
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => moveTask(index, 'up')}
                          disabled={index === 0}
                          className="text-gray-500 hover:text-gray-700 disabled:opacity-30"
                        >
                          <ChevronUp className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => moveTask(index, 'down')}
                          disabled={index === formData.tasks.length - 1}
                          className="text-gray-500 hover:text-gray-700 disabled:opacity-30"
                        >
                          <ChevronDown className="h-4 w-4" />
                        </Button>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleRemoveTask(index)}
                        className="text-red-600 hover:text-red-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="md:col-span-2">
                        <Label>Title *</Label>
                        <Input
                          value={task.title}
                          onChange={(e) => handleTaskChange(index, 'title', e.target.value)}
                          placeholder="Task title"
                          className={errors[`task_${index}_title`] ? 'border-red-500' : ''}
                        />
                        {errors[`task_${index}_title`] && (
                          <p className="text-sm text-red-500 mt-1">
                            {errors[`task_${index}_title`]}
                          </p>
                        )}
                      </div>
                      <div>
                        <Label>Points</Label>
                        <Input
                          type="number"
                          min="0"
                          value={task.points}
                          onChange={(e) =>
                            handleTaskChange(index, 'points', Number(e.target.value))
                          }
                        />
                      </div>
                    </div>

                    <div>
                      <Label>Description</Label>
                      <textarea
                        value={task.description}
                        onChange={(e) => handleTaskChange(index, 'description', e.target.value)}
                        placeholder="Task description"
                        rows={2}
                        className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-800 dark:text-white text-sm"
                      />
                    </div>

                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={task.is_required}
                        onChange={(e) =>
                          handleTaskChange(index, 'is_required', e.target.checked)
                        }
                        className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                      />
                      <span className="text-sm text-gray-700 dark:text-gray-300">
                        Required task
                      </span>
                    </label>
                  </div>
                ))}

                <Button variant="outline" onClick={handleAddTask} className="w-full">
                  <Plus className="h-4 w-4 mr-2" />
                  Add Task
                </Button>
              </>
            )}

            {calculateTotalPoints() !== formData.max_points && formData.tasks.length > 0 && (
              <div className="flex items-center gap-2 p-3 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg">
                <AlertCircle className="h-5 w-5 text-yellow-600" />
                <span className="text-sm text-yellow-800 dark:text-yellow-200">
                  Task points ({calculateTotalPoints()}) don't match max points (
                  {formData.max_points})
                </span>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Actions */}
        <div className="flex justify-end gap-4">
          <Button variant="outline" onClick={() => navigate(-1)}>
            Cancel
          </Button>
          <Button
            variant="secondary"
            onClick={() => handleSave(false)}
            isLoading={createMutation.isPending || updateMutation.isPending}
          >
            <Save className="h-4 w-4 mr-2" />
            Save as Draft
          </Button>
          {isEditing && !existingAssignment?.is_published && (
            <Button
              variant="primary"
              onClick={() => handleSave(true)}
              isLoading={createMutation.isPending || updateMutation.isPending || publishMutation.isPending}
            >
              <Send className="h-4 w-4 mr-2" />
              Save & Publish
            </Button>
          )}
        </div>
      </div>
      )}
    </div>
  );
};

export default AssignmentEditor;
