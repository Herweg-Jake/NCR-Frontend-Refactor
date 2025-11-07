"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { ProtectedRoute } from "@/components/protected-route"
import { useAuth } from "@/app/context/auth-context"
import AdminDashboard from "@/components/admin/admin-dashboard"

export default function AdminPage() {
  const { user, isAdmin } = useAuth()
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  
  // Redirect non-admins
  useEffect(() => {
    if (user && !isAdmin) {
      router.push('/dashboard')
    } else {
      setLoading(false)
    }
  }, [user, isAdmin, router])
  
  if (loading) {
    return (
      <ProtectedRoute>
        <div className="flex h-screen w-full items-center justify-center">
          <div className="text-center">
            <h2 className="text-lg font-medium">Loading admin dashboard...</h2>
            <p className="text-sm text-gray-500">Please wait</p>
          </div>
        </div>
      </ProtectedRoute>
    )
  }
  
  return (
    <ProtectedRoute>
      <AdminDashboard />
    </ProtectedRoute>
  )
}