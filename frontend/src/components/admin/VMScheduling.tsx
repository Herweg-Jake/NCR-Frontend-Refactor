import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { adminService, VMSchedule } from '@/services/api/admin';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/common/Card/Card';
import { Button } from '@/components/common/Button/Button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/common/Modal/Modal';
import {
  Clock,
  Plus,
  Trash2,
  Play,
  Square,
  Calendar,
  AlertCircle,
  CheckCircle,
  XCircle,
} from 'lucide-react';

interface VMSchedulingProps {
  courseId?: number;
  environmentId?: number;
  showTitle?: boolean;
}

const DAYS = [
  { key: 'mon', label: 'Mon' },
  { key: 'tue', label: 'Tue' },
  { key: 'wed', label: 'Wed' },
  { key: 'thu', label: 'Thu' },
  { key: 'fri', label: 'Fri' },
  { key: 'sat', label: 'Sat' },
  { key: 'sun', label: 'Sun' },
];

interface ScheduleFormData {
  schedule_type: 'start' | 'stop';
  time: string;
  days: string[];
  is_active: boolean;
}

const initialFormData: ScheduleFormData = {
  schedule_type: 'start',
  time: '08:00',
  days: ['mon', 'tue', 'wed', 'thu', 'fri'],
  is_active: true,
};

