"use client"

import React, { createContext, useContext, useState, useEffect } from "react"
import { useCSRF } from "@/hooks/useCSRF"

// Define types
export interface User {
  id: string
  username: string
  email: string
  name: string
  role?: string
}

type LoginResponse = {
  success: boolean
  user: User
}

type AuthContextType = {
  user: User | null
  isAuthenticated: boolean
  isLoading: boolean
  login: (username: string, password: string) => Promise<LoginResponse>
  logout: () => void
  isInstructor: boolean
  isAdmin: boolean
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [isInstructor, setIsInstructor] = useState(false)
  const [isAdmin, setIsAdmin] = useState(false)
  const { fetchWithCSRF } = useCSRF()

  useEffect(() => {
    const checkAuth = async () => {
      setIsLoading(true)
      try {
        const response = await fetch("/api/v1/auth/me", {
          credentials: "include"
        });
        
        if (response.ok) {
          const data = await response.json();
          setUser(data.user);
          setIsAuthenticated(true);
          setIsInstructor(data.user.role === "instructor");
          setIsAdmin(data.user.role === "admin");
        }
      } catch (error) {
        console.error("Auth check error:", error);
      } finally {
        setIsLoading(false);
      }
    }
    
    checkAuth()
  }, [])

  const login = async (username: string, password: string): Promise<LoginResponse> => {
    setIsLoading(true);
      
    try {
      const response = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ username, password }),
        credentials: "include"
      });
        
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || "Login failed");
      }
        
      const data = await response.json() as LoginResponse;
        
      setUser(data.user);
      setIsAuthenticated(true);
      setIsInstructor(data.user.role === "instructor");
      setIsAdmin(data.user.role === "admin");
        
      return data;
    } catch (error) {
      console.error("Login error:", error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  }

  const logout = async () => {
    try {
      await fetchWithCSRF("/api/v1/auth/logout", {
        method: "POST"
      })
    } catch (error) {
      console.error("Logout error:", error)
    } finally {
      setUser(null)
      setIsAuthenticated(false)
      setIsInstructor(false)
      setIsAdmin(false)
    }
  }

  return (
    <AuthContext.Provider value={{ 
      user, 
      isAuthenticated, 
      isLoading, 
      login, 
      logout, 
      isInstructor,
      isAdmin 
    }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider")
  }
  return context
}