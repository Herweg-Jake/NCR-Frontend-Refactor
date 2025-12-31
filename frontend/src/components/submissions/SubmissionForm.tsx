import React, { useState, useRef, useCallback } from 'react';
import { useMutation } from '@tanstack/react-query';
import { assignmentService } from '@/services/api/assignments';
import { Button } from '@/components/common/Button/Button';
import { Modal } from '@/components/common/Modal/Modal';
import {
  Upload,
  X,
  Send,
  AlertTriangle,
  FileText,
  Image,
  FileCode,
  FileArchive,
  CheckCircle,
} from 'lucide-react';

interface SubmissionFormProps {
  assignmentId: number;
  allowLateSubmission: boolean;
  latePenaltyPercent: number;
  isOverdue: boolean;
  onSuccess: () => void;
  onCancel: () => void;
}

interface UploadedFile {
  id: string;
  file: File;
  preview?: string;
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

export const SubmissionForm: React.FC<SubmissionFormProps> = ({
  assignmentId,
  allowLateSubmission,
  latePenaltyPercent,
  isOverdue,
  onSuccess,
  onCancel,
}) => {
  const [textContent, setTextContent] = useState('');
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [submissionType, setSubmissionType] = useState<'text' | 'file'>('text');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const submitMutation = useMutation({
    mutationFn: async () => {
      // Build submission data based on type
      const submissionData = {
        type: submissionType,
        content: submissionType === 'text' ? textContent : undefined,
        files: submissionType === 'file' ? files.map(f => ({
          name: f.file.name,
          size: f.file.size,
          type: f.file.type,
          // In real implementation, files would be uploaded to storage first
          // and we'd include the storage URL here
        })) : undefined,
      };
      return assignmentService.submitAssignment(assignmentId, submissionData);
    },
    onSuccess: () => {
      setShowConfirmModal(false);
      onSuccess();
    },
  });

  // Handle file drop
  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);

