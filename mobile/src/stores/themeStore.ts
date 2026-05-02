import { create } from 'zustand';

interface ThemeState {
  isLoaded: boolean;
  initialize: () => Promise<void>;
}

export const useThemeStore = create<ThemeState>((set) => ({
  isLoaded: false,
  initialize: async () => {
    set({ isLoaded: true });
  },
}));
