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

// Response interceptor — обрабатываем ошибки
apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    console.log('API ERROR:', error.config?.method, error.config?.url, error.response?.status, JSON.stringify(error.response?.data ?? '').slice(0, 200));
    if (error.response?.status === 401) {
      // Удаляем токен при 401
      await AsyncStorage.removeItem('accessToken');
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
