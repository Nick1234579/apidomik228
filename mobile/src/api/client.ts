import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE_URL } from '../config';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

let isRefreshing = false;
let failedQueue: Array<{
  resolve: (token: string) => void;
  reject: (err: unknown) => void;
}> = [];

function processQueue(error: unknown, token: string | null) {
  failedQueue.forEach(({ resolve, reject }) => {
    if (token) resolve(token);
    else reject(error);
  });
  failedQueue = [];
}

// Колбэк для принудительного логаута — устанавливается из authStore
let onForceLogout: (() => void) | null = null;
export function setForceLogoutHandler(handler: () => void) {
  onForceLogout = handler;
}

async function doRefresh(): Promise<string | null> {
  const refreshToken = await AsyncStorage.getItem('refreshToken');
  if (!refreshToken) return null;

  try {
    const res = await axios.post(
      `${API_BASE_URL}/api/auth/refresh`,
      {},
      {
        headers: { 'X-Refresh-Token': refreshToken },
        timeout: 10000,
      }
    );

    const { accessToken: newAccess, refreshToken: newRefresh } = res.data.data;
    if (newAccess && newRefresh) {
      await AsyncStorage.setItem('accessToken', newAccess);
      await AsyncStorage.setItem('refreshToken', newRefresh);
      return newAccess;
    }
    return null;
  } catch {
    return null;
  }
}

// Request interceptor — добавляем Bearer токен из AsyncStorage
apiClient.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    try {
      const token = await AsyncStorage.getItem('accessToken');
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    } catch {
      // Игнорируем ошибки чтения токена
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor — автоматический refresh при 401
apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean };

    if (
      error.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !originalRequest.url?.includes('/auth/login') &&
      !originalRequest.url?.includes('/auth/register') &&
      !originalRequest.url?.includes('/auth/refresh')
    ) {
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({
            resolve: (token: string) => {
              originalRequest.headers.Authorization = `Bearer ${token}`;
              resolve(apiClient(originalRequest));
            },
            reject,
          });
        });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const newToken = await doRefresh();
        if (newToken) {
          processQueue(null, newToken);
          originalRequest.headers.Authorization = `Bearer ${newToken}`;
          return apiClient(originalRequest);
        }
        // Refresh не удался — разлогиниваем
        processQueue(error, null);
        await AsyncStorage.multiRemove(['accessToken', 'refreshToken']);
        onForceLogout?.();
        return Promise.reject(error);
      } catch (refreshError) {
        processQueue(refreshError, null);
        await AsyncStorage.multiRemove(['accessToken', 'refreshToken']);
        onForceLogout?.();
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

export function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { error?: { message?: string } } | undefined;
    return data?.error?.message ?? error.message ?? 'Неизвестная ошибка';
  }
  if (error instanceof Error) return error.message;
  return 'Неизвестная ошибка';
}
