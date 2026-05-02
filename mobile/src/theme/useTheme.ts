import { lightColors } from './colors';
import type { ThemeColors } from './colors';

export function useTheme(): { colors: ThemeColors; isDark: boolean } {
  return {
    colors: lightColors,
    isDark: false,
  };
}
