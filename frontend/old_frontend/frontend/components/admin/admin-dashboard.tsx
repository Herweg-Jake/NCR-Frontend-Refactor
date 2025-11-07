import React, { useState, useEffect } from 'react';
import { useAuth } from "@/app/context/auth-context";
import { useCSRF } from "@/hooks/useCSRF";
import { Loader2 } from 'lucide-react';
import ClassManagement from './class-management';
import UserVMManagement from './user-vm-management';

// TypeScript interfaces for data structures
export interface CourseData {
  id: number;
  name: string;
  semester: string;
  year: number;
  node?: string;
  student_count?: number;
  instructors?: InstructorData[];
}

export interface InstructorData {
  id: number;
  username: string;
  name?: string;
  email?: string;
}

export interface UserVMData {
  classId: number;
  students: string[];
  node: string;
  environments: Array<{
    name: string;
    amount: number;
    template: string;
    type: "qemu" | "lxc";
  }>;
}

// Main admin dashboard component
const AdminDashboard: React.FC = () => {
  const { user } = useAuth();
  const { fetchWithCSRF } = useCSRF();
  const [courses, setCourses] = useState<CourseData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'class' | 'uservm'>('class');
  
  useEffect(() => {
    fetchCourses();
  }, []);
  
  const fetchCourses = async () => {
    try {
      setLoading(true);
      setError(null);
      
      const response = await fetch("/api/v1/admin/courses", {
        credentials: "include"
      });
      
      if (!response.ok) {
        throw new Error(`Failed to fetch courses: ${response.status}`);
      }
      
      const data = await response.json();
      setCourses(data.courses || []);
    } catch (err) {
      console.error("Error fetching courses:", err);
      setError(err instanceof Error ? err.message : "An unknown error occurred");
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteClass = async (classId: number) => {
    if (!confirm("Are you sure you want to delete this class? This action cannot be undone.")) {
      return;
    }
    
    try {
      const response = await fetchWithCSRF(`/api/v1/admin/courses/${classId}`, {
        method: "DELETE"
      });
      
      if (!response.ok) {
        throw new Error(`Failed to delete class: ${response.status}`);
      }
      
      // Refresh courses
      await fetchCourses();
    } catch (error) {
      console.error("Error deleting class:", error);
      alert(`Error: ${error instanceof Error ? error.message : "Unknown error"}`);
    }
  };

const handleCreateClass = async (classData: { className: string; semester: string; year: number }) => {
    try {
      const response = await fetchWithCSRF("/api/v1/admin/courses", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          course_name: classData.className,
          semester: classData.semester,
          year: classData.year
        })
      });
      
      if (!response.ok) {
        throw new Error(`Failed to create class: ${response.status}`);
      }
      
      // Refresh courses
      await fetchCourses();
    } catch (error) {
      console.error("Error creating class:", error);
      throw error;
    }
  };

  const handleAssignUsersAndVMs = async (data: UserVMData) => {
    try {
      // First, assign students to class
      const studentsResponse = await fetchWithCSRF(`/api/v1/admin/courses/${data.classId}/students`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          usernames: data.students
        })
      });
      
      if (!studentsResponse.ok) {
        throw new Error(`Failed to add students: ${studentsResponse.status}`);
      }
      
      // Then, assign VMs to the class
      const vmsResponse = await fetchWithCSRF(`/api/v1/admin/courses/${data.classId}/environments`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          node: data.node,
          environments: data.environments
        })
      });
      
      if (!vmsResponse.ok) {
        throw new Error(`Failed to configure environments: ${vmsResponse.status}`);
      }
      
      // Refresh courses
      await fetchCourses();
    } catch (error) {
      console.error("Error assigning users and VMs:", error);
      throw error;
    }
  };
  
  return (
    <div className="min-h-screen flex flex-col">
      <div className="bg-unr-blue text-white p-4 sticky top-0 z-50">
        <h1 className="text-xl font-bold">Nevada Cyber Range - Admin Dashboard</h1>
        {user && <p className="text-sm">Logged in as: {user.username} (Administrator)</p>}
      </div>
      
      <div className="flex flex-1 bg-gray-100">
        {/* Sidebar */}
        <div className="w-64 bg-white border-r border-gray-200 p-4">
          <h2 className="text-lg font-semibold mb-4 text-unr-blue">Admin Tools</h2>
          <ul className="space-y-2">
            <li>
              <button 
                onClick={() => setActiveTab('class')}
                className={`w-full text-left px-4 py-2 rounded ${
                  activeTab === 'class' 
                    ? 'bg-blue-100 text-blue-700 font-medium' 
                    : 'hover:bg-blue-50 text-gray-700'
                }`}
              >
                Class Management
              </button>
            </li>
            <li>
              <button 
                onClick={() => setActiveTab('uservm')}
                className={`w-full text-left px-4 py-2 rounded ${
                  activeTab === 'uservm' 
                    ? 'bg-blue-100 text-blue-700 font-medium' 
                    : 'hover:bg-blue-50 text-gray-700'
                }`}
              >
                User-VM Management
              </button>
            </li>
          </ul>
        </div>
        
        {/* Main content area */}
        <div className="flex-1 p-6">
          {loading ? (
            <div className="flex items-center justify-center h-64">
              <Loader2 size={30} className="animate-spin text-unr-blue mr-3" />
              <p className="text-lg text-gray-600">Loading...</p>
            </div>
          ) : error ? (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded">
              <p className="font-medium">Error</p>
              <p className="text-sm">{error}</p>
            </div>
          ) : (
            activeTab === 'class' ? (
              <ClassManagement 
                courses={courses} 
                onDelete={handleDeleteClass}
                onCreateClass={handleCreateClass}
              />
            ) : (
              <UserVMManagement 
                courses={courses} 
                onSubmit={handleAssignUsersAndVMs}
              />
            )
          )}
        </div>
      </div>
    </div>
  );
};

export default AdminDashboard;