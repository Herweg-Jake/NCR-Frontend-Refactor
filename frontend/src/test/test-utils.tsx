import React, { ReactElement } from 'react'
import { render, RenderOptions } from '@testing-library/react'
import { BrowserRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

// Create a new QueryClient for each test
const createTestQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: 0,
        staleTime: 0,
      },
      mutations: {
        retry: false,
      },
    },
  })

interface AllTheProvidersProps {
  children: React.ReactNode
}

const AllTheProviders: React.FC<AllTheProvidersProps> = ({ children }) => {
  const queryClient = createTestQueryClient()

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>{children}</BrowserRouter>
    </QueryClientProvider>
  )
}

const customRender = (
  ui: ReactElement,
  options?: Omit<RenderOptions, 'wrapper'>
) => render(ui, { wrapper: AllTheProviders, ...options })

// Re-export everything
export * from '@testing-library/react'
export { customRender as render }

// Mock user for testing
export const mockUser = {
  id: '1',
  username: 'testuser',
  email: 'test@example.com',
  name: 'Test User',
  role: 'student',
}

export const mockInstructor = {
  id: '2',
  username: 'instructor',
  email: 'instructor@example.com',
  name: 'Test Instructor',
  role: 'instructor',
}

export const mockAdmin = {
  id: '3',
  username: 'admin',
  email: 'admin@example.com',
  name: 'Test Admin',
  role: 'admin',
}

// Mock VM for testing
export const mockVM = {
  id: 'vm-1',
  name: 'Test VM',
  status: 'running',
  vmid: 100,
  node: 'pve1',
  type: 'qemu',
  cpu_cores: 2,
  memory_gb: 4,
  disk_gb: 50,
}

// Mock Course for testing
export const mockCourse = {
  id: 1,
  name: 'Test Course',
  description: 'A test course',
  instructor_id: 2,
  created_at: new Date().toISOString(),
}

// Mock Assignment for testing
export const mockAssignment = {
  id: 1,
  title: 'Test Assignment',
  description: 'A test assignment',
  course_id: 1,
  due_date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
  created_at: new Date().toISOString(),
}
