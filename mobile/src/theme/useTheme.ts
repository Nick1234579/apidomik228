import { useThemeStore } from '../stores/themeStore';
import { lightColors, darkColors } from './colors';
import type { ThemeColors } from './colors';

export function useTheme(): { colors: ThemeColors; isDark: boolean } {
  const isDark = useThemeStore((s) => s.isDark);
  return {
    colors: isDark ? darkColors : lightColors,
    isDark,
  };
}
