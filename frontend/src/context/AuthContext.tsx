import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { User } from '@/types/user';
import { authService } from '@/services/api/auth';
import { useNavigate } from 'react-router-dom';

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isAdmin: boolean;
  isInstructor: boolean;
  isStudent: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  checkAuth: () => Promise<void>;
  error: string | null;
}

const AuthContext = createContext<AuthContextType | null>(null);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};

interface AuthProviderProps {
  children: React.ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  const checkAuth = useCallback(async () => {
    // Check if we're in mock mode
    if (import.meta.env.VITE_ENABLE_MOCK_DATA === 'true') {
      console.log('Mock mode: Setting test user');
      
      // Check if there's a stored mock user
      const mockUserStr = localStorage.getItem('mockUser');
      if (mockUserStr) {
        const mockUser = JSON.parse(mockUserStr);
        setUser(mockUser);
        setIsAuthenticated(true);
      } else {
        setUser(null);
        setIsAuthenticated(false);
      }
      setIsLoading(false);
      return;
    }

    try {
      setIsLoading(true);
      setError(null);
      
      const token = localStorage.getItem('access_token');
      if (!token) {
        console.log('No token found');
        setIsAuthenticated(false);
        setUser(null);
        setIsLoading(false);
        return;
      }

      const userData = await authService.getCurrentUser();
      setUser(userData);
      setIsAuthenticated(true);
      console.log('User authenticated:', userData);
    } catch (err: any) {
      console.error('Auth check failed:', err);
      
      // Clear invalid token
      localStorage.removeItem('access_token');
      localStorage.removeItem('refresh_token');
      
      setIsAuthenticated(false);
      setUser(null);
      
      // Don't set error for initial auth check
      if (err?.status !== 401) {
        setError(err?.message || 'Authentication check failed');
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    try {
      setIsLoading(true);
      setError(null);

      // Mock mode login
      if (import.meta.env.VITE_ENABLE_MOCK_DATA === 'true') {
        console.log('Mock mode: Simulating login');
        
        // Simulate network delay
        await new Promise(resolve => setTimeout(resolve, 1000));
        
        // Create mock user based on username
        let mockUser: User;
        if (username === 'admin') {
          mockUser = {
            id: '1',
            username: 'admin',
            email: 'admin@unr.edu',
            role: 'admin',
            name: 'Admin User',
          };
        } else if (username === 'instructor') {
          mockUser = {
            id: '2',
            username: 'instructor',
            email: 'instructor@unr.edu',
            role: 'instructor',
            name: 'Test Instructor',
          };
        } else {
          // Capitalize first letter of username for display name
          const displayName = username.charAt(0).toUpperCase() + username.slice(1);
          mockUser = {
            id: '3',
            username: username,
            email: `${username}@unr.edu`,
            role: 'student',
            name: `${displayName} Student`,
          };
        }
        
        // Store mock user
        localStorage.setItem('mockUser', JSON.stringify(mockUser));
        localStorage.setItem('access_token', 'mock-token-' + Date.now());
        
        setUser(mockUser);
        setIsAuthenticated(true);
        
        // Navigate based on role
        if (mockUser.role === 'admin') {
          navigate('/admin');
        } else if (mockUser.role === 'instructor') {
          navigate('/instructor');
        } else {
          navigate('/dashboard');
        }
        
        return;
      }

      // Real authentication
      const response = await authService.login(username, password);

      console.log('Login response:', response);

      // Store tokens
      localStorage.setItem('access_token', response.access_token);
      localStorage.setItem('refresh_token', response.refresh_token);

      // Use user data from login response
      setUser(response.user);
      setIsAuthenticated(true);

      console.log('User set:', response.user);

      // Navigate based on role
      if (response.user.role === 'admin') {
        navigate('/admin');
      } else if (response.user.role === 'instructor') {
        navigate('/instructor');
      } else {
        navigate('/dashboard');
      }
    } catch (err: any) {
      console.error('Login failed:', err);
      setError(err?.message || 'Invalid username or password');
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, [navigate]);

  const logout = useCallback(async () => {
    try {
      setIsLoading(true);
      
      // Mock mode logout
      if (import.meta.env.VITE_ENABLE_MOCK_DATA === 'true') {
        localStorage.removeItem('mockUser');
        localStorage.removeItem('access_token');
        setUser(null);
        setIsAuthenticated(false);
        navigate('/login');
        return;
      }

      // Try to call logout endpoint
      try {
        await authService.logout();
      } catch (err) {
        console.error('Logout endpoint failed:', err);
        // Continue with local logout even if endpoint fails
      }
      
      // Clear local storage
      localStorage.removeItem('access_token');
      localStorage.removeItem('refresh_token');
      localStorage.removeItem('user');
      
      // Clear state
      setUser(null);
      setIsAuthenticated(false);
      
      // Redirect to login
      navigate('/login');
    } catch (err: any) {
      console.error('Logout error:', err);
      setError(err?.message || 'Logout failed');
    } finally {
      setIsLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  const value: AuthContextType = {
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
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

export default AuthContext;