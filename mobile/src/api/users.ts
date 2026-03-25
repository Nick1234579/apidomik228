import { apiClient } from './client';
import type { User } from './auth';

export interface UpdateProfilePayload {
  firstName?: string;
  lastName?: string;
  bio?: string;
  avatarUrl?: string;
}

export async function getUsers(): Promise<User[]> {
  const res = await apiClient.get<{ ok: boolean; data: User[] }>('/api/users');
  return res.data.data;
}

export async function getUserById(userId: string): Promise<User> {
  const res = await apiClient.get<{ ok: boolean; data: User }>(`/api/users/${userId}`);
  return res.data.data;
}

export async function updateProfile(payload: UpdateProfilePayload): Promise<User> {
  const res = await apiClient.patch<{ ok: boolean; data: User }>('/api/users/me', payload);
  return res.data.data;
}

export async function uploadAvatar(uri: string): Promise<string> {
  const formData = new FormData();
  const filename = uri.split('/').pop() ?? 'avatar.jpg';
  const ext = filename.split('.').pop()?.toLowerCase() ?? 'jpg';
  const mimeType = ext === 'png' ? 'image/png' : 'image/jpeg';

  formData.append('file', {
    uri,
    name: filename,
    type: mimeType,
  } as unknown as Blob);

  const res = await apiClient.post<{ ok: boolean; data: { url: string } }>(
    '/api/users/me/avatar',
    formData,
    {
      headers: { 'Content-Type': 'multipart/form-data' },
    }
  );
  return res.data.data.url;
}

export async function getOnlineCount(): Promise<number> {
  const res = await apiClient.get<{ ok: boolean; data: { count: number } }>('/api/online');
  return res.data.data.count;
}

// ===== Admin API =====

export interface AdminStats {
  totalMessages: number;
  messagesToday: number;
  activeUsersToday: number;
}

export async function getAdminStats(): Promise<AdminStats> {
  const res = await apiClient.get<{ ok: boolean; data: AdminStats }>('/api/admin/stats');
  return res.data.data;
}

export async function banUser(userId: string, reason?: string): Promise<void> {
  await apiClient.post('/api/users/ban', { userId, reason });
}

export async function unbanUser(userId: string): Promise<void> {
  await apiClient.post('/api/users/unban', { userId });
}

export async function updateUserRole(userId: string, role: string): Promise<void> {
  await apiClient.patch('/api/users/role', { userId, role });
}

// ===== Account =====

export async function deleteAccount(): Promise<void> {
  await apiClient.delete('/api/auth/account');
}
