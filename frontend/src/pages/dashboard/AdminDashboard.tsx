import React, { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { Header } from '@/components/common/Header/Header';
import { Card, CardHeader, CardContent } from '@/components/common/Card/Card';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/common/Table/Table';
import { Button } from '@/components/common/Button/Button';
import { Modal } from '@/components/common/Modal/Modal';
import { Tabs } from '@/components/common/Tabs/Tabs';
import { adminService } from '@/services/api/admin';
import { Course, ClassCreationData, UserVMData } from '@/types';
import { useNotification } from '@/context/NotificationContext';
import { LoadingSpinner } from '@/components/common/LoadingSpinner/LoadingSpinner';
import { Plus, Edit, Trash2, Users, Server, BookOpen } from 'lucide-react';

export const AdminDashboard: React.FC = () => {
  const { user } = useAuth();
  const { addNotification } = useNotification();
  const [courses, setCourses] = useState<Course[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showVMModal, setShowVMModal] = useState(false);
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);

  // Form states
  const [courseForm, setCourseForm] = useState<ClassCreationData>({
    name: '',
    semester: 'Spring',
    year: new Date().getFullYear(),
    instructors: [],
    node: '',
  });

  const [vmForm, setVMForm] = useState<UserVMData>({
    classId: 0,
    students: [],
    node: '',
    environments: [],
  });

  useEffect(() => {
    fetchCourses();
  }, []);

  const fetchCourses = async () => {
    try {
      setIsLoading(true);
      const data = await adminService.getAllCourses();
      setCourses(data);
    } catch (error: any) {
      addNotification({
        type: 'error',
        title: 'Failed to fetch courses',
        message: error.message,
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateCourse = async () => {
    try {
      await adminService.createCourse(courseForm);
      addNotification({
        type: 'success',
        title: 'Course created successfully',
      });
      setShowCreateModal(false);
      fetchCourses();
      resetCourseForm();
    } catch (error: any) {
      addNotification({
        type: 'error',
        title: 'Failed to create course',
        message: error.message,
      });
    }
  };

  const handleDeleteCourse = async (courseId: number) => {
    if (!confirm('Are you sure you want to delete this course?')) return;

    try {
      await adminService.deleteCourse(courseId);
      addNotification({
        type: 'success',
        title: 'Course deleted successfully',
      });
      fetchCourses();
    } catch (error: any) {
      addNotification({
        type: 'error',
        title: 'Failed to delete course',
        message: error.message,
      });
    }
  };

  const handleProvisionVMs = async () => {
    try {
      await adminService.provisionVMs(vmForm);
      addNotification({
        type: 'success',
        title: 'VMs provisioned successfully',
        message: 'Virtual machines are being created in the background',
      });
      setShowVMModal(false);
      resetVMForm();
    } catch (error: any) {
      addNotification({
        type: 'error',
        title: 'Failed to provision VMs',
        message: error.message,
      });
    }
  };

  const resetCourseForm = () => {
    setCourseForm({
      name: '',
      semester: 'Spring',
      year: new Date().getFullYear(),
      instructors: [],
      node: '',
    });
  };

  const resetVMForm = () => {
    setVMForm({
      classId: 0,
      students: [],
      node: '',
      environments: [],
    });
  };

  // Statistics
  const totalStudents = courses.reduce((sum, course) => sum + (course.studentCount || 0), 0);
  const totalInstructors = new Set(courses.flatMap(c => c.instructorId || [])).size;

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
                    <p className="text-sm text-gray-600 mb-1">Total Courses</p>
                    <p className="text-3xl font-bold">{courses.length}</p>
                  </div>
                  <BookOpen className="h-10 w-10 text-unr-blue opacity-50" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-600 mb-1">Total Students</p>
                    <p className="text-3xl font-bold">{totalStudents}</p>
                  </div>
                  <Users className="h-10 w-10 text-green-600 opacity-50" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-600 mb-1">Instructors</p>
                    <p className="text-3xl font-bold">{totalInstructors}</p>
                  </div>
                  <Users className="h-10 w-10 text-purple-600 opacity-50" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-600 mb-1">Active Nodes</p>
                    <p className="text-3xl font-bold">3</p>
                  </div>
                  <Server className="h-10 w-10 text-orange-600 opacity-50" />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Recent Activity */}
          <Card>
            <CardHeader>
              <h3 className="text-lg font-semibold">Recent Activity</h3>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <div className="flex items-center justify-between py-2">
                  <span className="text-sm text-gray-600">New course created: CS 456</span>
                  <span className="text-xs text-gray-400">2 hours ago</span>
                </div>
                <div className="flex items-center justify-between py-2">
                  <span className="text-sm text-gray-600">15 VMs provisioned for CS 302</span>
                  <span className="text-xs text-gray-400">5 hours ago</span>
                </div>
                <div className="flex items-center justify-between py-2">
                  <span className="text-sm text-gray-600">Instructor added to CS 401</span>
                  <span className="text-xs text-gray-400">1 day ago</span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      ),
    },
    {
      id: 'courses',
      label: 'Course Management',
      content: (
        <Card>
          <CardHeader>
            <div className="flex justify-between items-center">
              <h3 className="text-lg font-semibold">All Courses</h3>
              <Button
                variant="primary"
                size="sm"
                icon={<Plus className="h-4 w-4" />}
                onClick={() => setShowCreateModal(true)}
              >
                Create Course
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <LoadingSpinner text="Loading courses..." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Course Name</TableHead>
                    <TableHead>Semester</TableHead>
                    <TableHead>Year</TableHead>
                    <TableHead>Students</TableHead>
                    <TableHead>Node</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {courses.map((course) => (
                    <TableRow key={course.id}>
                      <TableCell className="font-medium">{course.name}</TableCell>
                      <TableCell>{course.semester}</TableCell>
                      <TableCell>{course.year}</TableCell>
                      <TableCell>{course.studentCount || 0}</TableCell>
                      <TableCell>{course.node || 'N/A'}</TableCell>
                      <TableCell>
                        <div className="flex space-x-2">
                          <Button
                            size="sm"
                            variant="secondary"
                            icon={<Edit className="h-3 w-3" />}
                            onClick={() => {
                              setSelectedCourse(course);
                              setShowCreateModal(true);
                            }}
                          >
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            icon={<Trash2 className="h-3 w-3" />}
                            onClick={() => handleDeleteCourse(course.id)}
                          >
                            Delete
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      ),
    },
    {
      id: 'vms',
      label: 'VM Provisioning',
      content: (
        <Card>
          <CardHeader>
            <div className="flex justify-between items-center">
              <h3 className="text-lg font-semibold">Provision Virtual Machines</h3>
              <Button
                variant="primary"
                size="sm"
                icon={<Plus className="h-4 w-4" />}
                onClick={() => setShowVMModal(true)}
              >
                Provision VMs
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <p className="text-gray-600">
                Select a course and configure virtual machines for students.
              </p>
              
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <h4 className="font-medium text-blue-900 mb-2">Quick Actions</h4>
                <div className="space-y-2 text-sm text-blue-800">
                  <p>• Click "Provision VMs" to set up new virtual machines</p>
                  <p>• Select course, students, and VM templates</p>
                  <p>• VMs will be created automatically in the background</p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      ),
    },
  ];

  return (
    <div className="min-h-screen bg-gray-50">
      <Header />

      <main className="container mx-auto px-4 py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">
            Admin Dashboard
          </h1>
          <p className="text-gray-600">
            Manage courses, instructors, and virtual machine resources
          </p>
        </div>

        <Tabs tabs={tabs} defaultTab="overview" />
      </main>

      {/* Create/Edit Course Modal */}
      <Modal
        isOpen={showCreateModal}
        onClose={() => {
          setShowCreateModal(false);
          setSelectedCourse(null);
          resetCourseForm();
        }}
        title={selectedCourse ? 'Edit Course' : 'Create New Course'}
        size="lg"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Course Name
            </label>
            <input
              type="text"
              value={courseForm.name}
              onChange={(e) => setCourseForm({ ...courseForm, name: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-unr-blue focus:border-unr-blue"
              placeholder="e.g., CS 302 - Network Security"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Semester
              </label>
              <select
                value={courseForm.semester}
                onChange={(e) => setCourseForm({ ...courseForm, semester: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-unr-blue focus:border-unr-blue"
              >
                <option value="Spring">Spring</option>
                <option value="Summer">Summer</option>
                <option value="Fall">Fall</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Year
              </label>
              <input
                type="number"
                value={courseForm.year}
                onChange={(e) => setCourseForm({ ...courseForm, year: parseInt(e.target.value) })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-unr-blue focus:border-unr-blue"
                min="2024"
                max="2030"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Node
            </label>
            <select
              value={courseForm.node}
              onChange={(e) => setCourseForm({ ...courseForm, node: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-unr-blue focus:border-unr-blue"
            >
              <option value="">Select a node</option>
              <option value="node1">Node 1</option>
              <option value="node2">Node 2</option>
              <option value="node3">Node 3</option>
            </select>
          </div>

          <div className="flex justify-end space-x-3 pt-4">
            <Button
              variant="secondary"
              onClick={() => {
                setShowCreateModal(false);
                setSelectedCourse(null);
                resetCourseForm();
              }}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={handleCreateCourse}
            >
              {selectedCourse ? 'Update Course' : 'Create Course'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* VM Provisioning Modal */}
      <Modal
        isOpen={showVMModal}
        onClose={() => {
          setShowVMModal(false);
          resetVMForm();
        }}
        title="Provision Virtual Machines"
        size="xl"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Select Course
            </label>
            <select
              value={vmForm.classId}
              onChange={(e) => setVMForm({ ...vmForm, classId: parseInt(e.target.value) })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-unr-blue focus:border-unr-blue"
            >
              <option value="">Select a course</option>
              {courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.name} - {course.semester} {course.year}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Students (comma-separated usernames)
            </label>
            <textarea
              value={vmForm.students.join(', ')}
              onChange={(e) => setVMForm({ 
                ...vmForm, 
                students: e.target.value.split(',').map(s => s.trim()).filter(s => s) 
              })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-unr-blue focus:border-unr-blue"
              rows={3}
              placeholder="student1, student2, student3"
            />
          </div>

          <div className="flex justify-end space-x-3 pt-4">
            <Button
              variant="secondary"
              onClick={() => {
                setShowVMModal(false);
                resetVMForm();
              }}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={handleProvisionVMs}
              disabled={!vmForm.classId || vmForm.students.length === 0}
            >
              Provision VMs
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};