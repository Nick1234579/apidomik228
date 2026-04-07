import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { User } from '../api/auth';
import { login as apiLogin, register as apiRegister, logout as apiLogout, getMe, refreshTokens } from '../api/auth';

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

async function tryRefresh(): Promise<{ accessToken: string; refreshToken: string } | null> {
  try {
    const storedRefresh = await AsyncStorage.getItem('refreshToken');
    if (!storedRefresh) return null;
    const result = await refreshTokens(storedRefresh);
    await AsyncStorage.setItem('accessToken', result.accessToken);
    await AsyncStorage.setItem('refreshToken', result.refreshToken);
    return result;
  } catch {
    return null;
  }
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
        // Нет access токена — пробуем refresh
        const refreshed = await tryRefresh();
        if (refreshed) {
          const user = await getMe();
          set({ user, token: refreshed.accessToken, isAuthenticated: true, isLoading: false });
          return;
        }
        set({ isLoading: false, isAuthenticated: false });
        return;
      }

      // Пробуем получить данные пользователя с сохранённым токеном
      try {
        const user = await getMe();
        set({ user, token, isAuthenticated: true, isLoading: false });
      } catch {
        // Access токен протух — пробуем обновить через refresh
        const refreshed = await tryRefresh();
        if (refreshed) {
          const user = await getMe();
          set({ user, token: refreshed.accessToken, isAuthenticated: true, isLoading: false });
        } else {
          await AsyncStorage.multiRemove(['accessToken', 'refreshToken']);
          set({ user: null, token: null, isAuthenticated: false, isLoading: false });
        }
      }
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
}));