    const droppedFiles = Array.from(e.dataTransfer.files);
    addFiles(droppedFiles);
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  // Add files to the list
  const addFiles = (newFiles: File[]) => {
    const uploadedFiles: UploadedFile[] = newFiles.map(file => ({
      id: `${file.name}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      file,
      preview: file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined,
    }));

    setFiles(prev => [...prev, ...uploadedFiles]);
    setSubmissionType('file');
  };

  // Remove a file from the list
  const removeFile = (id: string) => {
    setFiles(prev => {
      const updated = prev.filter(f => f.id !== id);
      // Clean up preview URLs
      const removed = prev.find(f => f.id === id);
      if (removed?.preview) {
        URL.revokeObjectURL(removed.preview);
      }
      return updated;
    });
  };

  // Handle file input change
  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      addFiles(Array.from(e.target.files));
    }
    // Reset input value to allow re-selecting same file
    e.target.value = '';
  };

  // Validate submission before showing confirmation
  const validateSubmission = (): boolean => {
    if (submissionType === 'text') {
      return textContent.trim().length > 0;
    }
    return files.length > 0;
  };

  const handleSubmitClick = () => {
    if (validateSubmission()) {
      setShowConfirmModal(true);
    }
  };

  const handleConfirmSubmit = () => {
    submitMutation.mutate();
  };

  return (
    <div className="space-y-6">
      {/* Late submission warning */}
      {isOverdue && allowLateSubmission && (
        <div className="flex items-center gap-2 p-3 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg">
          <AlertTriangle className="h-5 w-5 text-yellow-600 flex-shrink-0" />
          <span className="text-sm text-yellow-800 dark:text-yellow-200">
            This submission will be marked as late ({latePenaltyPercent}% penalty will be applied)
          </span>
        </div>
      )}

      {/* Submission type toggle */}
      <div className="flex gap-2 p-1 bg-gray-100 dark:bg-gray-800 rounded-lg w-fit">
        <button
          onClick={() => setSubmissionType('text')}
          className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
            submissionType === 'text'
              ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm'
              : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
          }`}
        >
          <FileText className="h-4 w-4 inline mr-2" />
          Text Submission
        </button>
        <button
          onClick={() => setSubmissionType('file')}
          className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
            submissionType === 'file'
              ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm'
              : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
          }`}
        >
          <Upload className="h-4 w-4 inline mr-2" />
          File Upload
        </button>
      </div>

      {/* Text submission */}
      {submissionType === 'text' && (
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            Your Response
          </label>
          <textarea
            value={textContent}
            onChange={(e) => setTextContent(e.target.value)}
            placeholder="Enter your submission response here..."
            rows={10}
            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-800 dark:text-white resize-y"
          />
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            {textContent.length} characters
          </p>
        </div>
      )}

      {/* File upload area */}
      {submissionType === 'file' && (
        <div>
          {/* Drag and drop zone */}
          <div
            onDrop={handleDrop}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors ${
              isDragging
                ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20'
                : 'border-gray-300 dark:border-gray-600 hover:border-blue-400 dark:hover:border-blue-500'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              onChange={handleFileInputChange}
              className="hidden"
            />
            <Upload className={`h-12 w-12 mx-auto mb-4 ${
              isDragging ? 'text-blue-500' : 'text-gray-400'
            }`} />
            <p className="text-gray-700 dark:text-gray-300 font-medium">
              {isDragging ? 'Drop files here' : 'Drag & drop files here'}
            </p>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
              or click to browse
            </p>
            <p className="text-xs text-gray-400 mt-2">
              Supports: PDF, ZIP, images, code files, and more
            </p>
          </div>

          {/* File list */}
          {files.length > 0 && (
            <div className="mt-4 space-y-2">
              <p className="text-sm font-medium text-gray-700 dark:text-gray-300">
                Files to submit ({files.length})
              </p>
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {files.map((uploadedFile) => {
                  const FileIcon = getFileIcon(uploadedFile.file.type);
                  return (
                    <div
                      key={uploadedFile.id}
                      className="flex items-center gap-3 p-3 bg-gray-50 dark:bg-gray-800 rounded-lg"
                    >
                      {uploadedFile.preview ? (
                        <img
                          src={uploadedFile.preview}
                          alt={uploadedFile.file.name}
                          className="w-10 h-10 object-cover rounded"
                        />
                      ) : (
                        <div className="w-10 h-10 flex items-center justify-center bg-gray-200 dark:bg-gray-700 rounded">
                          <FileIcon className="h-5 w-5 text-gray-500 dark:text-gray-400" />
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-900 dark:text-white truncate">
                          {uploadedFile.file.name}
                        </p>
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          {formatFileSize(uploadedFile.file.size)}
                        </p>
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          removeFile(uploadedFile.id);
                        }}
                        className="p-1 hover:bg-gray-200 dark:hover:bg-gray-700 rounded transition-colors"
                      >
                        <X className="h-4 w-4 text-gray-500 dark:text-gray-400" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Action buttons */}
      <div className="flex gap-3 pt-4 border-t border-gray-200 dark:border-gray-700">
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          variant="primary"
          onClick={handleSubmitClick}
          disabled={!validateSubmission()}
        >
          <Send className="h-4 w-4 mr-2" />
          Submit
        </Button>
      </div>

      {/* Confirmation modal */}
      <Modal
        isOpen={showConfirmModal}
        onClose={() => setShowConfirmModal(false)}
        title="Confirm Submission"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <div className="p-2 bg-blue-100 dark:bg-blue-900 rounded-full">
              <CheckCircle className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            </div>
            <div>
              <p className="text-gray-700 dark:text-gray-300">
                Are you sure you want to submit this assignment?
              </p>
              {submissionType === 'text' && (
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                  Your text response ({textContent.length} characters) will be submitted.
                </p>
              )}
              {submissionType === 'file' && (
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                  {files.length} file{files.length !== 1 ? 's' : ''} will be uploaded.
                </p>
              )}
            </div>
          </div>

          {isOverdue && allowLateSubmission && (
            <div className="flex items-center gap-2 p-3 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg">
              <AlertTriangle className="h-5 w-5 text-yellow-600 flex-shrink-0" />
              <span className="text-sm text-yellow-800 dark:text-yellow-200">
                Late submission penalty: {latePenaltyPercent}%
              </span>
            </div>
          )}

          {submitMutation.isError && (
            <div className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg">
              <p className="text-sm text-red-700 dark:text-red-300">
                Submission failed. Please try again.
              </p>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-4">
            <Button
              variant="outline"
              onClick={() => setShowConfirmModal(false)}
              disabled={submitMutation.isPending}
            >
              Go Back
            </Button>
            <Button
              variant="primary"
              onClick={handleConfirmSubmit}
              isLoading={submitMutation.isPending}
            >
              Confirm Submission
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default SubmissionForm;
