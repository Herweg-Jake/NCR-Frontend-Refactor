import React, { Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { AppProviders } from '@/context/AppProviders';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { NotificationToast } from '@/components/common/NotificationToast/NotificationToast';
import { ErrorBoundary } from '@/components/common/ErrorBoundary/ErrorBoundary';
import { LoadingSpinner } from '@/components/common/LoadingSpinner/LoadingSpinner';

// Lazy load pages for better performance
const LoginPage = lazy(() => import('@/pages/login/Login').then(m => ({ default: m.LoginPage })));
const StudentDashboard = lazy(() => import('@/pages/dashboard/StudentDashboard').then(m => ({ default: m.StudentDashboard })));
const InstructorDashboard = lazy(() => import('@/pages/instructor/InstructorDashboard').then(m => ({ default: m.InstructorDashboard })));
const AdminDashboard = lazy(() => import('@/pages/dashboard/AdminDashboard').then(m => ({ default: m.AdminDashboard })));
const AssignmentList = lazy(() => import('@/pages/assignments/AssignmentList').then(m => ({ default: m.AssignmentList })));
const AssignmentView = lazy(() => import('@/pages/assignments/AssignmentView').then(m => ({ default: m.AssignmentView })));
const AssignmentEditor = lazy(() => import('@/pages/assignments/AssignmentEditor').then(m => ({ default: m.AssignmentEditor })));
const GradingDashboard = lazy(() => import('@/pages/assignments/GradingDashboard').then(m => ({ default: m.GradingDashboard })));
const MonitoringDashboard = lazy(() => import('@/pages/monitoring/MonitoringDashboard').then(m => ({ default: m.MonitoringDashboard })));
const UserManagement = lazy(() => import('@/pages/admin/UserManagement').then(m => ({ default: m.UserManagement })));
const VMManagement = lazy(() => import('@/pages/admin/VMManagement').then(m => ({ default: m.VMManagement })));
const VMTemplateManagement = lazy(() => import('@/pages/admin/VMTemplateManagement').then(m => ({ default: m.VMTemplateManagement })));

// Create a query client
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 3,
      retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 30000),
      staleTime: 5 * 60 * 1000, // 5 minutes
      gcTime: 10 * 60 * 1000, // 10 minutes (formerly cacheTime)
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
    },
    mutations: {
      retry: 2,
      retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 30000),
    },
  },
});

// Loading component for suspense
const PageLoader: React.FC = () => (
  <div className="min-h-screen flex items-center justify-center bg-gray-50">
    <div className="text-center">
      <LoadingSpinner className="mb-4" />
      <p className="text-gray-600">Loading...</p>
    </div>
  </div>
);

// 404 Page Component
const NotFoundPage: React.FC = () => (
  <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-unr-blue-50 to-unr-blue-100">
    <div className="text-center px-4">
      <h1 className="text-9xl font-bold text-unr-blue mb-4">404</h1>
      <h2 className="text-3xl font-semibold text-gray-900 mb-4">Page Not Found</h2>
      <p className="text-xl text-gray-600 mb-8">
        The page you're looking for doesn't exist or has been moved.
      </p>
      <div className="space-x-4">
        <a
          href="/dashboard"
          className="inline-flex items-center justify-center px-6 py-3 bg-unr-blue text-white rounded-lg hover:bg-unr-blue-600 transition-colors"
        >
          Go to Dashboard
        </a>
        <a
          href="/"
          className="inline-flex items-center justify-center px-6 py-3 bg-white text-unr-blue border border-unr-blue rounded-lg hover:bg-gray-50 transition-colors"
        >
          Go Home
        </a>
      </div>
    </div>
  </div>
);

// Main App Component
function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        {/* FIXED: Router now wraps AppProviders so AuthProvider can use useNavigate */}
        <Router>
          <AppProviders>
            <div className="App min-h-screen bg-gray-50">
              {/* Global Notification System */}
              <NotificationToast />

              {/* Routes with Suspense */}
              <Suspense fallback={<PageLoader />}>
                <Routes>
                  {/* Public Routes */}
                  <Route path="/login" element={<LoginPage />} />

                  {/* Protected Student Routes */}
                  <Route
                    path="/dashboard"
                    element={
                      <ProtectedRoute>
                        <StudentDashboard />
                      </ProtectedRoute>
                    }
                  />

                  <Route
                    path="/vm/:vmId"
                    element={
                      <ProtectedRoute>
                        <StudentDashboard />
                      </ProtectedRoute>
                    }
                  />

                  {/* Protected Instructor Routes */}
                  <Route
                    path="/instructor/*"
                    element={
                      <ProtectedRoute requiredRole="instructor">
                        <InstructorDashboard />
                      </ProtectedRoute>
                    }
                  />

                  {/* Protected Assignments Routes */}
                  <Route
                    path="/assignments"
                    element={
                      <ProtectedRoute>
                        <AssignmentList />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/assignments/create"
                    element={
                      <ProtectedRoute requiredRole="instructor">
                        <AssignmentEditor />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/assignments/course/:courseId/create"
                    element={
                      <ProtectedRoute requiredRole="instructor">
                        <AssignmentEditor />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/assignments/:id"
                    element={
                      <ProtectedRoute>
                        <AssignmentView />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/assignments/:id/edit"
                    element={
                      <ProtectedRoute requiredRole="instructor">
                        <AssignmentEditor />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/assignments/:id/submissions"
                    element={
                      <ProtectedRoute requiredRole="instructor">
                        <GradingDashboard />
                      </ProtectedRoute>
                    }
                  />

                  {/* Protected Monitoring Routes (Admin/Instructor) */}
                  <Route
                    path="/monitoring/*"
                    element={
                      <ProtectedRoute requiredRole="instructor">
                        <MonitoringDashboard />
                      </ProtectedRoute>
                    }
                  />

                  {/* Protected Admin Routes */}
                  <Route
                    path="/admin/users"
                    element={
                      <ProtectedRoute requiredRole="admin">
                        <UserManagement />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/admin/vms"
                    element={
                      <ProtectedRoute requiredRole="instructor">
                        <VMManagement />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/admin/templates"
                    element={
                      <ProtectedRoute requiredRole="admin">
                        <VMTemplateManagement />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/admin/*"
                    element={
                      <ProtectedRoute requiredRole="admin">
                        <AdminDashboard />
                      </ProtectedRoute>
                    }
                  />

                  {/* Default Redirect */}
                  <Route path="/" element={<Navigate to="/dashboard" replace />} />
                  
                  {/* 404 Page */}
                  <Route path="*" element={<NotFoundPage />} />
                </Routes>
              </Suspense>

              {/* React Query Devtools (only in development) */}
              {import.meta.env.DEV && (
                <ReactQueryDevtools 
                  initialIsOpen={false}
                  position="bottom"
                />
              )}
            </div>
          </AppProviders>
        </Router>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

// Export configurations for other modules
export { queryClient };
export default App;