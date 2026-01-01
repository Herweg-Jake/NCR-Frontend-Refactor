import React, { ReactElement, createContext, useContext, useState } from 'react'
import { render, RenderOptions } from '@testing-library/react'
import { BrowserRouter, MemoryRouter } from 'react-router-dom'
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

// Mock Auth Context for testing
interface MockAuthContextType {
  user: typeof mockUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isAdmin: boolean;
  isInstructor: boolean;
  isStudent: boolean;
  login: (credentials: { username: string; password: string }) => Promise<void>;
  logout: () => Promise<void>;
  checkAuth: () => Promise<void>;
  error: string | null;
}

const MockAuthContext = createContext<MockAuthContextType | null>(null);

export const useMockAuth = () => {
  const context = useContext(MockAuthContext);
  if (!context) {
    throw new Error('useMockAuth must be used within MockAuthProvider');
  }
  return context;
};

interface MockAuthProviderProps {
  children: React.ReactNode;
  initialUser?: typeof mockUser | null;
  isAuthenticated?: boolean;
  isLoading?: boolean;
  loginMock?: (credentials: { username: string; password: string }) => Promise<void>;
  logoutMock?: () => Promise<void>;
}

export const MockAuthProvider: React.FC<MockAuthProviderProps> = ({
  children,
  initialUser = null,
  isAuthenticated: initialAuth = false,
  isLoading: initialLoading = false,
  loginMock,
  logoutMock,
}) => {
  const [user, setUser] = useState(initialUser);
  const [isAuthenticated, setIsAuthenticated] = useState(initialAuth);
  const [isLoading, setIsLoading] = useState(initialLoading);
  const [error, setError] = useState<string | null>(null);

  const login = loginMock || (async () => {
    setUser(mockUser);
    setIsAuthenticated(true);
  });

  const logout = logoutMock || (async () => {
    setUser(null);
    setIsAuthenticated(false);
  });

  const checkAuth = async () => {};

  const value: MockAuthContextType = {
    user,
    isAuthenticated,
    isLoading,
    isAdmin: user?.role === 'admin',
    isInstructor: user?.role === 'instructor',
    isStudent: user?.role === 'student',
    login,
    logout,
    checkAuth,
    error,
  };

  return (
    <MockAuthContext.Provider value={value}>
      {children}
    </MockAuthContext.Provider>
  );
};

// Mock Notification Context for testing
interface MockNotification {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  message: string;
  description?: string;
}

interface MockNotificationContextType {
  notifications: MockNotification[];
  showNotification: (notification: Omit<MockNotification, 'id'>) => void;
  addNotification: (notification: { type: string; title?: string; message?: string }) => void;
  removeNotification: (id: string) => void;
  clearNotifications: () => void;
}

const MockNotificationContext = createContext<MockNotificationContextType | null>(null);

export const useMockNotification = () => {
  const context = useContext(MockNotificationContext);
  if (!context) {
    throw new Error('useMockNotification must be used within MockNotificationProvider');
  }
  return context;
};

interface MockNotificationProviderProps {
  children: React.ReactNode;
  showNotificationMock?: (notification: Omit<MockNotification, 'id'>) => void;
}

export const MockNotificationProvider: React.FC<MockNotificationProviderProps> = ({
  children,
  showNotificationMock,
}) => {
  const [notifications, setNotifications] = useState<MockNotification[]>([]);

  const showNotification = showNotificationMock || ((notification: Omit<MockNotification, 'id'>) => {
    setNotifications(prev => [...prev, { ...notification, id: `test-${Date.now()}` }]);
  });

  const addNotification = (notification: { type: string; title?: string; message?: string }) => {
    showNotification({
      type: notification.type as MockNotification['type'],
      message: notification.title || notification.message || '',
      description: notification.title ? notification.message : undefined,
    });
  };

  const removeNotification = (id: string) => {
    setNotifications(prev => prev.filter(n => n.id !== id));
  };

  const clearNotifications = () => {
    setNotifications([]);
  };

  return (
    <MockNotificationContext.Provider value={{
      notifications,
      showNotification,
      addNotification,
      removeNotification,
      clearNotifications,
    }}>
      {children}
    </MockNotificationContext.Provider>
  );
};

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

interface CustomRenderOptions extends Omit<RenderOptions, 'wrapper'> {
  initialEntries?: string[];
  authState?: {
    user?: typeof mockUser | null;
    isAuthenticated?: boolean;
    isLoading?: boolean;
  };
}

const customRender = (
  ui: ReactElement,
  options?: CustomRenderOptions
) => {
  const { initialEntries, authState, ...renderOptions } = options || {};

  const Wrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const queryClient = createTestQueryClient();
    const Router = initialEntries ? MemoryRouter : BrowserRouter;
    const routerProps = initialEntries ? { initialEntries } : {};

    return (
      <QueryClientProvider client={queryClient}>
        <Router {...routerProps}>
          <MockNotificationProvider>
            <MockAuthProvider
              initialUser={authState?.user}
              isAuthenticated={authState?.isAuthenticated}
              isLoading={authState?.isLoading}
            >
              {children}
            </MockAuthProvider>
          </MockNotificationProvider>
        </Router>
      </QueryClientProvider>
    );
  };

  return render(ui, { wrapper: Wrapper, ...renderOptions });
};

// Render with auth context for components that need authentication mocks
export const renderWithAuth = (
  ui: ReactElement,
  options?: CustomRenderOptions
) => customRender(ui, options)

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
