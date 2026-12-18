import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#1F2933',
    textSecondary: '#5F6B76',
    background: '#FFFBEF',
    card: '#FFFFFF',
    border: '#EADFC4',
    primary: '#F2A516',
    primaryText: '#3B2A00',
    pond: '#5DB7DE',
    success: '#2E9E5B',
    danger: '#D64545',
    muted: '#F3ECDA',
  },
  dark: {
    text: '#F5F1E6',
    textSecondary: '#B8B2A3',
    background: '#15171A',
    card: '#202329',
    border: '#33373F',
    primary: '#F6C445',
    primaryText: '#2A1E00',
    pond: '#3A8DB5',
    success: '#4CC27F',
    danger: '#F06B6B',
    muted: '#2A2D33',
  },
} as const;

export type ThemeColors = { [K in keyof typeof Colors.light]: string };

export const Spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;
export const Radius = { sm: 8, md: 14, lg: 22, pill: 999 } as const;

export const Fonts = Platform.select({
  ios: { rounded: 'ui-rounded' },
  default: { rounded: undefined },
});
