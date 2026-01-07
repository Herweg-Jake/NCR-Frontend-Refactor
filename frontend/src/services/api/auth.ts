import { apiClient } from './client';
import { User, LoginCredentials, AuthResponse } from '@/types/user';

class AuthService {
  async login(username: string, password: string): Promise<AuthResponse> {
    // Use development login endpoint (doesn't require Keycloak)
    // For production with Keycloak, change to '/auth/login'
    return apiClient.post<AuthResponse>('/auth/login-dev', { username, password });
  }

  async logout(): Promise<void> {
    return apiClient.post('/auth/logout');
  }

  async getCurrentUser(): Promise<User> {
    return apiClient.get<User>('/auth/me');
  }

  async refreshToken(): Promise<void> {
    return apiClient.post('/auth/refresh');
  }
}

export const authService = new AuthService();