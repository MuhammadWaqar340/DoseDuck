/**
 * DoseDuck colour tokens. Light and dark share the same names, so components
 * never branch on the scheme. Every text/background pair here passes WCAG AA
 * (4.5:1) in both themes; see the design system page for the measured ratios.
 */
export const palette = {
  light: {
    /** Page background: warm cream, softer than white for long reading. */
    background: '#FFFBF2',
    /** Cards, inputs, sheets. */
    surface: '#FFFFFF',
    /** Warm tinted panel (time chips, quiet buttons). */
    surfaceAlt: '#FFF3DA',
    /** Pressed rows, tracks, disabled fills. */
    surfaceSunken: '#F6F0E3',
    border: '#EDE3CF',
    borderStrong: '#D8CBB0',
    text: '#17252C',
    textMuted: '#56656D',
    /** Pond teal: primary actions, links, selected states. */
    primary: '#0E7482',
    primaryPressed: '#0B5F6B',
    onPrimary: '#FFFFFF',
    primarySoft: '#DDF2F4',
    onPrimarySoft: '#0B5F6B',
    /** Dosey yellow: the brand accent and the main action on pond surfaces. */
    accent: '#FFC93C',
    accentPressed: '#F5B312',
    onAccent: '#17252C',
    accentSoft: '#FFF1C7',
    onAccentSoft: '#6B4A00',
    /** Deep pond: hero panels and the full-screen reminder. */
    pond: '#0B5F6B',
    onPond: '#FFFFFF',
    onPondMuted: '#CDEBEE',
    success: '#187A45',
    successSoft: '#E1F4E8',
    warning: '#A65A00',
    warningSoft: '#FFF0D6',
    danger: '#B42F35',
    dangerSoft: '#FCE4E4',
    /** Dim layer behind sheets and dialogs. */
    scrim: 'rgba(23,37,44,0.45)',
  },
  dark: {
    background: '#0D181C',
    surface: '#15252A',
    surfaceAlt: '#1C3036',
    surfaceSunken: '#112024',
    border: '#26393F',
    borderStrong: '#36505A',
    text: '#F2EEE3',
    textMuted: '#A3B3B9',
    primary: '#4FC3CF',
    primaryPressed: '#3AAAB6',
    onPrimary: '#062B31',
    primarySoft: '#123E45',
    onPrimarySoft: '#9FE3EA',
    accent: '#FFC93C',
    accentPressed: '#F5B312',
    onAccent: '#17252C',
    accentSoft: '#3A3016',
    onAccentSoft: '#F5DE9A',
    pond: '#0A4A54',
    onPond: '#FFFFFF',
    onPondMuted: '#BFE3E7',
    success: '#4CC985',
    successSoft: '#14352A',
    warning: '#F7B955',
    warningSoft: '#3A2E14',
    danger: '#FF8A8A',
    dangerSoft: '#3D1E21',
    scrim: 'rgba(0,0,0,0.6)',
  },
} as const;

export type ColorName = keyof typeof palette.light;
export type ThemeColors = Record<ColorName, string>;

/** Colours a person can give a medicine. Dosey's pill wing takes this colour. */
export const medicineColors = ['#FF8A3D', '#E5527A', '#8B5CF6', '#3B82F6', '#14A3A3', '#22A559', '#F5B312'] as const;
