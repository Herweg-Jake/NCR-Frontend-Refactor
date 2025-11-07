import { ChevronsLeft, ChevronDown, ChevronRight, Book, CheckSquare, Settings } from "lucide-react"
import { VMControl } from "../vm-control"
import { Course, Environment, Task } from "./vm-dashboard"
import { User } from "@/app/context/auth-context"
import UserProfile from "./user-profile"


interface SidebarComponentProps {
  user: User | null;
  courses: Course[];
  activeTab: "courses" | "tasks";
  setActiveTab: (tab: "courses" | "tasks") => void;
  toggleClassExpanded: (classId: number) => void;
  sidebarMinimized: boolean;
  setSidebarMinimized: (minimized: boolean) => void;
  selectedEnvironmentId: number | null;
  setSelectedEnvironmentId: (id: number | null) => void;
  tasks: Task[];
  toggleTaskCompletion: (taskId: number) => void;
  loading: boolean;
  vmDetails: {
    has_vm: boolean;
    message?: string;
    vm_details?: {
      id: number;
      name: string;
      status: string;
      vnc_url: string;
    };
  } | null;
  updateEnvironmentStatus: (environmentId: number, newStatus: "started" | "stopped" | "undefined" | "deleted" | "error") => void;
  selectedEnvironmentInfo: { environment: Environment; course: Course } | null;
}

