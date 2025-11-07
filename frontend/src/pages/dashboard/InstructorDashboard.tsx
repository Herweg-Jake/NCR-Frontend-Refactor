import React, { useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useCourse } from '@/hooks/useCourse';
import { Header } from '@/components/common/Header/Header';
import { Card, CardHeader, CardContent } from '@/components/common/Card/Card';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/common/Table/Table';
import { StatusBadge } from '@/components/common/StatusBadge/StatusBadge';
import { Button } from '@/components/common/Button/Button';
import { Tabs } from '@/components/common/Tabs/Tabs';
import { VM, VMStatus } from '@/types/vm';
import { Users, Monitor, Activity, ChevronDown, ChevronRight } from 'lucide-react';

export const InstructorDashboard: React.FC = () => {
  const { user } = useAuth();
  const { courses, isLoading } = useCourse();
  const [selectedCourseId, setSelectedCourseId] = useState<number | null>(null);
  const [expandedStudent, setExpandedStudent] = useState<string | null>(null);

  // Mock data for demonstration - replace with real API calls
  const [studentVMs] = useState<{ [key: string]: VM[] }>({
    'student1': [
      { id: '1', vmid: 101, name: 'student1-web', status: 'running', type: 'qemu', node: 'node1', cpu: 0.15, memory: 1073741824, maxmem: 2147483648 },
      { id: '2', vmid: 102, name: 'student1-db', status: 'stopped', type: 'qemu', node: 'node1' },
    ],
    'student2': [
      { id: '3', vmid: 201, name: 'student2-web', status: 'running', type: 'qemu', node: 'node2', cpu: 0.25, memory: 1073741824, maxmem: 2147483648 },
    ],
  });

  const students = Object.keys(studentVMs);
  const totalVMs = Object.values(studentVMs).flat().length;
  const runningVMs = Object.values(studentVMs).flat().filter(vm => vm.status === 'running').length;

  const tabs = [
    {
      id: 'overview',
      label: 'Overview',
      content: (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-600 mb-1">Total Students</p>
                  <p className="text-3xl font-bold text-gray-900">{students.length}</p>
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
                    {runningVMs} / {totalVMs}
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
                  <p className="text-sm text-gray-600 mb-1">Courses</p>
                  <p className="text-3xl font-bold text-gray-900">{courses.length}</p>
                </div>
                <Activity className="h-10 w-10 text-purple-600 opacity-50" />
              </div>
            </CardContent>
          </Card>
        </div>
      ),
    },
    {
      id: 'students',
      label: 'Student VMs',
      content: (
        <Card>
          <CardHeader>
            <h3 className="text-lg font-semibold">Student Virtual Machines</h3>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {students.map(studentId => (
                <div key={studentId} className="border rounded-lg">
                  <div
                    className="flex items-center justify-between p-4 cursor-pointer hover:bg-gray-50"
                    onClick={() => setExpandedStudent(expandedStudent === studentId ? null : studentId)}
                  >
                    <div className="flex items-center space-x-3">
                      {expandedStudent === studentId ? (
                        <ChevronDown className="h-5 w-5 text-gray-400" />
                      ) : (
                        <ChevronRight className="h-5 w-5 text-gray-400" />
                      )}
                      <span className="font-medium">{studentId}</span>
                      <span className="text-sm text-gray-500">
                        ({studentVMs[studentId].length} VMs)
                      </span>
                    </div>
                    <div className="flex space-x-2">
                      {studentVMs[studentId].map(vm => (
                        <StatusBadge key={vm.id} status={vm.status} size="sm" />
                      ))}
                    </div>
                  </div>

                  {expandedStudent === studentId && (
                    <div className="border-t px-4 pb-4">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>VM Name</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Type</TableHead>
                            <TableHead>Node</TableHead>
                            <TableHead>Actions</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {studentVMs[studentId].map(vm => (
                            <TableRow key={vm.id}>
                              <TableCell className="font-medium">{vm.name}</TableCell>
                              <TableCell>
                                <StatusBadge status={vm.status} size="sm" />
                              </TableCell>
                              <TableCell>{vm.type.toUpperCase()}</TableCell>
                              <TableCell>{vm.node}</TableCell>
                              <TableCell>
                                <Button size="sm" variant="secondary">
                                  View Console
                                </Button>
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
          </CardContent>
        </Card>
      ),
    },
    {
      id: 'courses',
      label: 'My Courses',
      content: (
        <div className="grid gap-4">
          {courses.map(course => (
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
                    <p className="text-2xl font-bold">{course.studentCount || 0}</p>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="flex justify-between items-center">
                  <span className="text-sm text-gray-600">
                    {course.environments.length} environments configured
                  </span>
                  <Button size="sm" variant="primary">
                    Manage Course
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ),
    },
  ];

  return (
    <div className="min-h-screen bg-gray-50">
      <Header />

      <main className="container mx-auto px-4 py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">
            Instructor Dashboard
          </h1>
          <p className="text-gray-600">
            Monitor student progress and manage virtual machines
          </p>
        </div>

        <Tabs tabs={tabs} defaultTab="overview" />
      </main>
    </div>
  );
};