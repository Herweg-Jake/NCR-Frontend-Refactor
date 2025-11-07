"use client";

import { useState, useEffect, useRef, useCallback } from "react"
import { SidebarComponent } from "./sidebar-component"
import { VMStatusDisplay } from "./vm-status-display"
import { TaskDescriptionPanel } from "./task-desc-panel"
import { User } from "@/app/context/auth-context"

// Types
export interface Environment {
  id: number;
  name: string;
  status: "started" | "stopped" | "undefined" | "deleted" | "error";
  vm_type: string;
  ip_address?: string;
  vmid: number;
  last_accessed?: string;
  node?: string | null;
}

export interface Course {
  id: number;
  name: string;
  semester: string;
  year: number;
  environments: Environment[];
  expanded?: boolean;
}

export interface Task {
  id: number;
  title: string;
  completed: boolean;
  environmentId: number;
}

interface VMResponse {
  has_vm: boolean;
  message?: string;
  vm_details?: {
    id: number;
    name: string;
    status: string;
    vnc_url: string;
  };
}

interface CoursesResponse {
  courses: Course[];
}

interface WebSocketMessage {
  type: string;
  data?: {
    environment_id: number;
    status: string;
    action?: string;
    instructor_action?: boolean;
    instructor_id?: number;
    student_id?: number;
    course_id?: number;
    vm_info?: {
      status: string;
      type: string;
      node: string;
      name: string;
      uptime: number;
    };
  };
}

interface VMDashboardProps {
  user: User | null;
}

// Mock tasks for demonstration
const mockTasks: Task[] = [
  { id: 1, title: "Configure firewall rules", completed: false, environmentId: 101 },
  { id: 2, title: "Run network scan", completed: true, environmentId: 201 },
  { id: 3, title: "Identify vulnerabilities", completed: false, environmentId: 201 },
];

