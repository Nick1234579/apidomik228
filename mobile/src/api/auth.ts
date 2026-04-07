import { apiClient } from './client';

export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  role: 'owner' | 'moderator' | 'member';
  bio: string | null;
  status: 'active' | 'banned';
  createdAt: string;
}

export interface LoginResponse {
  user: User;
  accessToken: string;
  refreshToken: string;
}

export interface RegisterResponse {
  user: User;
  accessToken: string;
  refreshToken: string;
}

export interface RefreshResponse {
  accessToken: string;
  refreshToken: string;
}

export async function login(email: string, password: string): Promise<LoginResponse> {
  const res = await apiClient.post<{ ok: boolean; data: LoginResponse }>('/api/auth/login', {
    email,
    password,
  });
  return res.data.data;
}

export async function register(
  email: string,
  password: string,
  firstName: string,
  lastName: string
): Promise<RegisterResponse> {
  const res = await apiClient.post<{ ok: boolean; data: RegisterResponse }>('/api/auth/register', {
    email,
    password,
    firstName,
    lastName,
  });
  return res.data.data;
}

export async function getMe(): Promise<User> {
  const res = await apiClient.get<{ ok: boolean; data: User }>('/api/auth/me');
  return res.data.data;
}

export async function refreshTokens(refreshToken: string): Promise<RefreshResponse> {
  const res = await apiClient.post<{ ok: boolean; data: RefreshResponse }>(
    '/api/auth/refresh',
    {},
    { headers: { 'X-Refresh-Token': refreshToken } }
  );
  return res.data.data;
}

export async function logout(): Promise<void> {
  await apiClient.post('/api/auth/logout');
}
