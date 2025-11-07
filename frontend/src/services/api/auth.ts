import { apiClient } from './client';
import { User, LoginCredentials, AuthResponse } from '@/types/user';

class AuthService {
  async login(credentials: LoginCredentials): Promise<AuthResponse> {
    return apiClient.post<AuthResponse>('/auth/login', credentials);
  }

  async logout(): Promise<void> {
    return apiClient.post('/auth/logout');
  }

  async getCurrentUser(): Promise<User> {
    const response = await apiClient.get<{ user: User }>('/auth/me');
    return response.user;
  }

  async refreshToken(): Promise<void> {
    return apiClient.post('/auth/refresh');
  }
}

export const authService = new AuthService();