export function VMDashboard({ user }: VMDashboardProps) {
  const [vmDetails, setVmDetails] = useState<VMResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [courses, setCourses] = useState<Course[]>([])
  const [activeTab, setActiveTab] = useState<"courses" | "tasks">("courses")
  const [selectedEnvironmentId, setSelectedEnvironmentId] = useState<number | null>(null)
  const [tasks, setTasks] = useState<Task[]>(mockTasks)
  const [sidebarMinimized, setSidebarMinimized] = useState(false)
  const [showTaskDescription, setShowTaskDescription] = useState(false)
  const [iframeKey, setIframeKey] = useState<number>(0)
  const [vmConnecting, setVmConnecting] = useState<boolean>(false)
  const [wsConnected, setWsConnected] = useState<boolean>(false)

  // Refs
  const dataFetchedRef = useRef<boolean>(false)
  const wsRef = useRef<WebSocket | null>(null)
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  const pingIntervalRef = useRef<NodeJS.Timeout | null>(null)
  const reconnectAttempts = useRef<number>(0)

  // WebSocket connection management
  const connectWebSocket = useCallback(() => {
    if (!user || wsRef.current?.readyState === WebSocket.OPEN) {
      return;
    }

    // Clean up existing connection
    if (wsRef.current) {
      wsRef.current.close();
    }

    // For WebSocket, we can include token in query params as browsers don't easily support headers
    const cookies = document.cookie.split(/;\s*/); // Split by semicolon with optional space
    let token = null;
    
    for (const cookie of cookies) {
      const [name, value] = cookie.split('=');
      // Look for ws_token instead of access_token (which is httpOnly)
      if (name === 'ws_token' && value) {
        token = value;
        break;
      }
    }

    // Debug logging
    if (!token && user) {
      console.log('Available cookies:', document.cookie);
      console.log('Parsed cookies:', cookies);
    }

    if (!token) {
      // Don't log error if user is not authenticated yet
      if (user) {
        console.error('No access token found for WebSocket connection');
      }
      return;
    }

    // Create WebSocket connection
    const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    
    // Determine the WebSocket URL based on environment
    let wsUrl: string;
    if (process.env.NODE_ENV === 'development') {
      // In development, connect directly to backend with token in query
      wsUrl = `${wsProtocol}//10.10.0.100:8000/api/v1/ws?token=${encodeURIComponent(token)}`;
    } else {
      // In production, use the same host with token in query
      wsUrl = `${wsProtocol}//${window.location.host}/api/v1/ws?token=${encodeURIComponent(token)}`;
    }
    
    console.log('Connecting to WebSocket at:', wsUrl.replace(token, 'TOKEN_HIDDEN'));
    
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      console.log('WebSocket connected');
      setWsConnected(true);
      reconnectAttempts.current = 0;
      
      // Start ping interval to keep connection alive
      pingIntervalRef.current = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'ping' }));
        }
      }, 30000); // Ping every 30 seconds
    };

    ws.onmessage = (event) => {
      try {
        const message: WebSocketMessage = JSON.parse(event.data);
        
        // Handle VM status updates
        if (message.type === 'vm_status_update' && message.data) {
          const { environment_id, status } = message.data;
          console.log(`WebSocket: Environment ${environment_id} status changed to ${status}`);
          
          // Update the specific environment status
          setCourses(prevCourses => {
            const newCourses = [...prevCourses];
            
            for (const course of newCourses) {
              const envIndex = course.environments.findIndex(env => env.id === environment_id);
              
              if (envIndex !== -1) {
                course.environments[envIndex] = {
                  ...course.environments[envIndex],
                  status: status as Environment['status']
                };
                break;
              }
            }
            
            return newCourses;
          });
          
          // Update vmDetails if it's the selected environment
          if (environment_id === selectedEnvironmentId && vmDetails?.vm_details) {
            setVmDetails(prev => prev ? ({
              ...prev,
              vm_details: {
                ...prev.vm_details!,
                status: status
              }
            }) : prev);
          }
        }
      } catch (error) {
        console.error('Error parsing WebSocket message:', error);
      }
    };

    ws.onclose = (event) => {
      console.log('WebSocket disconnected', event.code, event.reason);
      setWsConnected(false);
      wsRef.current = null;
      
      // Clear ping interval
      if (pingIntervalRef.current) {
        clearInterval(pingIntervalRef.current);
        pingIntervalRef.current = null;
      }
      
      // Check close codes to understand the issue
      if (event.code === 1006) {
        console.error('WebSocket closed abnormally - check if backend WebSocket endpoint is accessible');
      } else if (event.code === 1008) {
        console.error('WebSocket closed - authentication failed');
      }
      
      // Attempt reconnection if not a normal closure
      if (event.code !== 1000 && reconnectAttempts.current < 5) {
        const delay = 3000 * Math.pow(2, reconnectAttempts.current); // Exponential backoff
        console.log(`Reconnecting WebSocket in ${delay}ms (attempt ${reconnectAttempts.current + 1}/5)`);
        
        reconnectTimeoutRef.current = setTimeout(() => {
          reconnectAttempts.current += 1;
          connectWebSocket();
        }, delay);
      }
    };

    ws.onerror = () => {
      console.error('WebSocket error occurred. Check network tab for details.');
      // WebSocket errors don't provide much detail, check onclose for more info
    };
  }, [user, selectedEnvironmentId, vmDetails]);

  // Cleanup WebSocket on unmount
  const disconnectWebSocket = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }
    
    if (pingIntervalRef.current) {
      clearInterval(pingIntervalRef.current);
      pingIntervalRef.current = null;
    }
    
    if (wsRef.current) {
      wsRef.current.close(1000, 'User disconnected');
      wsRef.current = null;
    }
    
    setWsConnected(false);
  }, []);

  // Update environment status manually (for VM controls)
  const updateEnvironmentStatus = useCallback((environmentId: number, newStatus: Environment['status']) => {
    console.log(`Manual update: Environment ${environmentId} to status ${newStatus}`);
    
    setCourses(prevCourses => {
      const newCourses = [...prevCourses];
      
      for (const course of newCourses) {
        const envIndex = course.environments.findIndex(env => env.id === environmentId);
        
        if (envIndex !== -1) {
          course.environments[envIndex].status = newStatus;
          break;
        }
      }
      
      return newCourses;
    });
  }, []);

  // Initial data fetch
  useEffect(() => {
    const fetchData = async () => {
      if (dataFetchedRef.current) return;
      
      try {
        setLoading(true);
        setError("");
        
        const [vmResponse, envResponse] = await Promise.all([
          fetch("/api/v1/vm/user-vm", { credentials: "include" }),
          fetch("/api/v1/vm/user-environments", { credentials: "include" })
        ]);
        
        if (!vmResponse.ok) {
          const errorText = await vmResponse.text();
          throw new Error(`Failed to fetch VM details: ${vmResponse.status} ${errorText}`);
        }
        
        if (!envResponse.ok) {
          const errorText = await envResponse.text();
          throw new Error(`Failed to fetch environments: ${envResponse.status} ${errorText}`);
        }
        
        const vmData: VMResponse = await vmResponse.json();
        const envData: CoursesResponse = await envResponse.json();
        
        setVmDetails(vmData);
        
        const transformedCourses = envData.courses.map(course => ({
          id: course.id,
          name: course.name,
          semester: course.semester,
          year: course.year,
          expanded: true,
          environments: course.environments.map(env => ({
            id: env.id,
            name: env.name,
            status: env.status as Environment['status'],
            vm_type: env.vm_type,
            ip_address: env.ip_address,
            vmid: env.vmid,
            last_accessed: env.last_accessed,
            node: env.node || null
          }))
        }));
        
        setCourses(transformedCourses);
        
        if (transformedCourses.length > 0 && transformedCourses[0].environments.length > 0) {
          setSelectedEnvironmentId(transformedCourses[0].environments[0].id);
        }
        
        dataFetchedRef.current = true;
      } catch (err) {
        console.error("Error fetching data:", err);
        setError(err instanceof Error ? err.message : "Unknown error occurred");
      } finally {
        setLoading(false);
      }
    };
    
    if (user && !dataFetchedRef.current) {
      fetchData();
    }
  }, [user]);

  // Connect WebSocket when user is available and data is fetched
  useEffect(() => {
    if (user && dataFetchedRef.current) {
      // Add a longer delay to ensure cookies are properly set
      const timer = setTimeout(() => {
        connectWebSocket();
      }, 500); // Increased from 100ms to 500ms
      
      return () => {
        clearTimeout(timer);
        disconnectWebSocket();
      };
    }
    
    return () => {
      disconnectWebSocket();
    };
  }, [user, connectWebSocket, disconnectWebSocket]); // Added dependencies

  // VM readiness polling (for initial connection after start)
  const pollVmReadiness = useCallback(async () => {
    let attempts = 0;
    const maxAttempts = 20;
    
    const checkReady = async () => {
      try {
        if (!selectedEnvironmentId) {
          setVmConnecting(false);
          return;
        }
        
        const response = await fetch(`/api/v1/vm/status/${selectedEnvironmentId}`, {
          credentials: "include"
        });
        
        if (response.ok) {
          const data = await response.json();
          
          if (data.status === "started") {
            setVmConnecting(false);
            setIframeKey(prev => prev + 1);
            return;
          }
        }
        
        attempts++;
        if (attempts >= maxAttempts) {
          setVmConnecting(false);
          return;
        }
        
        setTimeout(checkReady, 3000);
      } catch (error) {
        console.error("Error checking VM readiness:", error);
        setVmConnecting(false);
      }
    };
    
    setTimeout(checkReady, 3000);
  }, [selectedEnvironmentId]);

  // UI helper functions
  const toggleTaskDescription = useCallback(() => {
    setShowTaskDescription(prev => !prev);
  }, []);

  const toggleClassExpanded = useCallback((classId: number) => {
    setCourses(courses => courses.map(c => 
      c.id === classId ? { ...c, expanded: !c.expanded } : c
    ));
  }, []);

  const toggleTaskCompletion = useCallback((taskId: number) => {
    setTasks(tasks => tasks.map(task => 
      task.id === taskId ? { ...task, completed: !task.completed } : task
    ));
  }, []);

  const getSelectedEnvironment = useCallback(() => {
    if (!selectedEnvironmentId) return null;
    
    for (const course of courses) {
      const env = course.environments.find(e => e.id === selectedEnvironmentId);
      if (env) {
        return { environment: env, course: course };
      }
    }
    
    return null;
  }, [courses, selectedEnvironmentId]);

  const selectedEnvironmentInfo = getSelectedEnvironment();

  return (
    <div className="min-h-screen flex flex-col">
      <div className="bg-unr-blue text-white p-4 sticky top-0 z-50">
        <div className="flex justify-between items-center">
          <h1 className="text-xl font-bold">Nevada Cyber Range VM</h1>
          <div className="flex items-center space-x-4">
            {user && <p className="text-sm">Logged in as: {user.username}</p>}
            {wsConnected ? (
              <div className="flex items-center">
                <div className="w-2 h-2 bg-green-400 rounded-full mr-2"></div>
                <span className="text-xs">Live Updates</span>
              </div>
            ) : (
              <div className="flex items-center">
                <div className="w-2 h-2 bg-yellow-400 rounded-full mr-2"></div>
                <span className="text-xs">Connecting...</span>
              </div>
            )}
          </div>
        </div>
      </div>
      
      <div className="flex flex-1">
        <SidebarComponent 
          user={user}
          courses={courses}
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          toggleClassExpanded={toggleClassExpanded}
          sidebarMinimized={sidebarMinimized}
          setSidebarMinimized={setSidebarMinimized}
          selectedEnvironmentId={selectedEnvironmentId}
          setSelectedEnvironmentId={setSelectedEnvironmentId}
          tasks={tasks}
          toggleTaskCompletion={toggleTaskCompletion}
          loading={loading}
          vmDetails={vmDetails}
          updateEnvironmentStatus={updateEnvironmentStatus}
          selectedEnvironmentInfo={selectedEnvironmentInfo}
        />
        
        <VMStatusDisplay 
          loading={loading}
          error={error}
          vmDetails={vmDetails}
          selectedEnvironmentInfo={selectedEnvironmentInfo}
          vmConnecting={vmConnecting}
          setVmConnecting={setVmConnecting}
          pollVmReadiness={pollVmReadiness}
          iframeKey={iframeKey}
          selectedEnvironmentId={selectedEnvironmentId}
          updateEnvironmentStatus={updateEnvironmentStatus}
          showTaskDescription={showTaskDescription}
          toggleTaskDescription={toggleTaskDescription}
        />
      </div>
      
      {showTaskDescription && selectedEnvironmentInfo && (
        <TaskDescriptionPanel 
          toggleTaskDescription={toggleTaskDescription}
          selectedEnvironmentInfo={selectedEnvironmentInfo}
        />
      )}
    </div>
  );
}