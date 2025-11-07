export interface User {
  id: string;
  username: string;
  email: string;
  name: string;
  role: 'student' | 'instructor' | 'admin';
}

export interface LoginCredentials {
  username: string;
  password: string;
}

export interface AuthResponse {
  success: boolean;
  user: User;
  token?: string;
}