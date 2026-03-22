import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { User } from '../api/auth';
import { login as apiLogin, register as apiRegister, logout as apiLogout, getMe } from '../api/auth';

interface AuthState {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;

  initialize: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, firstName: string, lastName: string) => Promise<void>;
  logout: () => Promise<void>;
  setUser: (user: User) => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  token: null,
  isLoading: true,
  isAuthenticated: false,

  initialize: async () => {
    try {
      const token = await AsyncStorage.getItem('accessToken');
      if (!token) {
        set({ isLoading: false, isAuthenticated: false });
        return;
      }

      // Пробуем получить данные пользователя с сохранённым токеном
      const user = await getMe();
      set({ user, token, isAuthenticated: true, isLoading: false });
    } catch {
      // Токен недействителен — очищаем
      await AsyncStorage.removeItem('accessToken');
      set({ user: null, token: null, isAuthenticated: false, isLoading: false });
    }
  },

  login: async (email: string, password: string) => {
    const { user, accessToken } = await apiLogin(email, password);
    await AsyncStorage.setItem('accessToken', accessToken);
    set({ user, token: accessToken, isAuthenticated: true });
  },

  register: async (email: string, password: string, firstName: string, lastName: string) => {
    const { user, accessToken } = await apiRegister(email, password, firstName, lastName);
    await AsyncStorage.setItem('accessToken', accessToken);
    set({ user, token: accessToken, isAuthenticated: true });
  },

  logout: async () => {
    try {
      await apiLogout();
    } catch {
      // Игнорируем ошибки при логауте
    }
    await AsyncStorage.removeItem('accessToken');
    set({ user: null, token: null, isAuthenticated: false });
  },

  setUser: (user: User) => {
    set({ user });
  },
}));
