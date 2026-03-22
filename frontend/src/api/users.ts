import { api } from "./client";
import type { User, UserPublic, UserRole } from "@/types";

export const usersApi = {
  getUsers: () => api.get<User[]>("/users"),

  getUser: (userId: string) => api.get<UserPublic>(`/users/${userId}`),

  updateProfile: (data: {
    firstName?: string;
    lastName?: string;
    bio?: string;
  }) => api.patch<UserPublic>("/users/me", data),

  uploadAvatar: (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return api.upload<{ avatarUrl: string }>("/users/me/avatar", fd);
  },

  banUser: (userId: string, reason?: string) =>
    api.post<{ ok: boolean }>("/users/ban", { userId, reason }),

  unbanUser: (userId: string) =>
    api.post<{ ok: boolean }>("/users/unban", { userId }),

  updateRole: (userId: string, role: UserRole) =>
    api.patch<{ ok: boolean }>("/users/role", { userId, role }),

  getOrCreateDirect: (userId: string) =>
    api.get<{ chatId: string }>(`/users/direct/${userId}`),

  getAdminStats: () =>
    api.get<{ totalMessages: number; messagesToday: number; activeUsersToday: number }>("/admin/stats"),

  getSystemInfo: () =>
    api.get<{ uptime: string; version: string }>("/admin/system"),
};
