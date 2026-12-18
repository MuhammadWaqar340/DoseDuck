import { useColorScheme } from 'react-native';

import { palette, type ThemeColors } from './colors';
import { useThemePreference } from './theme-preference';
import { shadows } from './tokens';

export type Theme = {
  scheme: 'light' | 'dark';
  colors: ThemeColors;
  shadows: { card: string; raised: string };
};

/**
 * The current colours and shadows: the light or dark choice in Settings, or the
 * phone's own mode when that choice is Automatic.
 */
export function useTheme(): Theme {
  const phone = useColorScheme();
  const preference = useThemePreference();
  const scheme = preference === 'system' ? (phone === 'dark' ? 'dark' : 'light') : preference;
  return { scheme, colors: palette[scheme], shadows: shadows[scheme] };
}
