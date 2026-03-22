import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';

const THEME_KEY = 'apidome_dark_theme';

interface ThemeState {
  isDark: boolean;
  isLoaded: boolean;
  toggle: () => Promise<void>;
  initialize: () => Promise<void>;
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  isDark: false,
  isLoaded: false,

  initialize: async () => {
    try {
      const saved = await AsyncStorage.getItem(THEME_KEY);
      set({ isDark: saved === 'true', isLoaded: true });
    } catch {
      set({ isLoaded: true });
    }
  },

  toggle: async () => {
    const next = !get().isDark;
    set({ isDark: next });
    try {
      await AsyncStorage.setItem(THEME_KEY, String(next));
    } catch {
      // Игнорируем ошибку сохранения
    }
  },
}));
