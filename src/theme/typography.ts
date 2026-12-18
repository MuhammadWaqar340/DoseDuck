import type { TextStyle } from 'react-native';

/**
 * Nunito, embedded at build time by the expo-font config plugin (see app.json).
 * Rounded terminals match Dosey; open shapes and a tall x-height keep it easy to read.
 * Body text starts at 17 so reminders are readable without glasses.
 */
export const fontFamily = 'Nunito';

export const type = {
  display: { fontFamily, fontSize: 34, lineHeight: 40, fontWeight: '800', letterSpacing: -0.4 },
  title: { fontFamily, fontSize: 28, lineHeight: 34, fontWeight: '800', letterSpacing: -0.2 },
  headline: { fontFamily, fontSize: 22, lineHeight: 28, fontWeight: '800' },
  subtitle: { fontFamily, fontSize: 19, lineHeight: 26, fontWeight: '700' },
  body: { fontFamily, fontSize: 17, lineHeight: 25, fontWeight: '500' },
  bodyStrong: { fontFamily, fontSize: 17, lineHeight: 25, fontWeight: '700' },
  label: { fontFamily, fontSize: 15, lineHeight: 20, fontWeight: '700' },
  caption: { fontFamily, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  overline: { fontFamily, fontSize: 13, lineHeight: 16, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase' },
  button: { fontFamily, fontSize: 18, lineHeight: 24, fontWeight: '800' },
  buttonSmall: { fontFamily, fontSize: 16, lineHeight: 22, fontWeight: '700' },
} as const satisfies Record<string, TextStyle>;

export type TypeVariant = keyof typeof type;