export function SidebarComponent({
  user,
  courses,
  activeTab,
  setActiveTab,
  toggleClassExpanded,
  sidebarMinimized,
  setSidebarMinimized,
  selectedEnvironmentId,
  setSelectedEnvironmentId,
  tasks,
  toggleTaskCompletion,
  loading,
  vmDetails,
  updateEnvironmentStatus,
  selectedEnvironmentInfo
}: SidebarComponentProps) {
  // Get status color based on environment status
  const getStatusColor = (status: string) => {
    switch (status) {
      case "started":
        return "bg-green-500";
      case "stopped":
        return "bg-red-500";
      default:
        return "bg-gray-500";
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case "started":
        return "Running";
      case "stopped":
        return "Stopped";
      case "deleted":
        return "Deleted";
      default:
        return status.charAt(0).toUpperCase() + status.slice(1);
    }
  };

  return (
    <>
      <div 
        className={`${sidebarMinimized ? 'w-12' : 'w-1/4'} bg-white border-r border-gray-200 transition-all duration-300 ease-in-out flex flex-col h-[calc(100vh-64px)] overflow-y-auto sticky top-[64px]`}
      >      
        <div className={`${sidebarMinimized ? '' : 'p-4'} flex-grow min-h-0 flex flex-col`}>
          {!sidebarMinimized && (
            <>
              {/* tabs */}
              <div className="flex border-b border-gray-200 mb-4">
                <button
                  className={`px-4 py-2 text-sm font-medium flex-1 ${
                    activeTab === "courses"
                      ? "text-unr-blue border-b-2 border-unr-blue"
                      : "text-gray-500 hover:text-gray-700"
                  }`}
                  onClick={() => setActiveTab("courses")}
                >
                  Courses
                </button>
                <button
                  className={`px-4 py-2 text-sm font-medium flex-1 ${
                    activeTab === "tasks"
                      ? "text-unr-blue border-b-2 border-unr-blue"
                      : "text-gray-500 hover:text-gray-700"
                  }`}
                  onClick={() => setActiveTab("tasks")}
                >
                  Tasks
                </button>
              </div>
              
              {/* course tabs*/}
              <div className="flex flex-col h-full">
                <div className="flex-grow">
                  {activeTab === "courses" && (
                    <div className="space-y-2 overflow-y-auto">
                      {courses.length > 0 ? (
                        courses.map((course) => (
                          <div key={course.id} className="border border-gray-200 rounded-md overflow-hidden">
                            <div 
                              className="flex items-center justify-between p-3 bg-blue-50 cursor-pointer"
                              onClick={() => toggleClassExpanded(course.id)}
                            >
                              <div>
                                <h3 className="font-medium text-unr-blue">{course.name}</h3>
                                <p className="text-sm text-gray-600">{course.semester} {course.year}</p>
                              </div>
                              <div>
                                {course.expanded ? (
                                  <ChevronDown size={18} className="text-gray-500" />
                                ) : (
                                  <ChevronRight size={18} className="text-gray-500" />
                                )}
                              </div>
                            </div>
                            
                            {/* course envs */}
                            {course.expanded && (
                              <div className="bg-white">
                                {course.environments.length > 0 ? (
                                  course.environments.map((env) => (
                                    <div 
                                      key={env.id} 
                                      className={`flex items-center p-3 border-t border-gray-100 cursor-pointer hover:bg-blue-50 ${
                                        selectedEnvironmentId === env.id ? "bg-blue-100" : ""
                                      }`}
                                      onClick={() => setSelectedEnvironmentId(env.id)}
                                    >
                                      <div className={`w-3 h-3 rounded-full mr-2 ${getStatusColor(env.status)}`}></div>
                                      <div className="flex-1">
                                        <span className="text-sm font-medium">{env.name}</span>
                                        <div className="flex items-center mt-1">
                                          <p className="text-xs text-gray-500">{getStatusText(env.status)}</p>
                                          <span className="text-xs ml-2 px-1.5 py-0.5 rounded-full bg-gray-100 text-gray-600">
                                            {env.vm_type}
                                          </span>
                                        </div>
                                      </div>
                                    </div>
                                  ))
                                ) : (
                                  <div className="p-3 text-center text-gray-500 text-sm">
                                    No environments found
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        ))
                      ) : (
                        <div className="text-center py-8">
                          <p className="text-gray-500">No courses found</p>
                        </div>
                      )}
                    </div>
                  )}
                  
                  {/* task tab */}
                  {activeTab === "tasks" && (
                    <div className="overflow-y-auto">
                      {selectedEnvironmentId ? (
                        (() => {
                          let selectedEnv: Environment | undefined;
                          for (const course of courses) {
                            selectedEnv = course.environments.find(env => env.id === selectedEnvironmentId);
                            if (selectedEnv) break;
                          }
                          
                          if (selectedEnv?.vm_type === "sandbox") {
                            return (
                              <div className="text-center py-8">
                                <p className="text-gray-500">This is a sandbox environment.</p>
                                <p className="text-gray-500 text-sm mt-1">No tasks are assigned.</p>
                              </div>
                            );
                          }
                          
                          // for lab VMs, show task list
                          const environmentTasks = tasks.filter(task => task.environmentId === selectedEnvironmentId);
                          
                          if (environmentTasks.length === 0) {
                            return (
                              <div className="text-center py-8">
                                <p className="text-gray-500">No tasks found for this environment.</p>
                              </div>
                            );
                          }
                          
                          return (
                            <div>
                              <h3 className="font-medium text-unr-blue mb-3">
                                {selectedEnv?.name} Tasks
                              </h3>
                              <div className="space-y-2">
                                {environmentTasks.map(task => (
                                  <div 
                                    key={task.id}
                                    className="flex items-start p-3 border border-gray-200 rounded-md cursor-pointer hover:bg-blue-50"
                                    onClick={() => toggleTaskCompletion(task.id)}
                                  >
                                    <div className={`mt-0.5 w-5 h-5 rounded border flex items-center justify-center mr-3 ${
                                      task.completed 
                                        ? "bg-green-100 border-green-500 text-green-500" 
                                        : "border-gray-300"
                                    }`}>
                                      {task.completed && (
                                        <CheckSquare className="w-3 h-3" />
                                      )}
                                    </div>
                                    <div>
                                      <p className="text-sm font-medium">{task.title}</p>
                                      <p className="text-xs text-gray-500 mt-1">
                                        {task.completed ? "Completed" : "Pending"}
                                      </p>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          );
                        })()
                      ) : (
                        <div className="text-center py-8">
                          <p className="text-gray-500">Select an environment to view tasks.</p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
                {/* VM Controls in sidebar */}
                {!sidebarMinimized && !loading && vmDetails?.has_vm && selectedEnvironmentInfo && (
                  <VMControl 
                    environmentId={selectedEnvironmentId}
                    status={selectedEnvironmentInfo.environment.status}
                    name={selectedEnvironmentInfo.environment.name}
                    onStatusChange={updateEnvironmentStatus}
                  />
                )}
                {/* user profile */}
                  <UserProfile
                    className="mt-auto pt-4 border-t border-gray-200"
                    user={user}
                    onLogout={() => {
                      const form = document.createElement("form");
                      form.method = "POST";
                      form.action = "/api/v1/auth/logout";
                      document.body.appendChild(form);
                      form.submit();
                    }}
                    onOpenSettings={() => {/* open settings */}}
                  />
              </div>
            </>
          )}

          {/* minimized sidebar */}
          {sidebarMinimized && (
            <div className="flex flex-col items-center space-y-4 mt-4">
              <button
                className={`p-2 rounded ${activeTab === "courses" ? "bg-blue-100 text-unr-blue" : "text-gray-500 hover:text-gray-700"}`}
                onClick={() => {
                  setActiveTab("courses");
                  setSidebarMinimized(false);
                }}
                title="Courses"
              >
                <Book size={20} />
              </button>
              <button
                className={`p-2 rounded ${activeTab === "tasks" ? "bg-blue-100 text-unr-blue" : "text-gray-500 hover:text-gray-700"}`}
                onClick={() => {
                  setActiveTab("tasks");
                  setSidebarMinimized(false);
                }}
                title="Tasks"
              >
                <CheckSquare size={20} />
              </button>
            
              {/* settings */}
              <button
                className="p-2 rounded text-gray-500 hover:text-gray-700 hover:bg-gray-100"
                title="Settings"
              >
                <Settings size={20} />
              </button>
              
              {/* account */}
              <button
                className="p-2 rounded text-gray-500 hover:text-gray-700 hover:bg-gray-100"
                title="Account"
                onClick={() => setSidebarMinimized(false)}
              >
                <div className="w-6 h-6 rounded-full bg-unr-blue text-white flex items-center justify-center font-bold text-xs">
                  {user?.username?.[0]?.toUpperCase() || "U"}
                </div>
              </button>
            </div>
          )}
        </div>
      </div>
      
      <div 
        className={`absolute top-1/2 -translate-y-1/2 z-20 transition-all duration-300 ease-in-out ${
          sidebarMinimized ? 'left-12' : 'left-1/4'
        }`}
      >
        <button 
          className="flex items-center justify-center w-6 h-24 bg-unr-blue text-white border border-gray-300 rounded-r-md hover:bg-[#002855] transition-colors shadow-md"
          onClick={() => setSidebarMinimized(!sidebarMinimized)}
          aria-label={sidebarMinimized ? "Expand sidebar" : "Minimize sidebar"}
        >
          {sidebarMinimized ? (
            <ChevronRight size={18} />
          ) : (
            <ChevronsLeft size={18} />
          )}
        </button>
      </div>
    </>
  );
}