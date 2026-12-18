import { useColorScheme } from 'react-native';

import { palette, type ThemeColors } from './colors';
import { shadows } from './tokens';

export type Theme = {
  scheme: 'light' | 'dark';
  colors: ThemeColors;
  shadows: { card: string; raised: string };
};

/** The current colours and shadows for the phone's light or dark mode. */
export function useTheme(): Theme {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  return { scheme, colors: palette[scheme], shadows: shadows[scheme] };
}
