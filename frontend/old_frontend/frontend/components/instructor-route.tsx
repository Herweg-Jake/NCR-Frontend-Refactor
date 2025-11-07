"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { useAuth } from "@/app/context/auth-context"

export function InstructorProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading, isInstructor } = useAuth()
  const router = useRouter()
  
  useEffect(() => {
    if (!isLoading) {
      if (!isAuthenticated) {
        router.push('/login')
      } else if (!isInstructor) {
        // If authenticated but not an instructor, redirect to regular dashboard
        router.push('/dashboard')
      }
    }
  }, [isAuthenticated, isLoading, isInstructor, router])
  
  if (isLoading) {
    return (
      <div className="flex h-screen w-full items-center justify-center">
        <div className="text-center">
          <h2 className="text-lg font-medium">Loading...</h2>
          <p className="text-sm text-gray-500">Please wait</p>
        </div>
      </div>
    )
  }
  
  return isAuthenticated && isInstructor ? <>{children}</> : null
}