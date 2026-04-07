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

// Флаг чтобы не делать параллельные refresh запросы
let isRefreshing = false;
let refreshPromise: Promise<string | null> | null = null;

async function doRefresh(): Promise<string | null> {
  const storedRefresh = await AsyncStorage.getItem('refreshToken');
  if (!storedRefresh) return null;

  try {
    // Используем чистый axios чтобы не попасть в цикл interceptor'ов
    const res = await axios.post<{ ok: boolean; data: { accessToken: string; refreshToken: string } }>(
      `${API_BASE_URL}/api/auth/refresh`,
      {},
      { headers: { 'X-Refresh-Token': storedRefresh }, timeout: 10000 }
    );
    const { accessToken, refreshToken } = res.data.data;
    await AsyncStorage.setItem('accessToken', accessToken);
    await AsyncStorage.setItem('refreshToken', refreshToken);
    return accessToken;
  } catch {
    // Refresh не удался — разлогиниваем
    await AsyncStorage.multiRemove(['accessToken', 'refreshToken']);
    return null;
  }
}

// Response interceptor — автоматический refresh при 401
apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean };

    console.log('API ERROR:', error.config?.method, error.config?.url, error.response?.status, JSON.stringify(error.response?.data ?? '').slice(0, 200));

    // Если 401 и это не повторный запрос и не сам refresh
    if (
      error.response?.status === 401 &&
      !originalRequest._retry &&
      !originalRequest.url?.includes('/api/auth/refresh') &&
      !originalRequest.url?.includes('/api/auth/login') &&
      !originalRequest.url?.includes('/api/auth/register')
    ) {
      originalRequest._retry = true;

      // Один refresh за раз
      if (!isRefreshing) {
        isRefreshing = true;
        refreshPromise = doRefresh().finally(() => {
          isRefreshing = false;
          refreshPromise = null;
        });
      }

      const newToken = await refreshPromise;
      if (newToken) {
        originalRequest.headers.Authorization = `Bearer ${newToken}`;
        return apiClient(originalRequest);
      }

      // Refresh не удался — очищаем (authStore среагирует на отсутствие токена)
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
