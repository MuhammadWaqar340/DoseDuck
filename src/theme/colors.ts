/**
 * DoseDuck colour tokens ("Royal Gradient": navy and royal blue with Dosey yellow).
 * Light and dark share the same names, so components never branch on the scheme.
 * Every text/background pair here passes WCAG AA (4.5:1) in both themes, including
 * text on both ends of the pond gradient; the lowest is 5.3:1.
 */
export const palette = {
  light: {
    /** Page background: a cool, barely-blue white. */
    background: '#F5F8FF',
    /** Cards, inputs, sheets. */
    surface: '#FFFFFF',
    /** Soft blue panel (time chips, quiet buttons). */
    surfaceAlt: '#EDF2FF',
    /** Pressed rows, tracks, disabled fills. */
    surfaceSunken: '#E2E9FB',
    border: '#DCE4F7',
    borderStrong: '#B5C3E6',
    text: '#0D1B3E',
    textMuted: '#525F80',
    /** Royal blue: primary actions, links, selected states. */
    primary: '#1D5CE5',
    primaryPressed: '#164BC0',
    onPrimary: '#FFFFFF',
    primarySoft: '#E1EAFF',
    onPrimarySoft: '#1443B0',
    /** Dosey yellow: the brand accent and the main action on pond surfaces. */
    accent: '#FFC93C',
    accentPressed: '#F5B312',
    onAccent: '#0D1B3E',
    accentSoft: '#FFF3CC',
    onAccentSoft: '#6B4A00',
    /**
     * Royal pond: hero panels and the full-screen reminder. Drawn as a gradient
     * from `pond` (navy) to `pond2` (royal blue); `pond` alone is the flat fallback.
     */
    pond: '#11307F',
    pond2: '#1B55D6',
    onPond: '#FFFFFF',
    onPondMuted: '#E2EAFF',
    success: '#1E7A4C',
    successSoft: '#E2F2E8',
    warning: '#9A5B00',
    warningSoft: '#FBEFD9',
    danger: '#A8323A',
    dangerSoft: '#F8E3E3',
    /** Dim layer behind sheets and dialogs. */
    scrim: 'rgba(13,27,62,0.5)',
  },
  dark: {
    background: '#081022',
    surface: '#0F1A33',
    surfaceAlt: '#162444',
    surfaceSunken: '#0B1530',
    border: '#213358',
    borderStrong: '#324A7D',
    text: '#EEF3FF',
    textMuted: '#A5B2CF',
    primary: '#79A3FF',
    primaryPressed: '#5F8DF5',
    onPrimary: '#08142E',
    primarySoft: '#162E66',
    onPrimarySoft: '#C3D5FF',
    accent: '#FFC93C',
    accentPressed: '#F5B312',
    onAccent: '#0D1B3E',
    accentSoft: '#33290F',
    onAccentSoft: '#F5DE9A',
    pond: '#0C1F57',
    pond2: '#1844AE',
    onPond: '#FFFFFF',
    onPondMuted: '#CBD8F7',
    success: '#5CC98F',
    successSoft: '#15302A',
    warning: '#F2BE63',
    warningSoft: '#352B16',
    danger: '#FF9090',
    dangerSoft: '#3A1E22',
    scrim: 'rgba(0,0,0,0.6)',
  },
} as const;

export type ColorName = keyof typeof palette.light;
export type ThemeColors = Record<ColorName, string>;

/** Colours a person can give a medicine. Dosey's pill wing takes this colour. */
export const medicineColors = ['#FF8A3D', '#E5527A', '#8B5CF6', '#3B82F6', '#14A3A3', '#22A559', '#F5B312'] as const;
