"use client"

import { ProtectedRoute } from "@/components/protected-route"
import { useAuth } from "@/app/context/auth-context"
import { VMDashboard } from "@/components/dashboard/vm-dashboard"

export default function DashboardPage() {
  const { user } = useAuth()
  
  return (
    <ProtectedRoute>
      <VMDashboard user={user} />
    </ProtectedRoute>
  )
}