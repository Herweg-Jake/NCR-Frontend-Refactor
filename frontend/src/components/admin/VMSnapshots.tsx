import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { adminService, VMSnapshot } from '@/services/api/admin';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/common/Card/Card';
import { Button } from '@/components/common/Button/Button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/common/Modal/Modal';
import {
  Camera,
  Plus,
  Trash2,
  RotateCcw,
  HardDrive,
  Clock,
  AlertCircle,
  CheckCircle,
  Loader2,
} from 'lucide-react';

interface VMSnapshotsProps {
  environmentId: number;
  vmName?: string;
  showTitle?: boolean;
}

interface SnapshotFormData {
  name: string;
  description: string;
}

const initialFormData: SnapshotFormData = {
  name: '',
  description: '',
};

// Format bytes to readable size
const formatBytes = (bytes?: number) => {
  if (!bytes) return 'Unknown';
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1) return `${gb.toFixed(2)} GB`;
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(2)} MB`;
};

// Get status badge styling
const getStatusStyles = (status: VMSnapshot['status']) => {
  switch (status) {
    case 'ready':
      return 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200';
    case 'creating':
    case 'restoring':
      return 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200';
    case 'deleting':
      return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200';
    case 'error':
      return 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200';
    default:
      return 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-200';
  }
};

export const VMSnapshots: React.FC<VMSnapshotsProps> = ({
  environmentId,
  vmName,
  showTitle = true,
}) => {
  const queryClient = useQueryClient();
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isRestoreModalOpen, setIsRestoreModalOpen] = useState(false);
  const [selectedSnapshot, setSelectedSnapshot] = useState<VMSnapshot | null>(null);
  const [formData, setFormData] = useState<SnapshotFormData>(initialFormData);

  // Fetch snapshots
  const { data: snapshots, isLoading } = useQuery({
    queryKey: ['vm-snapshots', environmentId],
    queryFn: () => adminService.getVMSnapshots(environmentId),
  });

  // Mutations
  const createMutation = useMutation({
    mutationFn: () => adminService.createVMSnapshot({
      environment_id: environmentId,
      name: formData.name,
      description: formData.description || undefined,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vm-snapshots'] });
      setIsCreateModalOpen(false);
      setFormData(initialFormData);
    },
  });

  const restoreMutation = useMutation({
    mutationFn: (snapshotId: number) => adminService.restoreVMSnapshot(snapshotId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vm-snapshots'] });
      setIsRestoreModalOpen(false);
      setSelectedSnapshot(null);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (snapshotId: number) => adminService.deleteVMSnapshot(snapshotId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vm-snapshots'] });
      setIsDeleteModalOpen(false);
      setSelectedSnapshot(null);
    },
  });

  // Handle create
  const handleCreate = () => {
    if (!formData.name.trim()) return;
    createMutation.mutate();
  };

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

  return (
    <Card>
      {showTitle && (
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <Camera className="h-5 w-5" />
            Snapshots {vmName && <span className="text-gray-500">- {vmName}</span>}
          </CardTitle>
          <Button variant="primary" size="sm" onClick={() => setIsCreateModalOpen(true)}>
            <Plus className="h-4 w-4 mr-1" />
            Create Snapshot
          </Button>
        </CardHeader>
      )}
      <CardContent className={showTitle ? '' : 'pt-4'}>
        {!showTitle && (
          <div className="flex justify-end mb-4">
            <Button variant="primary" size="sm" onClick={() => setIsCreateModalOpen(true)}>
              <Plus className="h-4 w-4 mr-1" />
              Create Snapshot
            </Button>
          </div>
        )}

        {!snapshots || snapshots.length === 0 ? (
          <div className="text-center py-8">
            <Camera className="h-10 w-10 mx-auto mb-2 text-gray-400" />
            <p className="text-gray-600 dark:text-gray-400">No snapshots available</p>
            <p className="text-sm text-gray-500 dark:text-gray-500 mt-1">
              Create a snapshot to save the current VM state
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {snapshots.map(snapshot => (
              <div
                key={snapshot.id}
                className="flex items-center justify-between p-4 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800"
              >
                <div className="flex items-center gap-4">
                  <div className="p-2 bg-purple-100 dark:bg-purple-900 rounded-full">
                    <HardDrive className="h-4 w-4 text-purple-600 dark:text-purple-400" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-gray-900 dark:text-white">
                        {snapshot.name}
                      </span>
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${getStatusStyles(snapshot.status)}`}>
                        {snapshot.status === 'creating' && <Loader2 className="h-3 w-3 mr-1 animate-spin" />}
                        {snapshot.status === 'restoring' && <Loader2 className="h-3 w-3 mr-1 animate-spin" />}
                        {snapshot.status.charAt(0).toUpperCase() + snapshot.status.slice(1)}
                      </span>
                    </div>
                    <div className="flex items-center gap-4 text-sm text-gray-500 dark:text-gray-400 mt-1">
                      <span className="flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {new Date(snapshot.created_date).toLocaleString()}
                      </span>
                      <span className="flex items-center gap-1">
                        <HardDrive className="h-3 w-3" />
                        {formatBytes(snapshot.size_bytes)}
                      </span>
                    </div>
                    {snapshot.description && (
                      <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                        {snapshot.description}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSelectedSnapshot(snapshot);
                      setIsRestoreModalOpen(true);
                    }}
                    disabled={snapshot.status !== 'ready'}
                    title="Restore to this snapshot"
                  >
                    <RotateCcw className="h-4 w-4 mr-1" />
                    Restore
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setSelectedSnapshot(snapshot);
                      setIsDeleteModalOpen(true);
                    }}
                    disabled={snapshot.status !== 'ready'}
                    className="text-red-600 hover:text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>

      {/* Create Snapshot Modal */}
      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => {
          setIsCreateModalOpen(false);
          setFormData(initialFormData);
        }}
        title="Create Snapshot"
      >
        <div className="space-y-4">
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Create a snapshot of the current VM state. You can restore to this point later.
          </p>

          <div>
            <Label htmlFor="name">Snapshot Name *</Label>
            <Input
              id="name"
              value={formData.name}
              onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
              placeholder="e.g., Before Lab 3"
            />
          </div>

          <div>
            <Label htmlFor="description">Description (optional)</Label>
            <textarea
              id="description"
              value={formData.description}
              onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
              rows={2}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 text-gray-900 dark:text-white"
              placeholder="Brief description of this snapshot"
            />
          </div>

          <div className="flex items-start gap-2 p-3 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg">
            <AlertCircle className="h-5 w-5 text-yellow-600 flex-shrink-0 mt-0.5" />
            <p className="text-sm text-yellow-800 dark:text-yellow-200">
              Creating a snapshot may briefly pause the VM. The VM should remain running during this process.
            </p>
          </div>

          {createMutation.isError && (
            <div className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-red-600" />
              <p className="text-sm text-red-700 dark:text-red-300">
                Failed to create snapshot. Please try again.
              </p>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-4 border-t border-gray-200 dark:border-gray-700">
            <Button
              variant="outline"
              onClick={() => {
                setIsCreateModalOpen(false);
                setFormData(initialFormData);
              }}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={handleCreate}
              isLoading={createMutation.isPending}
              disabled={!formData.name.trim()}
            >
              <Camera className="h-4 w-4 mr-1" />
              Create Snapshot
            </Button>
          </div>
        </div>
      </Modal>

      {/* Restore Confirmation Modal */}
      <Modal
        isOpen={isRestoreModalOpen}
        onClose={() => {
          setIsRestoreModalOpen(false);
          setSelectedSnapshot(null);
        }}
        title="Restore Snapshot"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <div className="p-2 bg-yellow-100 dark:bg-yellow-900 rounded-full">
              <RotateCcw className="h-5 w-5 text-yellow-600 dark:text-yellow-400" />
            </div>
            <div>
              <p className="text-gray-700 dark:text-gray-300">
                Restore the VM to snapshot{' '}
                <span className="font-semibold">{selectedSnapshot?.name}</span>?
              </p>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                Created: {selectedSnapshot && new Date(selectedSnapshot.created_date).toLocaleString()}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg">
            <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
            <p className="text-sm text-red-800 dark:text-red-200">
              <strong>Warning:</strong> All changes made after this snapshot will be lost. This action cannot be undone.
            </p>
          </div>

          {restoreMutation.isError && (
            <div className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg">
              <p className="text-sm text-red-700 dark:text-red-300">
                Failed to restore snapshot. Please try again.
              </p>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-4">
            <Button
              variant="outline"
              onClick={() => {
                setIsRestoreModalOpen(false);
                setSelectedSnapshot(null);
              }}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => selectedSnapshot && restoreMutation.mutate(selectedSnapshot.id)}
              isLoading={restoreMutation.isPending}
            >
              <RotateCcw className="h-4 w-4 mr-1" />
              Restore Snapshot
            </Button>
          </div>
        </div>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={isDeleteModalOpen}
        onClose={() => {
          setIsDeleteModalOpen(false);
          setSelectedSnapshot(null);
        }}
        title="Delete Snapshot"
      >
        <div className="space-y-4">
          <p className="text-gray-600 dark:text-gray-400">
            Are you sure you want to delete the snapshot{' '}
            <span className="font-semibold text-gray-900 dark:text-white">
              {selectedSnapshot?.name}
            </span>? This action cannot be undone.
          </p>

          {deleteMutation.isError && (
            <div className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg">
              <p className="text-sm text-red-700 dark:text-red-300">
                Failed to delete snapshot. Please try again.
              </p>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-4">
            <Button
              variant="outline"
              onClick={() => {
                setIsDeleteModalOpen(false);
                setSelectedSnapshot(null);
              }}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => selectedSnapshot && deleteMutation.mutate(selectedSnapshot.id)}
              isLoading={deleteMutation.isPending}
            >
              Delete Snapshot
            </Button>
          </div>
        </div>
      </Modal>
    </Card>
  );
};

export default VMSnapshots;
