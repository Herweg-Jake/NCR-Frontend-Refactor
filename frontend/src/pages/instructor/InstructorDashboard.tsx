import React, { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { instructorService } from '@/services/api/instructor';
import { Card } from '@/components/common/Card';
import { Tabs } from '@/components/common/Tabs';
import { Users, Server, Activity, BarChart } from 'lucide-react';

interface CourseCardProps {
  course: {
    id: number;
    name: string;
    semester: string;
    year: number;
    student_count: number;
    running_vm_count: number;
  };
  onSelect: (courseId: number) => void;
}

const CourseCard: React.FC<CourseCardProps> = ({ course, onSelect }) => {
  return (
    <Card
      onClick={() => onSelect(course.id)}
      className="cursor-pointer hover:border-blue-500 transition-colors"
    >
      <div className="p-6">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
          {course.name}
        </h3>
        <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
          {course.semester} {course.year}
        </p>

        <div className="grid grid-cols-2 gap-4">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-blue-500" />
            <div>
              <p className="text-xs text-gray-600 dark:text-gray-400">Students</p>
              <p className="text-lg font-semibold text-gray-900 dark:text-white">
                {course.student_count}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Server className="h-5 w-5 text-green-500" />
            <div>
              <p className="text-xs text-gray-600 dark:text-gray-400">Running VMs</p>
              <p className="text-lg font-semibold text-gray-900 dark:text-white">
                {course.running_vm_count}
              </p>
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
};

export const InstructorDashboard: React.FC = () => {
  const [selectedCourse, setSelectedCourse] = useState<number | null>(null);

  // Fetch instructor courses
  const { data: courses, isLoading, error } = useQuery({
    queryKey: ['instructor-courses'],
    queryFn: () => instructorService.getCourses(),
    refetchInterval: 30000, // Refetch every 30 seconds
  });

  // Auto-select first course
  useEffect(() => {
    if (courses && courses.length > 0 && !selectedCourse) {
      setSelectedCourse(courses[0].id);
    }
  }, [courses, selectedCourse]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-red-600">
          <p className="text-lg font-semibold">Error loading courses</p>
          <p className="text-sm">{error instanceof Error ? error.message : 'Unknown error'}</p>
        </div>
      </div>
    );
  }

  if (!courses || courses.length === 0) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center text-gray-600 dark:text-gray-400">
          <Server className="h-16 w-16 mx-auto mb-4 opacity-50" />
          <p className="text-lg font-semibold">No Courses Found</p>
          <p className="text-sm">You are not currently teaching any courses.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-2">
          Instructor Dashboard
        </h1>
        <p className="text-gray-600 dark:text-gray-400">
          Manage your courses, students, and virtual machines
        </p>
      </div>

      {/* Course Selection Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
        {courses.map((course) => (
          <CourseCard
            key={course.id}
            course={course}
            onSelect={setSelectedCourse}
          />
        ))}
      </div>

      {/* Selected Course Details */}
      {selectedCourse && (
        <div className="mt-8">
          <Tabs
            tabs={[
              {
                id: 'students',
                label: 'Students & VMs',
                icon: <Users className="h-4 w-4" />,
                content: <CourseStudentsTab courseId={selectedCourse} />,
              },
              {
                id: 'assignments',
                label: 'Assignments',
                icon: <Activity className="h-4 w-4" />,
                content: <CourseAssignmentsTab courseId={selectedCourse} />,
              },
              {
                id: 'stats',
                label: 'Statistics',
                icon: <BarChart className="h-4 w-4" />,
                content: <CourseStatsTab courseId={selectedCourse} />,
              },
            ]}
          />
        </div>
      )}
    </div>
  );
};

// ============================================================================
// Students & VMs Tab
// ============================================================================

interface CourseStudentsTabProps {
  courseId: number;
}