export const VMScheduling: React.FC<VMSchedulingProps> = ({
  courseId,
  environmentId,
  showTitle = true,
}) => {
  const queryClient = useQueryClient();
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [selectedSchedule, setSelectedSchedule] = useState<VMSchedule | null>(null);
  const [formData, setFormData] = useState<ScheduleFormData>(initialFormData);

  // Fetch schedules
  const { data: schedules, isLoading } = useQuery({
    queryKey: ['vm-schedules', courseId],
    queryFn: () => adminService.getVMSchedules(courseId),
  });

  // Mutations
  const createMutation = useMutation({
    mutationFn: (data: ScheduleFormData) => adminService.createVMSchedule({
      ...data,
      environment_id: environmentId || 0,
      course_id: courseId,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vm-schedules'] });
      setIsCreateModalOpen(false);
      setFormData(initialFormData);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: Partial<VMSchedule> }) =>
      adminService.updateVMSchedule(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vm-schedules'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => adminService.deleteVMSchedule(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vm-schedules'] });
      setIsDeleteModalOpen(false);
      setSelectedSchedule(null);
    },
  });

  // Toggle day selection
  const toggleDay = (day: string) => {
    setFormData(prev => ({
      ...prev,
      days: prev.days.includes(day)
        ? prev.days.filter(d => d !== day)
        : [...prev.days, day],
    }));
  };

  // Toggle schedule active status
  const toggleActive = (schedule: VMSchedule) => {
    updateMutation.mutate({
      id: schedule.id,
      data: { is_active: !schedule.is_active },
    });
  };

  // Handle create
  const handleCreate = () => {
    if (formData.days.length === 0) return;
    createMutation.mutate(formData);
  };

  // Format days for display
  const formatDays = (days: string[]) => {
    if (days.length === 7) return 'Every day';
    if (days.length === 5 && !days.includes('sat') && !days.includes('sun')) return 'Weekdays';
    if (days.length === 2 && days.includes('sat') && days.includes('sun')) return 'Weekends';
    return days.map(d => d.charAt(0).toUpperCase() + d.slice(1)).join(', ');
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
            <Clock className="h-5 w-5" />
            VM Schedules
          </CardTitle>
          <Button variant="primary" size="sm" onClick={() => setIsCreateModalOpen(true)}>
            <Plus className="h-4 w-4 mr-1" />
            Add Schedule
          </Button>
        </CardHeader>
      )}
      <CardContent className={showTitle ? '' : 'pt-4'}>
        {!showTitle && (
          <div className="flex justify-end mb-4">
            <Button variant="primary" size="sm" onClick={() => setIsCreateModalOpen(true)}>
              <Plus className="h-4 w-4 mr-1" />
              Add Schedule
            </Button>
          </div>
        )}

        {!schedules || schedules.length === 0 ? (
          <div className="text-center py-8">
            <Calendar className="h-10 w-10 mx-auto mb-2 text-gray-400" />
            <p className="text-gray-600 dark:text-gray-400">No schedules configured</p>
            <p className="text-sm text-gray-500 dark:text-gray-500 mt-1">
              Create a schedule to automatically start or stop VMs
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {schedules.map(schedule => (
              <div
                key={schedule.id}
                className={`flex items-center justify-between p-4 rounded-lg border ${
                  schedule.is_active
                    ? 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700'
                    : 'bg-gray-50 dark:bg-gray-900 border-gray-100 dark:border-gray-800 opacity-60'
                }`}
              >
                <div className="flex items-center gap-4">
                  <div className={`p-2 rounded-full ${
                    schedule.schedule_type === 'start'
                      ? 'bg-green-100 dark:bg-green-900'
                      : 'bg-red-100 dark:bg-red-900'
                  }`}>
                    {schedule.schedule_type === 'start' ? (
                      <Play className="h-4 w-4 text-green-600 dark:text-green-400" />
                    ) : (
                      <Square className="h-4 w-4 text-red-600 dark:text-red-400" />
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-gray-900 dark:text-white">
                        {schedule.schedule_type === 'start' ? 'Auto Start' : 'Auto Stop'}
                      </span>
                      <span className="text-lg font-mono text-blue-600 dark:text-blue-400">
                        {schedule.time}
                      </span>
                    </div>
                    <p className="text-sm text-gray-500 dark:text-gray-400">
                      {formatDays(schedule.days)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => toggleActive(schedule)}
                    className={`p-1.5 rounded-full transition-colors ${
                      schedule.is_active
                        ? 'bg-green-100 text-green-600 hover:bg-green-200'
                        : 'bg-gray-100 text-gray-400 hover:bg-gray-200'
                    }`}
                    title={schedule.is_active ? 'Disable schedule' : 'Enable schedule'}
                  >
                    {schedule.is_active ? (
                      <CheckCircle className="h-4 w-4" />
                    ) : (
                      <XCircle className="h-4 w-4" />
                    )}
                  </button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setSelectedSchedule(schedule);
                      setIsDeleteModalOpen(true);
                    }}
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

      {/* Create Schedule Modal */}
      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => {
          setIsCreateModalOpen(false);
          setFormData(initialFormData);
        }}
        title="Create VM Schedule"
      >
        <div className="space-y-4">
          <div>
            <Label>Action Type</Label>
            <div className="flex gap-2 mt-2">
              <button
                onClick={() => setFormData(prev => ({ ...prev, schedule_type: 'start' }))}
                className={`flex-1 flex items-center justify-center gap-2 p-3 rounded-lg border-2 transition-colors ${
                  formData.schedule_type === 'start'
                    ? 'border-green-500 bg-green-50 dark:bg-green-900/20'
                    : 'border-gray-200 dark:border-gray-700 hover:border-green-300'
                }`}
              >
                <Play className="h-5 w-5 text-green-600" />
                <span className="font-medium">Start VMs</span>
              </button>
              <button
                onClick={() => setFormData(prev => ({ ...prev, schedule_type: 'stop' }))}
                className={`flex-1 flex items-center justify-center gap-2 p-3 rounded-lg border-2 transition-colors ${
                  formData.schedule_type === 'stop'
                    ? 'border-red-500 bg-red-50 dark:bg-red-900/20'
                    : 'border-gray-200 dark:border-gray-700 hover:border-red-300'
                }`}
              >
                <Square className="h-5 w-5 text-red-600" />
                <span className="font-medium">Stop VMs</span>
              </button>
            </div>
          </div>

          <div>
            <Label htmlFor="time">Time</Label>
            <Input
              id="time"
              type="time"
              value={formData.time}
              onChange={(e) => setFormData(prev => ({ ...prev, time: e.target.value }))}
              className="font-mono"
            />
          </div>

          <div>
            <Label>Days of Week</Label>
            <div className="flex flex-wrap gap-2 mt-2">
              {DAYS.map(day => (
                <button
                  key={day.key}
                  onClick={() => toggleDay(day.key)}
                  className={`px-3 py-2 rounded-lg font-medium text-sm transition-colors ${
                    formData.days.includes(day.key)
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-200'
                  }`}
                >
                  {day.label}
                </button>
              ))}
            </div>
            <div className="flex gap-2 mt-2">
              <button
                onClick={() => setFormData(prev => ({ ...prev, days: ['mon', 'tue', 'wed', 'thu', 'fri'] }))}
                className="text-xs text-blue-600 hover:underline"
              >
                Weekdays
              </button>
              <button
                onClick={() => setFormData(prev => ({ ...prev, days: ['sat', 'sun'] }))}
                className="text-xs text-blue-600 hover:underline"
              >
                Weekends
              </button>
              <button
                onClick={() => setFormData(prev => ({ ...prev, days: DAYS.map(d => d.key) }))}
                className="text-xs text-blue-600 hover:underline"
              >
                Every day
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              id="is_active"
              type="checkbox"
              checked={formData.is_active}
              onChange={(e) => setFormData(prev => ({ ...prev, is_active: e.target.checked }))}
              className="h-4 w-4 rounded border-gray-300 text-blue-600"
            />
            <Label htmlFor="is_active" className="mb-0">Enable schedule immediately</Label>
          </div>

          {createMutation.isError && (
            <div className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-red-600" />
              <p className="text-sm text-red-700 dark:text-red-300">
                Failed to create schedule. Please try again.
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
              disabled={formData.days.length === 0}
            >
              Create Schedule
            </Button>
          </div>
        </div>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={isDeleteModalOpen}
        onClose={() => {
          setIsDeleteModalOpen(false);
          setSelectedSchedule(null);
        }}
        title="Delete Schedule"
      >
        <div className="space-y-4">
          <p className="text-gray-600 dark:text-gray-400">
            Are you sure you want to delete this{' '}
            <span className="font-semibold text-gray-900 dark:text-white">
              {selectedSchedule?.schedule_type === 'start' ? 'auto-start' : 'auto-stop'}
            </span>{' '}
            schedule at{' '}
            <span className="font-mono font-semibold">{selectedSchedule?.time}</span>?
          </p>

          <div className="flex justify-end gap-2 pt-4">
            <Button
              variant="outline"
              onClick={() => {
                setIsDeleteModalOpen(false);
                setSelectedSchedule(null);
              }}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => selectedSchedule && deleteMutation.mutate(selectedSchedule.id)}
              isLoading={deleteMutation.isPending}
            >
              Delete Schedule
            </Button>
          </div>
        </div>
      </Modal>
    </Card>
  );
};

export default VMScheduling;
