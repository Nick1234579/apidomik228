import { api } from "./client";
import type { User } from "@/types";

export interface AuthResponse {
  user: User;
}

export const authApi = {
  register: (data: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
  }) => api.post<AuthResponse>("/auth/register", data),

  login: (data: { email: string; password: string }) =>
    api.post<AuthResponse>("/auth/login", data),

  logout: () => api.post<{ ok: boolean }>("/auth/logout"),

  me: () => api.get<User>("/auth/me"),

  refresh: () => api.post<{ ok: boolean }>("/auth/refresh"),
};
