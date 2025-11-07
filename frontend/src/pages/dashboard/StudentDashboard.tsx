import React, { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useVMList } from '@/hooks/useVMList';
import { Header } from '@/components/common/Header/Header';
import { VMList } from '@/components/vm/VMList/VMList';
import { VMEnvironmentSelector } from '@/components/vm/VMEnvironmentSelector/VMEnvironmentSelector';
import { VMConsole } from '@/components/vm/VMConsole/VMConsole';
import { Card, CardHeader, CardContent } from '@/components/common/Card/Card';
import { Tabs } from '@/components/common/Tabs/Tabs';
import { VM } from '@/types/vm';
import { Task } from '@/types/task';
import { CheckCircle, Circle, ChevronRight, ChevronDown } from 'lucide-react';

export const StudentDashboard: React.FC = () => {
  const { user } = useAuth();
  const [selectedEnvironmentId, setSelectedEnvironmentId] = useState<number | undefined>();
  const [selectedVM, setSelectedVM] = useState<VM | null>(null);
  const [tasks, setTasks] = useState<Task[]>([
    { id: 1, title: 'Initialize the network interfaces', completed: false, environmentId: 1, order: 1 },
    { id: 2, title: 'Configure firewall rules', completed: false, environmentId: 1, order: 2 },
    { id: 3, title: 'Set up monitoring tools', completed: false, environmentId: 1, order: 3 },
  ]);
  const [expandedCourse, setExpandedCourse] = useState<number | null>(null);

  const { vms, environments, isLoading } = useVMList(selectedEnvironmentId);

  // Auto-select first environment
  useEffect(() => {
    if (environments.length > 0 && !selectedEnvironmentId) {
      setSelectedEnvironmentId(environments[0].id);
    }
  }, [environments, selectedEnvironmentId]);

  const handleTaskToggle = (taskId: number) => {
    setTasks(tasks.map(task =>
      task.id === taskId ? { ...task, completed: !task.completed } : task
    ));
  };

  const selectedEnvironment = environments.find(env => env.id === selectedEnvironmentId);
  const environmentTasks = tasks.filter(task => task.environmentId === selectedEnvironmentId);
  const completedTasks = environmentTasks.filter(task => task.completed).length;
  const taskProgress = environmentTasks.length > 0 
    ? (completedTasks / environmentTasks.length) * 100 
    : 0;

  const tabs = [
    {
      id: 'vms',
      label: 'Virtual Machines',
      content: (
        <div className="space-y-6">
          {/* Environment Selector */}
          <VMEnvironmentSelector
            environments={environments}
            selectedId={selectedEnvironmentId}
            onChange={setSelectedEnvironmentId}
            isLoading={isLoading}
          />

          {/* VM List */}
          <VMList
            vms={vms}
            isLoading={isLoading}
            onVMConsoleOpen={setSelectedVM}
            emptyMessage="No VMs assigned for this environment"
          />
        </div>
      ),
    },
    {
      id: 'tasks',
      label: 'Lab Tasks',
      content: (
        <div className="space-y-4">
          {selectedEnvironment ? (
            <>
              {/* Progress Bar */}
              <Card>
                <CardContent className="p-4">
                  <div className="flex justify-between items-center mb-2">
                    <h3 className="font-medium">Overall Progress</h3>
                    <span className="text-sm text-gray-600">
                      {completedTasks} of {environmentTasks.length} completed
                    </span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className="bg-green-600 h-2 rounded-full transition-all duration-300"
                      style={{ width: `${taskProgress}%` }}
                    />
                  </div>
                </CardContent>
              </Card>

              {/* Task List */}
              <Card>
                <CardHeader>
                  <h3 className="text-lg font-semibold">Tasks for {selectedEnvironment.name}</h3>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {environmentTasks.length > 0 ? (
                      environmentTasks.map(task => (
                        <div
                          key={task.id}
                          className="flex items-start space-x-3 p-3 hover:bg-gray-50 rounded-lg cursor-pointer"
                          onClick={() => handleTaskToggle(task.id)}
                        >
                          {task.completed ? (
                            <CheckCircle className="h-5 w-5 text-green-600 mt-0.5 flex-shrink-0" />
                          ) : (
                            <Circle className="h-5 w-5 text-gray-400 mt-0.5 flex-shrink-0" />
                          )}
                          <div className="flex-1">
                            <p className={`${task.completed ? 'line-through text-gray-500' : 'text-gray-900'}`}>
                              {task.title}
                            </p>
                            {task.description && (
                              <p className="text-sm text-gray-600 mt-1">{task.description}</p>
                            )}
                          </div>
                        </div>
                      ))
                    ) : (
                      <p className="text-gray-500 text-center py-4">No tasks for this environment</p>
                    )}
                  </div>
                </CardContent>
              </Card>
            </>
          ) : (
            <p className="text-gray-500 text-center py-8">Select an environment to view tasks</p>
          )}
        </div>
      ),
    },
    {
      id: 'resources',
      label: 'Resources',
      content: (
        <div className="grid gap-4">
          <Card>
            <CardHeader>
              <h3 className="text-lg font-semibold">Course Materials</h3>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <a href="#" className="flex items-center justify-between p-3 hover:bg-gray-50 rounded-lg">
                  <span className="text-unr-blue hover:underline">Lab Manual - Network Security</span>
                  <ChevronRight className="h-4 w-4 text-gray-400" />
                </a>
                <a href="#" className="flex items-center justify-between p-3 hover:bg-gray-50 rounded-lg">
                  <span className="text-unr-blue hover:underline">Firewall Configuration Guide</span>
                  <ChevronRight className="h-4 w-4 text-gray-400" />
                </a>
                <a href="#" className="flex items-center justify-between p-3 hover:bg-gray-50 rounded-lg">
                  <span className="text-unr-blue hover:underline">Video Tutorial - VM Basics</span>
                  <ChevronRight className="h-4 w-4 text-gray-400" />
                </a>
              </div>
            </CardContent>
          </Card>
        </div>
      ),
    },
  ];

  return (
    <div className="min-h-screen bg-gray-50">
      <Header />
      
      <main className="container mx-auto px-4 py-8">
        {/* Welcome Section */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">
            Welcome back, {user?.name || user?.username}!
          </h1>
          <p className="text-gray-600">
            Manage your virtual machines and complete lab assignments
          </p>
        </div>

        {/* Main Content Tabs */}
        <Tabs tabs={tabs} defaultTab="vms" />
      </main>

      {/* VM Console Modal */}
      {selectedVM && (
        <VMConsole
          vm={selectedVM}
          onClose={() => setSelectedVM(null)}
        />
      )}
    </div>
  );
};