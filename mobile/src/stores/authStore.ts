import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { User } from '../api/auth';
import { login as apiLogin, register as apiRegister, logout as apiLogout, getMe } from '../api/auth';
import { setForceLogoutHandler } from '../api/client';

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

export const useAuthStore = create<AuthState>((set, get) => {
  // При force logout из interceptor — сразу обновляем состояние
  setForceLogoutHandler(() => {
    set({ user: null, token: null, isAuthenticated: false });
  });

  return {
    user: null,
    token: null,
    isLoading: true,
    isAuthenticated: false,

    initialize: async () => {
      try {
        const token = await AsyncStorage.getItem('accessToken');
        if (!token) {
          // Нет access token — пробуем refresh
          const refreshToken = await AsyncStorage.getItem('refreshToken');
          if (!refreshToken) {
            set({ isLoading: false, isAuthenticated: false });
            return;
          }
          // getMe вызовет 401 → interceptor сделает refresh автоматически
        }

        const user = await getMe();
        const currentToken = await AsyncStorage.getItem('accessToken');
        set({ user, token: currentToken, isAuthenticated: true, isLoading: false });
      } catch {
        await AsyncStorage.multiRemove(['accessToken', 'refreshToken']);
        set({ user: null, token: null, isAuthenticated: false, isLoading: false });
      }
    },

    login: async (email: string, password: string) => {
      const { user, accessToken, refreshToken } = await apiLogin(email, password);
      await AsyncStorage.setItem('accessToken', accessToken);
      await AsyncStorage.setItem('refreshToken', refreshToken);
      set({ user, token: accessToken, isAuthenticated: true });
    },

    register: async (email: string, password: string, firstName: string, lastName: string) => {
      const { user, accessToken, refreshToken } = await apiRegister(email, password, firstName, lastName);
      await AsyncStorage.setItem('accessToken', accessToken);
      await AsyncStorage.setItem('refreshToken', refreshToken);
      set({ user, token: accessToken, isAuthenticated: true });
    },

    logout: async () => {
      try {
        await apiLogout();
      } catch {
        // Игнорируем ошибки при логауте
      }
      await AsyncStorage.multiRemove(['accessToken', 'refreshToken']);
      set({ user: null, token: null, isAuthenticated: false });
    },

    setUser: (user: User) => {
      set({ user });
    },
  };
});
