import React, { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { Header } from '@/components/common/Header/Header';
import { Card, CardHeader, CardContent } from '@/components/common/Card/Card';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/common/Table/Table';
import { Button } from '@/components/common/Button/Button';
import { Modal } from '@/components/common/Modal/Modal';
import { Tabs } from '@/components/common/Tabs/Tabs';
import { adminService, ProxmoxNode, ProxmoxTemplate, AdminUser, SystemStats } from '@/services/api/admin';
import { Course } from '@/types/course';
import { useNotification } from '@/context/NotificationContext';
import { LoadingSpinner } from '@/components/common/LoadingSpinner/LoadingSpinner';
import { Plus, Edit, Trash2, Users, Server, BookOpen, UserPlus, Settings, HardDrive, Activity } from 'lucide-react';

export const AdminDashboard: React.FC = () => {
  const { user } = useAuth();
  const { addNotification } = useNotification();

  // State management
  const [courses, setCourses] = useState<Course[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [nodes, setNodes] = useState<ProxmoxNode[]>([]);
  const [systemStats, setSystemStats] = useState<SystemStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Modal states
  const [showCourseModal, setShowCourseModal] = useState(false);
  const [showUserModal, setShowUserModal] = useState(false);
  const [showVMModal, setShowVMModal] = useState(false);
  const [showYAMLModal, setShowYAMLModal] = useState(false);
  const [showBulkUserModal, setShowBulkUserModal] = useState(false);
  const [showEnrollModal, setShowEnrollModal] = useState(false);
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [selectedUser, setSelectedUser] = useState<AdminUser | null>(null);
  const [yamlContent, setYamlContent] = useState('');
  const [bulkUserInput, setBulkUserInput] = useState('');
  const [isProvisioning, setIsProvisioning] = useState(false);

  // Form states
  const [courseForm, setCourseForm] = useState({
    course_name: '',
    semester: 'Spring',
    year: new Date().getFullYear(),
  });

  const [userForm, setUserForm] = useState({
    username: '',
    email: '',
    first_name: '',
    last_name: '',
    role: 'student',
  });

  const [vmForm, setVMForm] = useState<{
    courseId: number | null;
    node: string;
    templates: ProxmoxTemplate[];
    selectedTemplate: string;
    templateType: 'qemu' | 'lxc';
    environmentName: string;
    amount: number;
  }>({
    courseId: null,
    node: '',
    templates: [],
    selectedTemplate: '',
    templateType: 'qemu',
    environmentName: '',
    amount: 1,
  });

  const [enrollForm, setEnrollForm] = useState<{
    courseId: number | null;
    usernames: string;
  }>({
    courseId: null,
    usernames: '',
  });

  // Fetch data on mount
  useEffect(() => {
    fetchAllData();
  }, []);

  const fetchAllData = async () => {
    try {
      setIsLoading(true);
      await Promise.all([
        fetchCourses(),
        fetchUsers(),
        fetchNodes(),
        fetchSystemStats(),
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchCourses = async () => {
    try {
      const data = await adminService.getAllCourses();
      setCourses(data);
    } catch (error: any) {
      addNotification({
        type: 'error',
        title: 'Failed to fetch courses',
        message: error.message,
      });
    }
  };

  const fetchUsers = async () => {
    try {
      const data = await adminService.getAllUsers();
      setUsers(data);
    } catch (error: any) {
      addNotification({
        type: 'error',
        title: 'Failed to fetch users',
        message: error.message,
      });
    }
  };

  const fetchNodes = async () => {
    try {
      const data = await adminService.getNodes();
      setNodes(data);
    } catch (error: any) {
      addNotification({
        type: 'error',
        title: 'Failed to fetch Proxmox nodes',
        message: error.message,
      });
    }
  };

  const fetchSystemStats = async () => {
    try {
      const data = await adminService.getSystemStats();
      setSystemStats(data);
    } catch (error: any) {
      addNotification({
        type: 'error',
        title: 'Failed to fetch system statistics',
        message: error.message,
      });
    }
  };

  const handleCreateCourse = async () => {
    try {
      await adminService.createCourse(courseForm);
      addNotification({
        type: 'success',
        title: 'Course created successfully',
      });
      setShowCourseModal(false);
      resetCourseForm();
      fetchCourses();
      fetchSystemStats();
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
      fetchSystemStats();
    } catch (error: any) {
      addNotification({
        type: 'error',
        title: 'Failed to delete course',
        message: error.message,
      });
    }
  };

  const handleCreateUser = async () => {
    try {
      await adminService.createUser(userForm);
      addNotification({
        type: 'success',
        title: 'User created successfully',
      });
      setShowUserModal(false);
      resetUserForm();
      fetchUsers();
      fetchSystemStats();
    } catch (error: any) {
      addNotification({
        type: 'error',
        title: 'Failed to create user',
        message: error.message,
      });
    }
  };

  const handleUpdateUser = async () => {
    if (!selectedUser) return;

    try {
      await adminService.updateUser(selectedUser.id, {
        email: userForm.email,
        first_name: userForm.first_name,
        last_name: userForm.last_name,
        role: userForm.role,
      });
      addNotification({
        type: 'success',
        title: 'User updated successfully',
      });
      setShowUserModal(false);
      setSelectedUser(null);
      resetUserForm();
      fetchUsers();
    } catch (error: any) {
      addNotification({
        type: 'error',
        title: 'Failed to update user',
        message: error.message,
      });
    }
  };

  const handleDeleteUser = async (userId: number) => {
    if (!confirm('Are you sure you want to delete this user?')) return;

    try {
      await adminService.deleteUser(userId);
      addNotification({
        type: 'success',
        title: 'User deleted successfully',
      });
      fetchUsers();
      fetchSystemStats();
    } catch (error: any) {
      addNotification({
        type: 'error',
        title: 'Failed to delete user',
        message: error.message,
      });
    }
  };

  const handleNodeChange = async (node: string) => {
    setVMForm({ ...vmForm, node, templates: [], selectedTemplate: '' });
    try {
      const templates = await adminService.getTemplates(node);
      setVMForm(prev => ({ ...prev, templates }));
    } catch (error: any) {
      addNotification({
        type: 'error',
        title: 'Failed to fetch templates',
        message: error.message,
      });
    }
  };

  const handleProvisionVMs = async () => {
    if (!vmForm.courseId || !vmForm.node || !vmForm.selectedTemplate) {
      addNotification({
        type: 'error',
        title: 'Missing required fields',
        message: 'Please fill in all required fields',
      });
      return;
    }

    try {
      await adminService.configureEnvironments(vmForm.courseId, {
        node: vmForm.node,
        environments: [{
          name: vmForm.environmentName,
          amount: vmForm.amount,
          template: vmForm.selectedTemplate,
          type: vmForm.templateType,
        }],
      });
      addNotification({
        type: 'success',
        title: 'VMs provisioned successfully',
        message: 'Virtual machines are being created',
      });
      setShowVMModal(false);
      resetVMForm();
      fetchSystemStats();
    } catch (error: any) {
      addNotification({
        type: 'error',
        title: 'Failed to provision VMs',
        message: error.message,
      });
    }
  };

  const handleEnrollStudents = async () => {
    if (!enrollForm.courseId || !enrollForm.usernames.trim()) {
      addNotification({
        type: 'error',
        title: 'Missing required fields',
        message: 'Please select a course and enter usernames',
      });
      return;
    }

    try {
      const usernames = enrollForm.usernames.split(',').map(s => s.trim()).filter(s => s);
      const result = await adminService.addStudentsToCourse(enrollForm.courseId, usernames);
      addNotification({
        type: 'success',
        title: 'Students enrolled',
        message: `${result.added.length} students enrolled successfully${result.errors.length > 0 ? `, ${result.errors.length} errors` : ''}`,
      });
      setShowEnrollModal(false);
      resetEnrollForm();
    } catch (error: any) {
      addNotification({
        type: 'error',
        title: 'Failed to enroll students',
        message: error.message,
      });
    }
  };

  const handleYAMLProvisioning = async () => {
    if (!yamlContent.trim()) {
      addNotification({
        type: 'error',
        title: 'Missing YAML content',
        message: 'Please enter a YAML specification',
      });
      return;
    }

    try {
      setIsProvisioning(true);
      const result = await adminService.provisionVMsFromYAML(yamlContent);

      addNotification({
        type: result.results.failed > 0 ? 'warning' : 'success',
        title: 'VM Provisioning Complete',
        message: result.message,
      });

      if (result.results.errors.length > 0) {
        console.error('Provisioning errors:', result.results.errors);
      }

      setShowYAMLModal(false);
      setYamlContent('');
      fetchSystemStats();
    } catch (error: any) {
      addNotification({
        type: 'error',
        title: 'Failed to provision VMs',
        message: error.message,
      });
    } finally {
      setIsProvisioning(false);
    }
  };

  const handleBulkUserCreation = async () => {
    if (!bulkUserInput.trim()) {
      addNotification({
        type: 'error',
        title: 'Missing user data',
        message: 'Please enter user information',
      });
      return;
    }

    try {
      // Parse CSV format: username,email,first_name,last_name,role
      const lines = bulkUserInput.trim().split('\n');
      const users = lines.map(line => {
        const [username, email, first_name, last_name, role] = line.split(',').map(s => s.trim());
        return { username, email, first_name, last_name, role: role || 'student' };
      });

      const result = await adminService.createUsersBulk(users);

      addNotification({
        type: result.results.failed > 0 ? 'warning' : 'success',
        title: 'Bulk User Creation Complete',
        message: result.message,
      });

      if (result.results.errors.length > 0) {
        console.error('User creation errors:', result.results.errors);
      }

      setShowBulkUserModal(false);
      setBulkUserInput('');
      fetchUsers();
      fetchSystemStats();
    } catch (error: any) {
      addNotification({
        type: 'error',
        title: 'Failed to create users',
        message: error.message,
      });
    }
  };

  const resetCourseForm = () => {
    setCourseForm({
      course_name: '',
      semester: 'Spring',
      year: new Date().getFullYear(),
    });
  };

  const resetUserForm = () => {
    setUserForm({
      username: '',
      email: '',
      first_name: '',
      last_name: '',
      role: 'student',
    });
  };

  const resetVMForm = () => {
    setVMForm({
      courseId: null,
      node: '',
      templates: [],
      selectedTemplate: '',
      templateType: 'qemu',
      environmentName: '',
      amount: 1,
    });
  };

  const resetEnrollForm = () => {
    setEnrollForm({
      courseId: null,
      usernames: '',
    });
  };

  const openEditUser = (user: AdminUser) => {
    setSelectedUser(user);
    setUserForm({
      username: user.username,
      email: user.email,
      first_name: user.first_name,
      last_name: user.last_name,
      role: user.role,
    });
    setShowUserModal(true);
  };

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
                    <p className="text-sm text-gray-600 mb-1">Total Users</p>
                    <p className="text-3xl font-bold">{systemStats?.users.total_users || 0}</p>
                  </div>
                  <Users className="h-10 w-10 text-unr-blue opacity-50" />
                </div>
                {systemStats && (
                  <div className="mt-3 text-xs text-gray-600">
                    <div className="flex justify-between">
                      <span>Students:</span>
                      <span>{systemStats.users.total_students}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Instructors:</span>
                      <span>{systemStats.users.total_instructors}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Admins:</span>
                      <span>{systemStats.users.total_admins}</span>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-600 mb-1">Total Courses</p>
                    <p className="text-3xl font-bold">{systemStats?.courses.total_courses || 0}</p>
                  </div>
                  <BookOpen className="h-10 w-10 text-green-600 opacity-50" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-600 mb-1">Active VMs</p>
                    <p className="text-3xl font-bold">
                      {systemStats?.environments.running || 0} / {systemStats?.environments.total || 0}
                    </p>
                  </div>
                  <HardDrive className="h-10 w-10 text-purple-600 opacity-50" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-600 mb-1">Proxmox Nodes</p>
                    <p className="text-3xl font-bold">
                      {systemStats?.proxmox.online_nodes || 0} / {systemStats?.proxmox.total_nodes || 0}
                    </p>
                  </div>
                  <Server className="h-10 w-10 text-orange-600 opacity-50" />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Proxmox Nodes Status */}
          {nodes.length > 0 && (
            <Card>
              <CardHeader>
                <h3 className="text-lg font-semibold">Proxmox Cluster Status</h3>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {nodes.map((node) => (
                    <div key={node.name} className={`p-4 border rounded-lg ${node.online ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'}`}>
                      <div className="flex items-center justify-between mb-2">
                        <h4 className="font-medium">{node.name}</h4>
                        <span className={`px-2 py-1 text-xs rounded ${node.online ? 'bg-green-200 text-green-800' : 'bg-red-200 text-red-800'}`}>
                          {node.status}
                        </span>
                      </div>
                      {node.cpu_usage !== undefined && (
                        <div className="space-y-1 text-sm text-gray-600">
                          <div className="flex justify-between">
                            <span>CPU:</span>
                            <span>{(node.cpu_usage * 100).toFixed(1)}%</span>
                          </div>
                          {node.memory_total && node.memory_used && (
                            <div className="flex justify-between">
                              <span>Memory:</span>
                              <span>{((node.memory_used / node.memory_total) * 100).toFixed(1)}%</span>
                            </div>
                          )}
                        </div>
                      )}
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
      id: 'courses',
      label: 'Courses',
      content: (
        <Card>
          <CardHeader>
            <div className="flex justify-between items-center">
              <h3 className="text-lg font-semibold">All Courses</h3>
              <div className="flex space-x-2">
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<UserPlus className="h-4 w-4" />}
                  onClick={() => setShowEnrollModal(true)}
                >
                  Enroll Students
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  icon={<Plus className="h-4 w-4" />}
                  onClick={() => setShowCourseModal(true)}
                >
                  Create Course
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <LoadingSpinner text="Loading courses..." />
            ) : courses.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                No courses created yet
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Course Name</TableHead>
                    <TableHead>Semester</TableHead>
                    <TableHead>Year</TableHead>
                    <TableHead>Students</TableHead>
                    <TableHead>Instructor</TableHead>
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
                      <TableCell>{course.instructorName || 'Unassigned'}</TableCell>
                      <TableCell>
                        <div className="flex space-x-2">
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
      id: 'users',
      label: 'Users',
      content: (
        <Card>
          <CardHeader>
            <div className="flex justify-between items-center">
              <h3 className="text-lg font-semibold">All Users</h3>
              <div className="flex space-x-2">
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Users className="h-4 w-4" />}
                  onClick={() => setShowBulkUserModal(true)}
                >
                  Bulk Create
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  icon={<Plus className="h-4 w-4" />}
                  onClick={() => setShowUserModal(true)}
                >
                  Create User
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <LoadingSpinner text="Loading users..." />
            ) : users.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                No users found
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Username</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users.map((user) => (
                    <TableRow key={user.id}>
                      <TableCell className="font-medium">{user.username}</TableCell>
                      <TableCell>{user.first_name} {user.last_name}</TableCell>
                      <TableCell>{user.email}</TableCell>
                      <TableCell>
                        <span className={`px-2 py-1 text-xs rounded ${
                          user.role === 'admin' ? 'bg-red-100 text-red-800' :
                          user.role === 'instructor' ? 'bg-blue-100 text-blue-800' :
                          'bg-green-100 text-green-800'
                        }`}>
                          {user.role}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span className={`px-2 py-1 text-xs rounded ${
                          user.is_active ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'
                        }`}>
                          {user.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </TableCell>
                      <TableCell>
                        <div className="flex space-x-2">
                          <Button
                            size="sm"
                            variant="secondary"
                            icon={<Edit className="h-3 w-3" />}
                            onClick={() => openEditUser(user)}
                          >
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            icon={<Trash2 className="h-3 w-3" />}
                            onClick={() => handleDeleteUser(user.id)}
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
              <div className="flex space-x-2">
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Settings className="h-4 w-4" />}
                  onClick={() => setShowVMModal(true)}
                >
                  Form Mode
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  icon={<Plus className="h-4 w-4" />}
                  onClick={() => setShowYAMLModal(true)}
                >
                  Provision from YAML
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <h4 className="font-medium text-blue-900 mb-2">YAML-Based VM Provisioning</h4>
                <p className="text-sm text-blue-800 mb-3">
                  Create multiple VMs for students using a YAML specification. VMs are cloned from Proxmox templates and automatically configured.
                </p>
                <div className="bg-white border border-blue-300 rounded p-3 text-xs font-mono">
                  <pre className="text-gray-800">
{`---
names:
- student1
- student2
environments:
  - ubuntu_lab:
      amount: 1
      template: "ubuntu-22.04-template"
      type: "qemu"
      connection_type: "ssh"
      ssh_username: "ubuntu"
      ssh_password: "changeme"
class: "CS302"
node: "pve1"`}
                  </pre>
                </div>
              </div>

              {systemStats && systemStats.environments.total > 0 && (
                <div className="grid grid-cols-3 gap-4">
                  <div className="p-4 bg-gray-50 rounded-lg">
                    <p className="text-2xl font-bold text-gray-900">{systemStats.environments.total}</p>
                    <p className="text-sm text-gray-600">Total Environments</p>
                  </div>
                  <div className="p-4 bg-green-50 rounded-lg">
                    <p className="text-2xl font-bold text-green-900">{systemStats.environments.running}</p>
                    <p className="text-sm text-green-600">Running</p>
                  </div>
                  <div className="p-4 bg-gray-50 rounded-lg">
                    <p className="text-2xl font-bold text-gray-900">{systemStats.environments.stopped}</p>
                    <p className="text-sm text-gray-600">Stopped</p>
                  </div>
                </div>
              )}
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
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Admin Dashboard</h1>
          <p className="text-gray-600">
            Manage courses, users, and virtual machine resources
          </p>
        </div>

        <Tabs tabs={tabs} defaultTab="overview" />
      </main>

      {/* Create/Edit Course Modal */}
      <Modal
        isOpen={showCourseModal}
        onClose={() => {
          setShowCourseModal(false);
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
              value={courseForm.course_name}
              onChange={(e) => setCourseForm({ ...courseForm, course_name: e.target.value })}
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

          <div className="flex justify-end space-x-3 pt-4">
            <Button
              variant="secondary"
              onClick={() => {
                setShowCourseModal(false);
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

      {/* Create/Edit User Modal */}
      <Modal
        isOpen={showUserModal}
        onClose={() => {
          setShowUserModal(false);
          setSelectedUser(null);
          resetUserForm();
        }}
        title={selectedUser ? 'Edit User' : 'Create New User'}
        size="lg"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Username
            </label>
            <input
              type="text"
              value={userForm.username}
              onChange={(e) => setUserForm({ ...userForm, username: e.target.value })}
              disabled={!!selectedUser}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-unr-blue focus:border-unr-blue disabled:bg-gray-100"
              placeholder="username"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                First Name
              </label>
              <input
                type="text"
                value={userForm.first_name}
                onChange={(e) => setUserForm({ ...userForm, first_name: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-unr-blue focus:border-unr-blue"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Last Name
              </label>
              <input
                type="text"
                value={userForm.last_name}
                onChange={(e) => setUserForm({ ...userForm, last_name: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-unr-blue focus:border-unr-blue"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Email
            </label>
            <input
              type="email"
              value={userForm.email}
              onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-unr-blue focus:border-unr-blue"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Role
            </label>
            <select
              value={userForm.role}
              onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-unr-blue focus:border-unr-blue"
            >
              <option value="student">Student</option>
              <option value="instructor">Instructor</option>
              <option value="admin">Admin</option>
            </select>
          </div>

          <div className="flex justify-end space-x-3 pt-4">
            <Button
              variant="secondary"
              onClick={() => {
                setShowUserModal(false);
                setSelectedUser(null);
                resetUserForm();
              }}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={selectedUser ? handleUpdateUser : handleCreateUser}
            >
              {selectedUser ? 'Update User' : 'Create User'}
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
              value={vmForm.courseId || ''}
              onChange={(e) => setVMForm({ ...vmForm, courseId: parseInt(e.target.value) })}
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
              Proxmox Node
            </label>
            <select
              value={vmForm.node}
              onChange={(e) => handleNodeChange(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-unr-blue focus:border-unr-blue"
            >
              <option value="">Select a node</option>
              {nodes.map((node) => (
                <option key={node.name} value={node.name} disabled={!node.online}>
                  {node.name} ({node.online ? 'Online' : 'Offline'})
                </option>
              ))}
            </select>
          </div>

          {vmForm.templates.length > 0 && (
            <>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Template
                </label>
                <select
                  value={vmForm.selectedTemplate}
                  onChange={(e) => {
                    const template = vmForm.templates.find(t => t.name === e.target.value);
                    setVMForm({
                      ...vmForm,
                      selectedTemplate: e.target.value,
                      templateType: template?.type || 'qemu',
                    });
                  }}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-unr-blue focus:border-unr-blue"
                >
                  <option value="">Select a template</option>
                  {vmForm.templates.map((template) => (
                    <option key={template.vmid} value={template.name}>
                      {template.name} ({template.type.toUpperCase()})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Environment Name
                </label>
                <input
                  type="text"
                  value={vmForm.environmentName}
                  onChange={(e) => setVMForm({ ...vmForm, environmentName: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-unr-blue focus:border-unr-blue"
                  placeholder="e.g., Lab1-WebServer"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  VMs per Student
                </label>
                <input
                  type="number"
                  value={vmForm.amount}
                  onChange={(e) => setVMForm({ ...vmForm, amount: parseInt(e.target.value) })}
                  min="1"
                  max="10"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-unr-blue focus:border-unr-blue"
                />
              </div>
            </>
          )}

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
              disabled={!vmForm.courseId || !vmForm.selectedTemplate}
            >
              Provision VMs
            </Button>
          </div>
        </div>
      </Modal>

      {/* Enroll Students Modal */}
      <Modal
        isOpen={showEnrollModal}
        onClose={() => {
          setShowEnrollModal(false);
          resetEnrollForm();
        }}
        title="Enroll Students in Course"
        size="lg"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Select Course
            </label>
            <select
              value={enrollForm.courseId || ''}
              onChange={(e) => setEnrollForm({ ...enrollForm, courseId: parseInt(e.target.value) })}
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
              Student Usernames (comma-separated)
            </label>
            <textarea
              value={enrollForm.usernames}
              onChange={(e) => setEnrollForm({ ...enrollForm, usernames: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-unr-blue focus:border-unr-blue"
              rows={4}
              placeholder="student1, student2, student3"
            />
          </div>

          <div className="flex justify-end space-x-3 pt-4">
            <Button
              variant="secondary"
              onClick={() => {
                setShowEnrollModal(false);
                resetEnrollForm();
              }}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={handleEnrollStudents}
              disabled={!enrollForm.courseId || !enrollForm.usernames.trim()}
            >
              Enroll Students
            </Button>
          </div>
        </div>
      </Modal>

      {/* YAML Provisioning Modal */}
      <Modal
        isOpen={showYAMLModal}
        onClose={() => {
          setShowYAMLModal(false);
          setYamlContent('');
        }}
        title="Provision VMs from YAML"
        size="xl"
      >
        <div className="space-y-4">
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
            <p className="text-sm text-yellow-800">
              <strong>Note:</strong> This will clone VMs from Proxmox templates and may take several minutes.
              Ensure all students and the course exist before provisioning.
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              YAML Specification
            </label>
            <textarea
              value={yamlContent}
              onChange={(e) => setYamlContent(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-unr-blue focus:border-unr-blue font-mono text-sm"
              rows={16}
              placeholder={`---
names:
- student1
- student2
environments:
  - ubuntu_lab:
      amount: 1
      template: "ubuntu-22.04-template"
      type: "qemu"
      connection_type: "ssh"
      ssh_username: "ubuntu"
      ssh_password: "changeme"
class: "CS302"
node: "pve1"`}
            />
          </div>

          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
            <h4 className="text-sm font-medium text-blue-900 mb-2">YAML Format:</h4>
            <ul className="text-xs text-blue-800 space-y-1">
              <li><strong>names:</strong> List of student usernames</li>
              <li><strong>environments:</strong> List of environment configurations</li>
              <li><strong>template:</strong> Name of Proxmox template to clone</li>
              <li><strong>type:</strong> "qemu" for VMs or "lxc" for containers</li>
              <li><strong>connection_type:</strong> "ssh" or "vnc"</li>
              <li><strong>class:</strong> Course name (must exist)</li>
              <li><strong>node:</strong> Proxmox node name</li>
            </ul>
          </div>

          <div className="flex justify-end space-x-3 pt-4">
            <Button
              variant="secondary"
              onClick={() => {
                setShowYAMLModal(false);
                setYamlContent('');
              }}
              disabled={isProvisioning}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={handleYAMLProvisioning}
              disabled={!yamlContent.trim() || isProvisioning}
            >
              {isProvisioning ? 'Provisioning...' : 'Provision VMs'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Bulk User Creation Modal */}
      <Modal
        isOpen={showBulkUserModal}
        onClose={() => {
          setShowBulkUserModal(false);
          setBulkUserInput('');
        }}
        title="Bulk Create Users"
        size="lg"
      >
        <div className="space-y-4">
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
            <h4 className="text-sm font-medium text-blue-900 mb-2">CSV Format (one user per line):</h4>
            <p className="text-xs text-blue-800 font-mono">username,email,first_name,last_name,role</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              User Data (CSV)
            </label>
            <textarea
              value={bulkUserInput}
              onChange={(e) => setBulkUserInput(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-unr-blue focus:border-unr-blue font-mono text-sm"
              rows={10}
              placeholder={`jsmith,jsmith@example.com,John,Smith,student
jdoe,jdoe@example.com,Jane,Doe,student
profx,profx@example.com,Professor,Xavier,instructor`}
            />
            <p className="text-xs text-gray-500 mt-1">
              Role can be: student, instructor, or admin (defaults to student if omitted)
            </p>
          </div>

          <div className="flex justify-end space-x-3 pt-4">
            <Button
              variant="secondary"
              onClick={() => {
                setShowBulkUserModal(false);
                setBulkUserInput('');
              }}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={handleBulkUserCreation}
              disabled={!bulkUserInput.trim()}
            >
              Create Users
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
