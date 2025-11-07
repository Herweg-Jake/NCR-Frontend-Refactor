"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Alert, AlertDescription } from "@/components/ui/alert"
import Link from "next/link"
import { useAuth } from "@/app/context/auth-context"

export function LoginForm() {
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const { login, isLoading } = useAuth()
  const router = useRouter()

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    setError("")
  
    try {
      const response = await login(username, password)
      
      // Check if user is an instructor and redirect accordingly
      if (response.user.role === "instructor") {
        router.push('/instructor') // Redirect to instructor dashboard
      } else {
        router.push('/dashboard') // Regular user dashboard
      }
    } catch (error) {
      console.error("Login failed", error)
      setError(error instanceof Error ? error.message : 'Login failed. Please try again.')
    }
  }

  return (
    <Card className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-2 shadow-xl border-blue-200 dark:border-blue-800 dark:bg-gray-900">
      <div className="p-6 sm:p-8 flex flex-col justify-center">
        <CardHeader className="p-0 mb-8">
          <CardTitle className="text-4xl font-bold text-center text-unr-blue dark:text-blue-300 drop-shadow-md">
            Nevada Cyber Range
          </CardTitle>
          <CardDescription className="text-center text-lg mt-2 dark:text-gray-400">
            Login to your NCR account
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {error && (
            <Alert variant="destructive" className="mb-4">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <form className="space-y-4" onSubmit={onSubmit}>
            <div className="space-y-2">
              <label htmlFor="username" className="text-sm font-medium dark:text-gray-300">
                Username
              </label>
              <Input
                id="username"
                placeholder=""
                type="text"
                autoCapitalize="none"
                autoComplete="username"
                autoCorrect="off"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                disabled={isLoading}
                className="dark:bg-gray-800 dark:border-blue-800 dark:text-white"
              />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label htmlFor="password" className="text-sm font-medium dark:text-gray-300">
                  Password
                </label>
                <Link
                  href="/forgot-password"
                  className="text-sm text-unr-blue hover:text-blue-700 hover:underline dark:text-teal-400 dark:hover:text-teal-300"
                >
                  Forgot your password?
                </Link>
              </div>
              <Input 
                id="password" 
                type="password" 
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                disabled={isLoading}
                className="dark:bg-gray-800 dark:border-blue-800 dark:text-white"
              />
            </div>
            <Button 
              type="submit" 
              className="w-full bg-blue-500 hover:bg-blue-600 dark:bg-teal-500 dark:hover:bg-teal-600"
              disabled={isLoading}
            >
              {isLoading ? "Logging in..." : "Login"}
            </Button>
          </form>
          <div className="mt-6 text-center">
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Don&apos;t have an account?{" "}
              <Link href="/signup" className="text-unr-blue hover:text-blue-700 hover:underline font-medium dark:text-teal-400 dark:hover:text-teal-300">
                Sign up
              </Link>
            </p>
          </div>
        </CardContent>
      </div>
      
      <div className="hidden md:block bg-blue-100 dark:bg-blue-900 rounded-r-lg">
        <div className="h-full w-full flex items-center justify-center">
          <div className="text-center p-6">
            {/* placeholder for ncr logo */}
            <div className="w-24 h-24 mx-auto mb-4 rounded-full bg-white dark:bg-gray-800 flex items-center justify-center">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="text-blue-400 dark:text-teal-400"
              >
                <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
                <circle cx="9" cy="9" r="2" />
                <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
              </svg>
            </div>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              replace this with ncr logo
            </p>
          </div>
        </div>
      </div>
    </Card>
  )
}