import React, { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useNotification } from '@/context/NotificationContext';
import { instructorService } from '@/services/api/instructor';
import { Header } from '@/components/common/Header/Header';
import { Card, CardHeader, CardContent } from '@/components/common/Card/Card';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/common/Table/Table';
import { StatusBadge } from '@/components/common/StatusBadge/StatusBadge';
import { Button } from '@/components/common/Button/Button';
import { Tabs } from '@/components/common/Tabs/Tabs';
import { LoadingSpinner } from '@/components/common/LoadingSpinner/LoadingSpinner';
import { VMConsole } from '@/components/vm/VMConsole/VMConsole';
import { VM } from '@/types/vm';
import {
  InstructorCourse,
  StudentWithEnvironments,
  CourseStats,
  StudentEnvironment,
} from '@/types/instructor';
import {
  Users,
  Monitor,
  Activity,
  ChevronDown,
  ChevronRight,
  Play,
  Square,
  RotateCw,
  PlayCircle,
  StopCircle,
  TrendingUp,
  Clock,
  BookOpen,
} from 'lucide-react';

export const InstructorDashboard: React.FC = () => {
  const { user } = useAuth();
  const { addNotification } = useNotification();

  // State management
  const [courses, setCourses] = useState<InstructorCourse[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<number | null>(null);
  const [students, setStudents] = useState<StudentWithEnvironments[]>([]);
  const [courseStats, setCourseStats] = useState<CourseStats | null>(null);
  const [expandedStudent, setExpandedStudent] = useState<string | null>(null);
  const [selectedVM, setSelectedVM] = useState<VM | null>(null);

  // Loading states
  const [isLoadingCourses, setIsLoadingCourses] = useState(true);
  const [isLoadingStudents, setIsLoadingStudents] = useState(false);
  const [isLoadingStats, setIsLoadingStats] = useState(false);
  const [controllingVM, setControllingVM] = useState<number | null>(null);

  // Fetch courses on mount
  useEffect(() => {
    fetchCourses();
  }, []);

  // Fetch students and stats when course is selected
  useEffect(() => {
    if (selectedCourseId) {
      fetchCourseStudents(selectedCourseId);
      fetchCourseStats(selectedCourseId);
    }
  }, [selectedCourseId]);

  const fetchCourses = async () => {
    try {
      setIsLoadingCourses(true);
      const data = await instructorService.getCourses();
      setCourses(data);
      // Auto-select first course if available
      if (data.length > 0 && !selectedCourseId) {
        setSelectedCourseId(data[0].id);
      }
    } catch (error: any) {
      addNotification({
        type: 'error',
        title: 'Failed to fetch courses',
        message: error.message,
      });
    } finally {
      setIsLoadingCourses(false);
    }
  };

  const fetchCourseStudents = async (courseId: number) => {
    try {
      setIsLoadingStudents(true);
      const data = await instructorService.getCourseStudents(courseId);
      setStudents(data.students);
    } catch (error: any) {
      addNotification({
        type: 'error',
        title: 'Failed to fetch students',
        message: error.message,
      });
    } finally {
      setIsLoadingStudents(false);
    }
  };

  const fetchCourseStats = async (courseId: number) => {
    try {
      setIsLoadingStats(true);
      const data = await instructorService.getCourseStats(courseId);
      setCourseStats(data);
    } catch (error: any) {
      addNotification({
        type: 'error',
        title: 'Failed to fetch course statistics',
        message: error.message,
      });
    } finally {
      setIsLoadingStats(false);
    }
  };

  const handleControlVM = async (envId: number, action: 'start' | 'stop' | 'restart') => {
    try {
      setControllingVM(envId);
      const result = await instructorService.controlVM(envId, action);
      addNotification({
        type: 'success',
        title: 'VM Control',
        message: result.message,
      });
      // Refresh data
      if (selectedCourseId) {
        fetchCourseStudents(selectedCourseId);
        fetchCourseStats(selectedCourseId);
      }
    } catch (error: any) {
      addNotification({
        type: 'error',
        title: 'VM Control Failed',
        message: error.message,
      });
    } finally {
      setControllingVM(null);
    }
  };

  const handleBatchControl = async (action: 'start_all' | 'stop_all') => {
    if (!selectedCourseId) return;

    try {
      const result = await instructorService.batchControlVMs(selectedCourseId, action);
      addNotification({
        type: 'success',
        title: 'Batch Control',
        message: `${result.message}: ${result.success_count} successful, ${result.error_count} failed`,
      });
      // Refresh data
      fetchCourseStudents(selectedCourseId);
      fetchCourseStats(selectedCourseId);
    } catch (error: any) {
      addNotification({
        type: 'error',
        title: 'Batch Control Failed',
        message: error.message,
      });
    }
  };

  const openVMConsole = (env: StudentEnvironment) => {
    // Convert StudentEnvironment to VM format for console
    const vm: VM = {
      id: env.id.toString(),
      vmid: env.vmid,
      name: env.name,
      status: env.status,
      type: env.vm_type,
      node: 'node1', // This should come from the environment data
      env_id: env.id,
      ip_address: env.ip_address,
    };
    setSelectedVM(vm);
  };

  // Calculate overview statistics
  const totalStudents = students.length;
  const totalVMs = students.reduce((sum, student) => sum + student.environments.length, 0);
  const runningVMs = students.reduce(
    (sum, student) =>
      sum + student.environments.filter(env => env.status === 'running').length,
    0
  );

  const selectedCourse = courses.find(c => c.id === selectedCourseId);

  const tabs = [
    {
      id: 'overview',
      label: 'Overview',
      content: (
        <div className="space-y-6">
          {/* Statistics Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-600 mb-1">Total Students</p>
                    <p className="text-3xl font-bold text-gray-900">
                      {isLoadingStats ? '...' : totalStudents}
                    </p>
                  </div>
                  <Users className="h-10 w-10 text-unr-blue opacity-50" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-600 mb-1">Active VMs</p>
                    <p className="text-3xl font-bold text-gray-900">
                      {isLoadingStats ? '...' : `${runningVMs} / ${totalVMs}`}
                    </p>
                  </div>
                  <Monitor className="h-10 w-10 text-green-600 opacity-50" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-600 mb-1">My Courses</p>
                    <p className="text-3xl font-bold text-gray-900">
                      {isLoadingCourses ? '...' : courses.length}
                    </p>
                  </div>
                  <BookOpen className="h-10 w-10 text-purple-600 opacity-50" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-600 mb-1">VM Utilization</p>
                    <p className="text-3xl font-bold text-gray-900">
                      {totalVMs > 0 ? `${Math.round((runningVMs / totalVMs) * 100)}%` : '0%'}
                    </p>
                  </div>
                  <Activity className="h-10 w-10 text-orange-600 opacity-50" />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Recent Activity */}
          {courseStats && courseStats.stats.recent_activity.length > 0 && (
            <Card>
              <CardHeader>
                <h3 className="text-lg font-semibold">Recent Activity</h3>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {courseStats.stats.recent_activity.map((activity) => (
                    <div key={activity.environment_id} className="flex items-center justify-between py-2 border-b last:border-b-0">
                      <div className="flex items-center space-x-3">
                        <Clock className="h-4 w-4 text-gray-400" />
                        <div>
                          <p className="text-sm font-medium text-gray-900">
                            {activity.student_name}
                          </p>
                          <p className="text-xs text-gray-600">
                            Accessed {activity.environment_name}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center space-x-2">
                        <StatusBadge status={activity.status} size="sm" />
                        <span className="text-xs text-gray-400">
                          {new Date(activity.last_accessed).toLocaleString()}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Environment Status Distribution */}
          {courseStats && (
            <Card>
              <CardHeader>
                <h3 className="text-lg font-semibold">Environment Status</h3>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {Object.entries(courseStats.stats.environment_status).map(([status, count]) => (
                    <div key={status} className="text-center p-4 bg-gray-50 rounded-lg">
                      <p className="text-2xl font-bold text-gray-900">{count}</p>
                      <p className="text-sm text-gray-600 capitalize">{status}</p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      ),
    },
    {
      id: 'students',
      label: 'Student VMs',
      content: (
        <div className="space-y-4">
          {/* Course Selector */}
          {courses.length > 1 && (
            <Card>
              <CardContent className="p-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Select Course
                </label>
                <select
                  value={selectedCourseId || ''}
                  onChange={(e) => setSelectedCourseId(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-unr-blue focus:border-unr-blue"
                >
                  {courses.map((course) => (
                    <option key={course.id} value={course.id}>
                      {course.name} - {course.semester} {course.year}
                    </option>
                  ))}
                </select>
              </CardContent>
            </Card>
          )}

          {/* Batch Controls */}
          {selectedCourse && students.length > 0 && (
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-medium text-gray-900">Batch VM Control</h3>
                    <p className="text-sm text-gray-600">
                      Control all VMs in {selectedCourse.name}
                    </p>
                  </div>
                  <div className="flex space-x-2">
                    <Button
                      variant="primary"
                      size="sm"
                      icon={<PlayCircle className="h-4 w-4" />}
                      onClick={() => handleBatchControl('start_all')}
                    >
                      Start All
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      icon={<StopCircle className="h-4 w-4" />}
                      onClick={() => handleBatchControl('stop_all')}
                    >
                      Stop All
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Students List */}
          <Card>
            <CardHeader>
              <h3 className="text-lg font-semibold">
                Student Virtual Machines
                {selectedCourse && ` - ${selectedCourse.name}`}
              </h3>
            </CardHeader>
            <CardContent>
              {isLoadingStudents ? (
                <LoadingSpinner text="Loading students..." />
              ) : students.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  No students enrolled in this course
                </div>
              ) : (
                <div className="space-y-2">
                  {students.map((student) => (
                    <div key={student.id} className="border rounded-lg">
                      <div
                        className="flex items-center justify-between p-4 cursor-pointer hover:bg-gray-50"
                        onClick={() =>
                          setExpandedStudent(
                            expandedStudent === student.username ? null : student.username
                          )
                        }
                      >
                        <div className="flex items-center space-x-3">
                          {expandedStudent === student.username ? (
                            <ChevronDown className="h-5 w-5 text-gray-400" />
                          ) : (
                            <ChevronRight className="h-5 w-5 text-gray-400" />
                          )}
                          <div>
                            <p className="font-medium">{student.name}</p>
                            <p className="text-sm text-gray-500">{student.email}</p>
                          </div>
                        </div>
                        <div className="flex items-center space-x-3">
                          <span className="text-sm text-gray-500">
                            {student.environments.length} VM(s)
                          </span>
                          <div className="flex space-x-1">
                            {student.environments.map((env) => (
                              <StatusBadge key={env.id} status={env.status} size="sm" />
                            ))}
                          </div>
                        </div>
                      </div>

                      {expandedStudent === student.username && (
                        <div className="border-t px-4 pb-4">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>VM Name</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead>Type</TableHead>
                                <TableHead>IP Address</TableHead>
                                <TableHead>Uptime (hrs)</TableHead>
                                <TableHead>Last Accessed</TableHead>
                                <TableHead>Actions</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {student.environments.map((env) => (
                                <TableRow key={env.id}>
                                  <TableCell className="font-medium">{env.name}</TableCell>
                                  <TableCell>
                                    <StatusBadge status={env.status} size="sm" />
                                  </TableCell>
                                  <TableCell>{env.vm_type.toUpperCase()}</TableCell>
                                  <TableCell>{env.ip_address || 'N/A'}</TableCell>
                                  <TableCell>
                                    {env.uptime_metrics.uptime_hours.toFixed(1)}
                                  </TableCell>
                                  <TableCell>
                                    {env.last_accessed
                                      ? new Date(env.last_accessed).toLocaleString()
                                      : 'Never'}
                                  </TableCell>
                                  <TableCell>
                                    <div className="flex space-x-1">
                                      <Button
                                        size="sm"
                                        variant="secondary"
                                        icon={<Play className="h-3 w-3" />}
                                        onClick={() => handleControlVM(env.id, 'start')}
                                        disabled={
                                          controllingVM === env.id || env.status === 'running'
                                        }
                                      />
                                      <Button
                                        size="sm"
                                        variant="danger"
                                        icon={<Square className="h-3 w-3" />}
                                        onClick={() => handleControlVM(env.id, 'stop')}
                                        disabled={
                                          controllingVM === env.id || env.status === 'stopped'
                                        }
                                      />
                                      <Button
                                        size="sm"
                                        variant="secondary"
                                        icon={<RotateCw className="h-3 w-3" />}
                                        onClick={() => handleControlVM(env.id, 'restart')}
                                        disabled={controllingVM === env.id}
                                      />
                                      <Button
                                        size="sm"
                                        variant="primary"
                                        onClick={() => openVMConsole(env)}
                                      >
                                        Console
                                      </Button>
                                    </div>
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      ),
    },
    {
      id: 'courses',
      label: 'My Courses',
      content: (
        <div className="grid gap-4">
          {isLoadingCourses ? (
            <LoadingSpinner text="Loading courses..." />
          ) : courses.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-gray-500">
                You are not assigned to any courses yet
              </CardContent>
            </Card>
          ) : (
            courses.map((course) => (
              <Card key={course.id}>
                <CardHeader>
                  <div className="flex justify-between items-start">
                    <div>
                      <h3 className="text-lg font-semibold">{course.name}</h3>
                      <p className="text-sm text-gray-600">
                        {course.semester} {course.year}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm text-gray-600">Students</p>
                      <p className="text-2xl font-bold">{course.student_count}</p>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="flex justify-between items-center">
                    <div className="flex items-center space-x-4 text-sm text-gray-600">
                      <div className="flex items-center space-x-1">
                        <Monitor className="h-4 w-4" />
                        <span>{course.running_vm_count} VMs running</span>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => {
                        setSelectedCourseId(course.id);
                        // Switch to students tab
                        document.getElementById('tab-students')?.click();
                      }}
                    >
                      Manage Course
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="min-h-screen bg-gray-50">
      <Header />

      <main className="container mx-auto px-4 py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Instructor Dashboard</h1>
          <p className="text-gray-600">
            Monitor student progress and manage virtual machines
          </p>
        </div>

        <Tabs tabs={tabs} defaultTab="overview" />
      </main>

      {/* VM Console Modal */}
      {selectedVM && (
        <VMConsole vm={selectedVM} onClose={() => setSelectedVM(null)} />
      )}
    </div>
  );
};
