"use client"

import { useState, useEffect } from "react"
import { AlertCircle, Users, Server, Calendar, ChevronLeft, Laptop, Activity, Play, Square} from "lucide-react"
import { useCSRF } from "@/hooks/useCSRF"

interface Course {
  id: number
  name: string
  semester: string
  year: number
  student_count: number
  running_vm_count: number
}

interface Student {
  id: number
  username: string
  name: string
  email: string
  environments: Environment[]
}

interface Environment {
  id: number
  name: string
  status: "started" | "stopped" | "undefined" | "deleted" | "error"
  vm_type: string
  ip_address?: string
  vmid: number
  created_date: string
  last_accessed?: string
  uptime_metrics: {
    uptime_hours: number
    days_active: number
    avg_usage_hours_per_day: number
    last_7_days_usage_hours: number
  }
}

interface CourseDetails {
  course: {
    id: number
    name: string
    semester: string
    year: number
  }
  students: Student[]
}

export function InstructorCoursesView() {
  const [courses, setCourses] = useState<Course[]>([])
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null)
  const [courseDetails, setCourseDetails] = useState<CourseDetails | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [actionLoading, setActionLoading] = useState<string | null>(null)
  const { fetchWithCSRF } = useCSRF()

  // Fetch instructor courses
  useEffect(() => {
    const fetchCourses = async () => {
      try {
        setLoading(true)
        setError(null)
        
        const response = await fetch("/api/v1/instructor/courses", {
          credentials: "include"
        });
        
        if (!response.ok) {
          throw new Error(`Failed to fetch courses: ${response.status}`);
        }
        
        const data = await response.json();
        setCourses(data.courses);
      } catch (err) {
        console.error("Error fetching courses:", err);
        setError(err instanceof Error ? err.message : "Unknown error occurred");
      } finally {
        setLoading(false);
      }
    }
    
    fetchCourses()
  }, [])

  // Fetch course details when a course is selected
  useEffect(() => {
    const fetchCourseDetails = async () => {
      if (!selectedCourse) {
        setCourseDetails(null);
        return;
      }
      
      try {
        setLoading(true);
        setError(null);
        
        const response = await fetch(`/api/v1/instructor/course/${selectedCourse.id}/students`, {
          credentials: "include"
        });
        
        if (!response.ok) {
          throw new Error(`Failed to fetch course details: ${response.status}`);
        }
        
        const data = await response.json();
        setCourseDetails(data);
      } catch (err) {
        console.error("Error fetching course details:", err);
        setError(err instanceof Error ? err.message : "Unknown error occurred");
      } finally {
        setLoading(false);
      }
    };
    
    fetchCourseDetails();
  }, [selectedCourse])

  // Handle VM control actions
  const handleVMControl = async (envId: number, action: "start" | "stop" | "restart") => {
    setActionLoading(`${envId}-${action}`);
    
    try {
      const response = await fetchWithCSRF(`/api/v1/instructor/environment/${envId}/control`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ action })
      });
      
      if (!response.ok) {
        throw new Error(`Failed to ${action} VM`);
      }
      
      // Refresh course details to get updated status
      if (selectedCourse) {
        const refreshResponse = await fetch(`/api/v1/instructor/course/${selectedCourse.id}/students`, {
          credentials: "include"
        });
        
        if (refreshResponse.ok) {
          const data = await refreshResponse.json();
          setCourseDetails(data);
        }
      }
    } catch (err) {
      console.error(`Error performing ${action}:`, err);
      alert(`Failed to ${action} VM: ${err instanceof Error ? err.message : "Unknown error"}`);
    } finally {
      setActionLoading(null);
    }
  };

  // Handle batch VM control
  const handleBatchControl = async (courseId: number, action: "start_all" | "stop_all") => {
    if (!confirm(`Are you sure you want to ${action.replace('_', ' ')} VMs for this course?`)) {
      return;
    }
    
    setActionLoading(action);
    
    try {
      const response = await fetchWithCSRF(`/api/v1/instructor/course/${courseId}/batch-control`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ action })
      });
      
      if (!response.ok) {
        throw new Error(`Failed to ${action.replace('_', ' ')}`);
      }
      
      const result = await response.json();
      alert(`${result.message}\nSuccess: ${result.success_count}, Errors: ${result.error_count}`);
      
      // Refresh course details
      if (selectedCourse) {
        const refreshResponse = await fetch(`/api/v1/instructor/course/${selectedCourse.id}/students`, {
          credentials: "include"
        });
        
        if (refreshResponse.ok) {
          const data = await refreshResponse.json();
          setCourseDetails(data);
        }
      }
    } catch (err) {
      console.error(`Error performing batch ${action}:`, err);
      alert(`Failed to ${action.replace('_', ' ')}: ${err instanceof Error ? err.message : "Unknown error"}`);
    } finally {
      setActionLoading(null);
    }
  };

  // Handle course selection
  const handleCourseSelect = (course: Course) => {
    setSelectedCourse(course)
  }

  // Handle back button in student view
  const handleBackToCourses = () => {
    setSelectedCourse(null)
    setCourseDetails(null)
  }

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
  }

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
  }

  // Render loading state
  if (loading && !selectedCourse && courses.length === 0) {
    return (
      <div className="flex items-center justify-center h-full min-h-[400px]">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-unr-blue mb-2"></div>
          <p className="text-gray-600">Loading courses...</p>
        </div>
      </div>
    )
  }

  // Render error state
  if (error && !selectedCourse && courses.length === 0) {
    return (
      <div className="flex items-center justify-center h-full min-h-[400px]">
        <div className="text-center text-red-500">
          <AlertCircle size={32} className="mx-auto mb-2" />
          <p>{error}</p>
        </div>
      </div>
    )
  }

  // Render course list view
  if (!selectedCourse) {
    return (
      <div>
        <h2 className="text-2xl font-bold mb-6 text-unr-blue">My Courses</h2>
        
        {courses.length === 0 ? (
          <div className="text-center py-8 bg-white rounded-lg shadow-md">
            <p className="text-gray-500">No courses found</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {courses.map((course) => (
              <div 
                key={course.id} 
                className="bg-white rounded-lg shadow-md overflow-hidden cursor-pointer hover:shadow-lg transition-shadow duration-200"
                onClick={() => handleCourseSelect(course)}
              >
                <div className="p-6">
                  <h3 className="text-lg font-semibold text-unr-blue mb-2">{course.name}</h3>
                  <div className="flex items-center text-sm text-gray-600 mb-4">
                    <Calendar size={16} className="mr-1" />
                    <span>{course.semester} {course.year}</span>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-4 mt-4">
                    <div className="flex flex-col items-center p-3 bg-blue-50 rounded-md">
                      <Users size={20} className="text-blue-600 mb-1" />
                      <span className="text-lg font-bold">{course.student_count}</span>
                      <span className="text-xs text-gray-600">Students</span>
                    </div>
                    
                    <div className="flex flex-col items-center p-3 bg-green-50 rounded-md">
                      <Server size={20} className="text-green-600 mb-1" />
                      <span className="text-lg font-bold">{course.running_vm_count}</span>
                      <span className="text-xs text-gray-600">Active VMs</span>
                    </div>
                  </div>
                </div>
                
                <div className="px-6 py-3 bg-gray-50 text-sm text-gray-600">
                  Click to view students and VMs
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    )
  }

  // Render student list view for selected course
  return (
    <div>
      <div className="mb-6">
        <button 
          onClick={handleBackToCourses}
          className="flex items-center text-unr-blue hover:underline mb-2"
        >
          <ChevronLeft size={16} className="mr-1" />
          Back to courses
        </button>
        
        <div className="flex justify-between items-center">
          <div>
            <h2 className="text-2xl font-bold text-unr-blue">{selectedCourse.name}</h2>
            <p className="text-gray-600">{selectedCourse.semester} {selectedCourse.year}</p>
          </div>
          
          {/* Batch control buttons */}
          <div className="flex gap-2">
            <button
              onClick={() => handleBatchControl(selectedCourse.id, "start_all")}
              disabled={actionLoading === "start_all"}
              className="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
            >
              <Play size={16} className="mr-2" />
              Start All VMs
            </button>
            <button
              onClick={() => handleBatchControl(selectedCourse.id, "stop_all")}
              disabled={actionLoading === "stop_all"}
              className="px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
            >
              <Square size={16} className="mr-2" />
              Stop All VMs
            </button>
          </div>
        </div>
      </div>
      
      {loading ? (
        <div className="flex items-center justify-center h-64">
          <div className="text-center">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-unr-blue mb-2"></div>
            <p className="text-gray-600">Loading student data...</p>
          </div>
        </div>
      ) : error ? (
        <div className="flex items-center justify-center h-64 bg-white rounded-lg shadow-md">
          <div className="text-center text-red-500">
            <AlertCircle size={32} className="mx-auto mb-2" />
            <p>{error}</p>
          </div>
        </div>
      ) : courseDetails && courseDetails.students.length > 0 ? (
        <div className="bg-white rounded-lg shadow-md overflow-hidden">
          <div className="px-6 py-4 bg-gray-50 border-b border-gray-200">
            <div className="flex justify-between items-center">
              <h3 className="font-semibold">Students ({courseDetails.students.length})</h3>
              <div className="text-sm text-gray-600">
                {courseDetails.students.reduce((total, student) => total + student.environments.length, 0)} VMs total
              </div>
            </div>
          </div>
          
          <div className="divide-y divide-gray-200">
            {courseDetails.students.map((student) => (
              <div key={student.id} className="p-6">
                <div className="flex flex-col md:flex-row md:items-center md:justify-between mb-4">
                  <div>
                    <h4 className="font-semibold text-lg">{student.name}</h4>
                    <p className="text-gray-600 text-sm">{student.email}</p>
                  </div>
                  <div className="mt-2 md:mt-0">
                    <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                      <Users size={14} className="mr-1" />
                      {student.environments.length} Environment{student.environments.length !== 1 ? 's' : ''}
                    </span>
                  </div>
                </div>
                
                {student.environments.length > 0 ? (
                  <div className="mt-3 space-y-3">
                    {student.environments.map((env) => (
                      <div 
                        key={env.id} 
                        className="border border-gray-200 rounded-md p-4 hover:bg-gray-50 transition-colors duration-200"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex items-center">
                            <div className={`w-3 h-3 rounded-full mr-2 ${getStatusColor(env.status)}`}></div>
                            <div>
                              <h5 className="font-medium">{env.name}</h5>
                              <p className="text-xs text-gray-500">
                                {getStatusText(env.status)} • {env.vm_type} • ID: {env.vmid}
                              </p>
                            </div>
                          </div>
                          
                          <div className="mt-2 sm:mt-0 flex flex-wrap gap-2">
                            <div className="text-xs px-2 py-1 bg-blue-50 text-blue-700 rounded flex items-center">
                              <Laptop size={12} className="mr-1" />
                              {env.uptime_metrics.uptime_hours.toFixed(1)} hours uptime
                            </div>
                            <div className="text-xs px-2 py-1 bg-purple-50 text-purple-700 rounded flex items-center">
                              <Activity size={12} className="mr-1" />
                              {env.uptime_metrics.avg_usage_hours_per_day.toFixed(1)} hrs/day
                            </div>
                          </div>
                        </div>
                        
                        <div className="mt-3 text-xs text-gray-500">
                          <div className="flex flex-wrap gap-x-4 gap-y-1">
                            <div>
                              <span className="font-medium">Created:</span> {new Date(env.created_date).toLocaleDateString()}
                            </div>
                            {env.last_accessed && (
                              <div>
                                <span className="font-medium">Last accessed:</span> {new Date(env.last_accessed).toLocaleDateString()}
                              </div>
                            )}
                            {env.ip_address && (
                              <div>
                                <span className="font-medium">IP:</span> {env.ip_address}
                              </div>
                            )}
                          </div>
                        </div>
                        
                        <div className="mt-3 flex gap-2">
                          {env.status === "stopped" && (
                            <button 
                              onClick={() => handleVMControl(env.id, "start")}
                              disabled={actionLoading === `${env.id}-start`}
                              className="text-xs px-3 py-1 bg-green-100 text-green-700 rounded hover:bg-green-200 disabled:opacity-50"
                            >
                              {actionLoading === `${env.id}-start` ? "Starting..." : "Start VM"}
                            </button>
                          )}
                          {env.status === "started" && (
                            <>
                              <button 
                                onClick={() => handleVMControl(env.id, "stop")}
                                disabled={actionLoading === `${env.id}-stop`}
                                className="text-xs px-3 py-1 bg-red-100 text-red-700 rounded hover:bg-red-200 disabled:opacity-50"
                              >
                                {actionLoading === `${env.id}-stop` ? "Stopping..." : "Stop VM"}
                              </button>
                              <button 
                                onClick={() => handleVMControl(env.id, "restart")}
                                disabled={actionLoading === `${env.id}-restart`}
                                className="text-xs px-3 py-1 bg-yellow-100 text-yellow-700 rounded hover:bg-yellow-200 disabled:opacity-50"
                              >
                                {actionLoading === `${env.id}-restart` ? "Restarting..." : "Restart VM"}
                              </button>
                            </>
                          )}
                          <button className="text-xs px-3 py-1 bg-gray-100 text-gray-700 rounded hover:bg-gray-200">
                            View Details
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="bg-gray-50 rounded-md p-4 text-center text-gray-500">
                    No environments assigned
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-center h-64 bg-white rounded-lg shadow-md">
          <div className="text-center text-gray-500">
            <p>No students enrolled in this course</p>
          </div>
        </div>
      )}
    </div>
  )
}