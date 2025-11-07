"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { ProtectedRoute } from "@/components/protected-route"
import { useAuth } from "@/app/context/auth-context"
import { InstructorCoursesView } from "@/components/instructor-courses"

export default function InstructorDashboardPage() {
  const { user, isInstructor } = useAuth()
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<"courses" | "active-vms" | "progress">("courses")
  
  // Redirect non-instructors
  useEffect(() => {
    if (user && !isInstructor) {
      router.push('/dashboard')
    } else {
      setLoading(false)
    }
  }, [user, isInstructor, router])
  
  if (loading) {
    return (
      <ProtectedRoute>
        <div className="flex h-screen w-full items-center justify-center">
          <div className="text-center">
            <h2 className="text-lg font-medium">Loading instructor dashboard...</h2>
            <p className="text-sm text-gray-500">Please wait</p>
          </div>
        </div>
      </ProtectedRoute>
    )
  }
  
  return (
    <ProtectedRoute>
      <div className="min-h-screen flex flex-col">
        <div className="bg-unr-blue text-white p-4 sticky top-0 z-50">
          <h1 className="text-xl font-bold">Nevada Cyber Range - Instructor Dashboard</h1>
          {user && <p className="text-sm">Logged in as: {user.username} (Instructor)</p>}
        </div>
        
        <div className="flex flex-1 bg-gray-100">
          {/* Sidebar */}
          <div className="w-64 bg-white border-r border-gray-200 p-4">
            <h2 className="text-lg font-semibold mb-4 text-unr-blue">Instructor Tools</h2>
            <ul className="space-y-2">
              <li>
                <button 
                  className={`w-full text-left px-4 py-2 rounded ${
                    activeTab === "courses" 
                      ? "bg-blue-100 text-blue-700 font-medium"
                      : "hover:bg-blue-50 text-gray-700"
                  }`}
                  onClick={() => setActiveTab("courses")}
                >
                  My Courses
                </button>
              </li>
              <li>
                <button 
                  className={`w-full text-left px-4 py-2 rounded ${
                    activeTab === "active-vms" 
                      ? "bg-blue-100 text-blue-700 font-medium"
                      : "hover:bg-blue-50 text-gray-700"
                  }`}
                  onClick={() => setActiveTab("active-vms")}
                >
                  Active VMs
                </button>
              </li>
              <li>
                <button 
                  className={`w-full text-left px-4 py-2 rounded ${
                    activeTab === "progress" 
                      ? "bg-blue-100 text-blue-700 font-medium"
                      : "hover:bg-blue-50 text-gray-700"
                  }`}
                  onClick={() => setActiveTab("progress")}
                >
                  Student Progress
                </button>
              </li>
              <li>
                <button 
                  className="w-full text-left px-4 py-2 rounded hover:bg-blue-50 text-gray-700"
                  onClick={() => router.push('/dashboard')}
                >
                  Switch to Student View
                </button>
              </li>
            </ul>
          </div>
          
          {/* Main content area */}
          <div className="flex-1 p-6">
            {activeTab === "courses" && (
              <InstructorCoursesView />
            )}
            
            {activeTab === "active-vms" && (
              <div className="bg-white rounded-lg shadow-md p-6">
                <h2 className="text-2xl font-bold mb-4 text-unr-blue">Active VMs</h2>
                <p className="text-gray-600">Coming soon. This page will display all currently running VMs across your courses.</p>
              </div>
            )}
            
            {activeTab === "progress" && (
              <div className="bg-white rounded-lg shadow-md p-6">
                <h2 className="text-2xl font-bold mb-4 text-unr-blue">Student Progress</h2>
                <p className="text-gray-600">Coming soon. This page will display student progress across assignments and labs.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </ProtectedRoute>
  )
}