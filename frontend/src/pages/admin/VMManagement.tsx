import React, { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { instructorService } from '@/services/api/instructor';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/common/Card/Card';
import { Button } from '@/components/common/Button/Button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/common/Modal/Modal';
import { VMScheduling } from '@/components/admin/VMScheduling';
import { VMSnapshots } from '@/components/admin/VMSnapshots';
import {
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
} from 'recharts';
import {
  Server,
  Search,
  Play,
  Square,
  RefreshCw,
  CheckSquare,
  XSquare,
  AlertCircle,
  Activity,
  Clock,
  Users,
  BarChart3,
  Calendar,
  Camera,
} from 'lucide-react';
import { VMStatus } from '@/types/vm';
import { StudentEnvironment } from '@/types/instructor';

type StatusFilter = 'all' | 'running' | 'stopped' | 'error';

interface VMWithContext extends StudentEnvironment {
  studentId: number;
  studentName: string;
  studentUsername: string;
  courseId: number;
  courseName: string;
}

export const VMManagement: React.FC = () => {
  const queryClient = useQueryClient();

  // State
  const [selectedCourseId, setSelectedCourseId] = useState<number | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [selectedVMs, setSelectedVMs] = useState<Set<number>>(new Set());
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkAction, setBulkAction] = useState<'start' | 'stop' | null>(null);
  const [showStatsModal, setShowStatsModal] = useState(false);
  const [selectedVM, setSelectedVM] = useState<VMWithContext | null>(null);
  const [statsModalTab, setStatsModalTab] = useState<'stats' | 'schedule' | 'snapshots'>('stats');

  // Fetch courses
  const { data: courses, isLoading: coursesLoading } = useQuery({
    queryKey: ['instructor-courses'],
    queryFn: () => instructorService.getCourses(),
  });

  // Fetch students for selected course
  const { data: courseStudents, isLoading: studentsLoading } = useQuery({
    queryKey: ['course-students', selectedCourseId],
    queryFn: () => instructorService.getCourseStudents(selectedCourseId!),
    enabled: !!selectedCourseId,
  });

  // Fetch course stats
  const { data: courseStats } = useQuery({
    queryKey: ['course-stats', selectedCourseId],
    queryFn: () => instructorService.getCourseStats(selectedCourseId!),
    enabled: !!selectedCourseId,
  });

  // Mutations
  const controlVMMutation = useMutation({
    mutationFn: ({ envId, action }: { envId: number; action: 'start' | 'stop' | 'restart' }) =>
      instructorService.controlVM(envId, action),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['course-students', selectedCourseId] });
      queryClient.invalidateQueries({ queryKey: ['course-stats', selectedCourseId] });
    },
  });

  const batchControlMutation = useMutation({
    mutationFn: ({ courseId, action }: { courseId: number; action: 'start_all' | 'stop_all' }) =>
      instructorService.batchControlVMs(courseId, action),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['course-students', selectedCourseId] });
      queryClient.invalidateQueries({ queryKey: ['course-stats', selectedCourseId] });
      queryClient.invalidateQueries({ queryKey: ['instructor-courses'] });
      setSelectedVMs(new Set());
      setShowBulkModal(false);
    },
  });

  // Flatten VMs with context
  const allVMs = useMemo((): VMWithContext[] => {
    if (!courseStudents) return [];

    const vms: VMWithContext[] = [];
    courseStudents.students.forEach((student) => {
      student.environments.forEach((env) => {
        vms.push({
          ...env,
          studentId: student.id,
          studentName: student.name,
          studentUsername: student.username,
          courseId: courseStudents.course.id,
          courseName: courseStudents.course.name,
        });
      });
    });

    return vms;
  }, [courseStudents]);

  // Filter VMs
  const filteredVMs = useMemo(() => {
    return allVMs.filter((vm) => {
      const searchLower = searchTerm.toLowerCase();
      const matchesSearch =
        vm.name.toLowerCase().includes(searchLower) ||
        vm.studentName.toLowerCase().includes(searchLower) ||
        vm.studentUsername.toLowerCase().includes(searchLower);

      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'error' && vm.status === 'error') ||
        vm.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [allVMs, searchTerm, statusFilter]);

  // Calculate statistics
  const stats = useMemo(() => {
    const total = allVMs.length;
    const running = allVMs.filter((vm) => vm.status === 'running').length;
    const stopped = allVMs.filter((vm) => vm.status === 'stopped').length;
    const errors = allVMs.filter((vm) => vm.status === 'error').length;
    const totalUptime = allVMs.reduce((sum, vm) => sum + (vm.uptime_metrics?.uptime_hours || 0), 0);

    return { total, running, stopped, errors, totalUptime };
  }, [allVMs]);

  // Toggle VM selection
  const toggleVMSelection = (vmId: number) => {
    const newSelection = new Set(selectedVMs);
    if (newSelection.has(vmId)) {
      newSelection.delete(vmId);
    } else {
      newSelection.add(vmId);
    }
    setSelectedVMs(newSelection);
  };

  // Select all visible VMs
  const selectAllVisible = () => {
    const newSelection = new Set(filteredVMs.map((vm) => vm.id));
    setSelectedVMs(newSelection);
  };

  // Clear selection
  const clearSelection = () => {
    setSelectedVMs(new Set());
  };

  // Handle bulk action
  const handleBulkAction = (action: 'start' | 'stop') => {
    setBulkAction(action);
    setShowBulkModal(true);
  };

  // Execute bulk action
  const executeBulkAction = () => {
    if (!selectedCourseId || !bulkAction) return;

    // For selected VMs, control each one
    if (selectedVMs.size > 0 && selectedVMs.size < allVMs.length) {
      // Control individual VMs
      selectedVMs.forEach((vmId) => {
        controlVMMutation.mutate({ envId: vmId, action: bulkAction });
      });
      setSelectedVMs(new Set());
      setShowBulkModal(false);
    } else {
      // Use batch control for all VMs
      batchControlMutation.mutate({
        courseId: selectedCourseId,
        action: bulkAction === 'start' ? 'start_all' : 'stop_all',
      });
    }
  };

  // Get status badge color
  const getStatusColor = (status: VMStatus) => {
    switch (status) {
      case 'running':
        return 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200';
      case 'stopped':
        return 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300';
      case 'error':
        return 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200';
      default:
        return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200';
    }
  };

  // Generate usage chart data
  const usageChartData = useMemo(() => {
    const statusCounts = courseStats?.stats.environment_status || {};
    return Object.entries(statusCounts).map(([status, count]) => ({
      name: status.charAt(0).toUpperCase() + status.slice(1),
      count,
      fill:
        status === 'running'
          ? '#22c55e'
          : status === 'stopped'
            ? '#6b7280'
            : status === 'error'
              ? '#ef4444'
              : '#eab308',
    }));
  }, [courseStats]);

  // Generate student usage data
  const studentUsageData = useMemo(() => {
    if (!courseStudents) return [];

    return courseStudents.students
      .map((student) => ({
        name: student.username,
        hours: student.environments.reduce(
          (sum, env) => sum + (env.uptime_metrics?.uptime_hours || 0),
          0
        ),
        vms: student.environments.length,
      }))
      .sort((a, b) => b.hours - a.hours)
      .slice(0, 10);
  }, [courseStudents]);

  if (coursesLoading) {
    return (
      <div className="flex justify-center items-center min-h-[400px]">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">VM Management</h1>
          <p className="text-gray-600 dark:text-gray-400">
            Monitor and control virtual machines across courses
          </p>
        </div>
      </div>

      {/* Course Selection */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Server className="h-5 w-5" />
            Select Course
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {courses?.map((course) => (
              <button
                key={course.id}
                onClick={() => setSelectedCourseId(course.id)}
                className={`p-4 rounded-lg border-2 text-left transition-colors ${
                  selectedCourseId === course.id
                    ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20'
                    : 'border-gray-200 dark:border-gray-700 hover:border-blue-300'
                }`}
              >
                <p className="font-medium text-gray-900 dark:text-white">{course.name}</p>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  {course.semester} {course.year}
                </p>
                <div className="flex gap-4 mt-2 text-sm">
                  <span className="flex items-center gap-1">
                    <Users className="h-4 w-4" />
                    {course.student_count} students
                  </span>
                  <span className="flex items-center gap-1 text-green-600">
                    <Activity className="h-4 w-4" />
                    {course.running_vm_count} running
                  </span>
                </div>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {selectedCourseId && (
        <>
          {/* Statistics */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <Card>
              <CardContent className="p-4 text-center">
                <Server className="h-6 w-6 mx-auto mb-2 text-blue-600" />
                <p className="text-2xl font-bold text-gray-900 dark:text-white">{stats.total}</p>
                <p className="text-sm text-gray-600 dark:text-gray-400">Total VMs</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4 text-center">
                <Play className="h-6 w-6 mx-auto mb-2 text-green-600" />
                <p className="text-2xl font-bold text-green-600">{stats.running}</p>
                <p className="text-sm text-gray-600 dark:text-gray-400">Running</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4 text-center">
                <Square className="h-6 w-6 mx-auto mb-2 text-gray-600" />
                <p className="text-2xl font-bold text-gray-600">{stats.stopped}</p>
                <p className="text-sm text-gray-600 dark:text-gray-400">Stopped</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4 text-center">
                <AlertCircle className="h-6 w-6 mx-auto mb-2 text-red-600" />
                <p className="text-2xl font-bold text-red-600">{stats.errors}</p>
                <p className="text-sm text-gray-600 dark:text-gray-400">Errors</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4 text-center">
                <Clock className="h-6 w-6 mx-auto mb-2 text-purple-600" />
                <p className="text-2xl font-bold text-purple-600">{stats.totalUptime.toFixed(0)}h</p>
                <p className="text-sm text-gray-600 dark:text-gray-400">Total Uptime</p>
              </CardContent>
            </Card>
          </div>

          {/* Usage Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Status Distribution */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <BarChart3 className="h-5 w-5" />
                  VM Status Distribution
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={usageChartData}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="name" />
                      <YAxis />
                      <Tooltip />
                      <Bar dataKey="count" name="Count">
                        {usageChartData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.fill} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            {/* Top Students by Usage */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Users className="h-5 w-5" />
                  Top Students by Usage (Hours)
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={studentUsageData} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis type="number" />
                      <YAxis dataKey="name" type="category" width={80} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="hours" fill="#3b82f6" name="Hours" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Filters and Bulk Actions */}
          <div className="flex flex-wrap gap-4 items-center">
            <div className="flex-1 min-w-[250px]">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input
                  placeholder="Search by VM name or student..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>

            <div className="flex gap-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 text-gray-900 dark:text-white"
              >
                <option value="all">All Status</option>
                <option value="running">Running</option>
                <option value="stopped">Stopped</option>
                <option value="error">Error</option>
              </select>
            </div>

            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={selectAllVisible}>
                <CheckSquare className="h-4 w-4 mr-1" />
                Select All
              </Button>
              {selectedVMs.size > 0 && (
                <>
                  <Button variant="outline" size="sm" onClick={clearSelection}>
                    <XSquare className="h-4 w-4 mr-1" />
                    Clear ({selectedVMs.size})
                  </Button>
                  <Button
                    variant="success"
                    size="sm"
                    onClick={() => handleBulkAction('start')}
                  >
                    <Play className="h-4 w-4 mr-1" />
                    Start Selected
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => handleBulkAction('stop')}
                  >
                    <Square className="h-4 w-4 mr-1" />
                    Stop Selected
                  </Button>
                </>
              )}
            </div>
          </div>

          {/* VM List */}
          <Card>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50 dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
                    <tr>
                      <th className="px-4 py-3 text-left w-12">
                        <input
                          type="checkbox"
                          checked={selectedVMs.size === filteredVMs.length && filteredVMs.length > 0}
                          onChange={(e) => (e.target.checked ? selectAllVisible() : clearSelection())}
                          className="rounded border-gray-300"
                        />
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                        VM
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                        Student
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                        Status
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                        IP Address
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                        Uptime
                      </th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                    {studentsLoading ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-8 text-center">
                          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
                        </td>
                      </tr>
                    ) : filteredVMs.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-8 text-center">
                          <AlertCircle className="h-8 w-8 mx-auto mb-2 text-gray-400" />
                          <p className="text-gray-600 dark:text-gray-400">No VMs found</p>
                        </td>
                      </tr>
                    ) : (
                      filteredVMs.map((vm) => (
                        <tr key={vm.id} className="hover:bg-gray-50 dark:hover:bg-gray-800">
                          <td className="px-4 py-4">
                            <input
                              type="checkbox"
                              checked={selectedVMs.has(vm.id)}
                              onChange={() => toggleVMSelection(vm.id)}
                              className="rounded border-gray-300"
                            />
                          </td>
                          <td className="px-4 py-4">
                            <div className="flex items-center gap-3">
                              <Server className="h-5 w-5 text-blue-600" />
                              <div>
                                <p className="font-medium text-gray-900 dark:text-white">{vm.name}</p>
                                <p className="text-sm text-gray-500">VMID: {vm.vmid}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-4">
                            <p className="text-gray-900 dark:text-white">{vm.studentName}</p>
                            <p className="text-sm text-gray-500">@{vm.studentUsername}</p>
                          </td>
                          <td className="px-4 py-4">
                            <span
                              className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(vm.status)}`}
                            >
                              {vm.status.charAt(0).toUpperCase() + vm.status.slice(1)}
                            </span>
                          </td>
                          <td className="px-4 py-4 text-gray-600 dark:text-gray-400">
                            {vm.ip_address || 'N/A'}
                          </td>
                          <td className="px-4 py-4 text-gray-600 dark:text-gray-400">
                            {vm.uptime_metrics?.uptime_hours.toFixed(1) || 0}h
                          </td>
                          <td className="px-4 py-4">
                            <div className="flex justify-end gap-2">
                              {vm.status === 'stopped' ? (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => controlVMMutation.mutate({ envId: vm.id, action: 'start' })}
                                  disabled={controlVMMutation.isPending}
                                >
                                  <Play className="h-4 w-4 text-green-600" />
                                </Button>
                              ) : vm.status === 'running' ? (
                                <>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => controlVMMutation.mutate({ envId: vm.id, action: 'stop' })}
                                    disabled={controlVMMutation.isPending}
                                  >
                                    <Square className="h-4 w-4 text-red-600" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => controlVMMutation.mutate({ envId: vm.id, action: 'restart' })}
                                    disabled={controlVMMutation.isPending}
                                  >
                                    <RefreshCw className="h-4 w-4 text-yellow-600" />
                                  </Button>
                                </>
                              ) : null}
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  setSelectedVM(vm);
                                  setShowStatsModal(true);
                                }}
                              >
                                <BarChart3 className="h-4 w-4" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          <p className="text-sm text-gray-600 dark:text-gray-400">
            Showing {filteredVMs.length} of {allVMs.length} VMs
          </p>
        </>
      )}

      {/* Bulk Action Confirmation Modal */}
      <Modal
        isOpen={showBulkModal}
        onClose={() => setShowBulkModal(false)}
        title={`${bulkAction === 'start' ? 'Start' : 'Stop'} VMs`}
      >
        <div className="space-y-4">
          <p className="text-gray-600 dark:text-gray-400">
            Are you sure you want to {bulkAction}{' '}
            <span className="font-semibold text-gray-900 dark:text-white">
              {selectedVMs.size > 0 ? selectedVMs.size : 'all'}
            </span>{' '}
            VM(s)?
          </p>

          <div className="flex justify-end gap-2 pt-4">
            <Button variant="outline" onClick={() => setShowBulkModal(false)}>
              Cancel
            </Button>
            <Button
              variant={bulkAction === 'start' ? 'success' : 'danger'}
              onClick={executeBulkAction}
              isLoading={batchControlMutation.isPending || controlVMMutation.isPending}
            >
              {bulkAction === 'start' ? 'Start VMs' : 'Stop VMs'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* VM Stats Modal */}
      <Modal
        isOpen={showStatsModal}
        onClose={() => {
          setShowStatsModal(false);
          setSelectedVM(null);
          setStatsModalTab('stats');
        }}
        title={`VM Details: ${selectedVM?.name || ''}`}
      >
        {selectedVM && (
          <div className="space-y-4 min-w-[500px]">
            {/* Tab Navigation */}
            <div className="flex gap-1 p-1 bg-gray-100 dark:bg-gray-800 rounded-lg">
              <button
                onClick={() => setStatsModalTab('stats')}
                className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                  statsModalTab === 'stats'
                    ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm'
                    : 'text-gray-600 dark:text-gray-400 hover:text-gray-900'
                }`}
              >
                <BarChart3 className="h-4 w-4" />
                Statistics
              </button>
              <button
                onClick={() => setStatsModalTab('schedule')}
                className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                  statsModalTab === 'schedule'
                    ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm'
                    : 'text-gray-600 dark:text-gray-400 hover:text-gray-900'
                }`}
              >
                <Calendar className="h-4 w-4" />
                Schedule
              </button>
              <button
                onClick={() => setStatsModalTab('snapshots')}
                className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                  statsModalTab === 'snapshots'
                    ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm'
                    : 'text-gray-600 dark:text-gray-400 hover:text-gray-900'
                }`}
              >
                <Camera className="h-4 w-4" />
                Snapshots
              </button>
            </div>

            {/* Statistics Tab */}
            {statsModalTab === 'stats' && (
              <div className="space-y-6">
                {/* VM Info */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-sm text-gray-500">Student</p>
                    <p className="font-medium text-gray-900 dark:text-white">{selectedVM.studentName}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-500">Status</p>
                    <span
                      className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(selectedVM.status)}`}
                    >
                      {selectedVM.status.charAt(0).toUpperCase() + selectedVM.status.slice(1)}
                    </span>
                  </div>
                  <div>
                    <p className="text-sm text-gray-500">IP Address</p>
                    <p className="font-medium text-gray-900 dark:text-white">
                      {selectedVM.ip_address || 'N/A'}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-500">VM Type</p>
                    <p className="font-medium text-gray-900 dark:text-white">
                      {selectedVM.vm_type?.toUpperCase() || 'N/A'}
                    </p>
                  </div>
                </div>

                {/* Usage Metrics */}
                {selectedVM.uptime_metrics && (
                  <div className="border-t pt-4">
                    <h4 className="font-medium mb-4">Usage Metrics</h4>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="p-3 bg-gray-50 dark:bg-gray-800 rounded-lg">
                        <p className="text-sm text-gray-500">Total Uptime</p>
                        <p className="text-xl font-bold text-blue-600">
                          {selectedVM.uptime_metrics.uptime_hours.toFixed(1)}h
                        </p>
                      </div>
                      <div className="p-3 bg-gray-50 dark:bg-gray-800 rounded-lg">
                        <p className="text-sm text-gray-500">Days Active</p>
                        <p className="text-xl font-bold text-green-600">
                          {selectedVM.uptime_metrics.days_active}
                        </p>
                      </div>
                      <div className="p-3 bg-gray-50 dark:bg-gray-800 rounded-lg">
                        <p className="text-sm text-gray-500">Avg Daily Usage</p>
                        <p className="text-xl font-bold text-purple-600">
                          {selectedVM.uptime_metrics.avg_usage_hours_per_day.toFixed(1)}h
                        </p>
                      </div>
                      <div className="p-3 bg-gray-50 dark:bg-gray-800 rounded-lg">
                        <p className="text-sm text-gray-500">Last 7 Days</p>
                        <p className="text-xl font-bold text-orange-600">
                          {selectedVM.uptime_metrics.last_7_days_usage_hours.toFixed(1)}h
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Schedule Tab */}
            {statsModalTab === 'schedule' && (
              <VMScheduling
                courseId={selectedVM.courseId}
                environmentId={selectedVM.id}
                showTitle={false}
              />
            )}

            {/* Snapshots Tab */}
            {statsModalTab === 'snapshots' && (
              <VMSnapshots
                environmentId={selectedVM.id}
                vmName={selectedVM.name}
                showTitle={false}
              />
            )}

            <div className="flex justify-end pt-4 border-t border-gray-200 dark:border-gray-700">
              <Button
                variant="outline"
                onClick={() => {
                  setShowStatsModal(false);
                  setSelectedVM(null);
                  setStatsModalTab('stats');
                }}
              >
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default VMManagement;