const CourseStudentsTab: React.FC<CourseStudentsTabProps> = ({ courseId }) => {
  const { data, isLoading, error } = useQuery({
    queryKey: ['course-students', courseId],
    queryFn: () => instructorService.getCourseStudents(courseId),
    refetchInterval: 15000,
  });

  if (isLoading) {
    return (
      <div className="flex justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="text-center py-12 text-red-600">
        Error loading students: {error instanceof Error ? error.message : 'Unknown error'}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
          {data.course.name} - Students
        </h2>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          {data.students.length} student{data.students.length !== 1 ? 's' : ''}
        </p>
      </div>

      {data.students.length === 0 ? (
        <div className="text-center py-12 text-gray-600 dark:text-gray-400">
          <Users className="h-12 w-12 mx-auto mb-4 opacity-50" />
          <p>No students enrolled in this course</p>
        </div>
      ) : (
        <div className="grid gap-4">
          {data.students.map((student) => (
            <Card key={student.id} className="p-6">
              <div className="mb-4">
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                  {student.name}
                </h3>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  {student.username} • {student.email}
                </p>
              </div>

              {student.environments && student.environments.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Virtual Machines ({student.environments.length})
                  </p>
                  {student.environments.map((env) => (
                    <div
                      key={env.id}
                      className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-800 rounded-lg"
                    >
                      <div className="flex items-center gap-3">
                        <Server className="h-5 w-5 text-blue-500" />
                        <div>
                          <p className="text-sm font-medium text-gray-900 dark:text-white">
                            {env.name}
                          </p>
                          <p className="text-xs text-gray-600 dark:text-gray-400">
                            {env.vm_type} • {env.ip_address || 'No IP'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <StatusBadge status={env.status} />
                        <VMControlButtons envId={env.id} currentStatus={env.status} />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  No VMs assigned
                </p>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

// ============================================================================
// Assignments Tab (Placeholder)
// ============================================================================

interface CourseAssignmentsTabProps {
  courseId: number;
}

const CourseAssignmentsTab: React.FC<CourseAssignmentsTabProps> = ({ courseId }) => {
  return (
    <div className="text-center py-12">
      <Activity className="h-16 w-16 mx-auto mb-4 text-gray-400" />
      <p className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
        Assignments Coming Soon
      </p>
      <p className="text-sm text-gray-600 dark:text-gray-400">
        Assignment management interface will be available here.
      </p>
      <p className="text-xs text-gray-500 mt-2">Course ID: {courseId}</p>
    </div>
  );
};

// ============================================================================
// Statistics Tab
// ============================================================================

interface CourseStatsTabProps {
  courseId: number;
}

const CourseStatsTab: React.FC<CourseStatsTabProps> = ({ courseId }) => {
  const { data, isLoading, error } = useQuery({
    queryKey: ['course-stats', courseId],
    queryFn: () => instructorService.getCourseStats(courseId),
    refetchInterval: 30000,
  });

  if (isLoading) {
    return (
      <div className="flex justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="text-center py-12 text-red-600">
        Error loading statistics
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
        {data.course.name} - Statistics
      </h2>

      {/* Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="p-6">
          <div className="flex items-center gap-3">
            <Users className="h-8 w-8 text-blue-500" />
            <div>
              <p className="text-sm text-gray-600 dark:text-gray-400">Total Students</p>
              <p className="text-2xl font-bold text-gray-900 dark:text-white">
                {data.stats.student_count}
              </p>
            </div>
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center gap-3">
            <Server className="h-8 w-8 text-green-500" />
            <div>
              <p className="text-sm text-gray-600 dark:text-gray-400">Total VMs</p>
              <p className="text-2xl font-bold text-gray-900 dark:text-white">
                {data.stats.environment_count}
              </p>
            </div>
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center gap-3">
            <Activity className="h-8 w-8 text-purple-500" />
            <div>
              <p className="text-sm text-gray-600 dark:text-gray-400">Running VMs</p>
              <p className="text-2xl font-bold text-gray-900 dark:text-white">
                {data.stats.environment_status.STARTED || 0}
              </p>
            </div>
          </div>
        </Card>
      </div>

      {/* VM Status Breakdown */}
      <Card className="p-6">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
          VM Status Distribution
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {Object.entries(data.stats.environment_status).map(([status, count]) => (
            <div key={status} className="text-center">
              <p className="text-2xl font-bold text-gray-900 dark:text-white">{count as number}</p>
              <p className="text-sm text-gray-600 dark:text-gray-400">{status}</p>
            </div>
          ))}
        </div>
      </Card>

      {/* Recent Activity */}
      {data.stats.recent_activity && data.stats.recent_activity.length > 0 && (
        <Card className="p-6">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
            Recent Activity
          </h3>
          <div className="space-y-3">
            {data.stats.recent_activity.map((activity, index) => (
              <div
                key={index}
                className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-800 rounded-lg"
              >
                <div>
                  <p className="text-sm font-medium text-gray-900 dark:text-white">
                    {activity.student_name}
                  </p>
                  <p className="text-xs text-gray-600 dark:text-gray-400">
                    {activity.environment_name}
                  </p>
                </div>
                <div className="text-right">
                  <StatusBadge status={activity.status} />
                  <p className="text-xs text-gray-600 dark:text-gray-400 mt-1">
                    {new Date(activity.last_accessed).toLocaleString()}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
};

// ============================================================================
// Helper Components
// ============================================================================

interface StatusBadgeProps {
  status: string;
}

const StatusBadge: React.FC<StatusBadgeProps> = ({ status }) => {
  const getStatusColor = (status: string) => {
    switch (status.toUpperCase()) {
      case 'STARTED':
      case 'RUNNING':
        return 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300';
      case 'STOPPED':
        return 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300';
      case 'ERROR':
        return 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300';
      default:
        return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-300';
    }
  };

  return (
    <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(status)}`}>
      {status}
    </span>
  );
};

interface VMControlButtonsProps {
  envId: number;
  currentStatus: string;
}

const VMControlButtons: React.FC<VMControlButtonsProps> = ({ envId, currentStatus }) => {
  const [isLoading, setIsLoading] = useState(false);

  const handleControl = async (action: 'start' | 'stop' | 'restart') => {
    setIsLoading(true);
    try {
      await instructorService.controlVM(envId, action);
      // Optionally trigger a refetch of the data
    } catch (error) {
      console.error('Failed to control VM:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const isRunning = currentStatus.toUpperCase() === 'STARTED';

  return (
    <div className="flex gap-2">
      {!isRunning && (
        <button
          onClick={() => handleControl('start')}
          disabled={isLoading}
          className="px-3 py-1 text-xs font-medium text-white bg-green-600 rounded hover:bg-green-700 disabled:opacity-50"
        >
          Start
        </button>
      )}
      {isRunning && (
        <>
          <button
            onClick={() => handleControl('restart')}
            disabled={isLoading}
            className="px-3 py-1 text-xs font-medium text-white bg-yellow-600 rounded hover:bg-yellow-700 disabled:opacity-50"
          >
            Restart
          </button>
          <button
            onClick={() => handleControl('stop')}
            disabled={isLoading}
            className="px-3 py-1 text-xs font-medium text-white bg-red-600 rounded hover:bg-red-700 disabled:opacity-50"
          >
            Stop
          </button>
        </>
      )}
    </div>
  );
};

export default InstructorDashboard;
