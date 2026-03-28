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

export async function getOnlineUserIds(): Promise<string[]> {
  const res = await apiClient.get<{ ok: boolean; data: string[] }>('/api/users/online');
  return res.data.data ?? [];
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

// ===== Reports =====

export async function reportUser(reportedUserId: string, reason: string, messageId?: string): Promise<void> {
  await apiClient.post('/api/reports', { reportedUserId, reason, messageId });
}

// ===== Block =====

export interface BlockedUser {
  id: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
}

export async function blockUser(userId: string): Promise<void> {
  await apiClient.post(`/api/users/${userId}/block`);
}

export async function unblockUser(userId: string): Promise<void> {
  await apiClient.delete(`/api/users/${userId}/block`);
}

export async function getBlockedUsers(): Promise<BlockedUser[]> {
  const res = await apiClient.get<{ ok: boolean; data: BlockedUser[] }>('/api/users/blocked');
  return res.data.data ?? [];
}

// ===== Account =====

export async function deleteAccount(): Promise<void> {
  await apiClient.delete('/api/auth/account');
}
