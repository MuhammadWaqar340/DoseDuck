/** Spacing on a 4-point grid. Screens use `spacing.screen` for edge padding. */
export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  screen: 20,
  xl: 24,
  xxl: 32,
  huge: 48,
} as const;

/**
 * Corner radii. Soft and generous on purpose: cards and tappable rows use `lg`,
 * small tiles and inputs `md`, the Today hero and big panels `xl`. Buttons, chips
 * and pills are always fully round (`full`).
 */
export const radius = {
  sm: 12,
  md: 16,
  lg: 24,
  xl: 32,
  full: 9999,
} as const;

/** Minimum touch target (dp). Bigger than the 48dp Android minimum on purpose: many users are older. */
export const touch = { min: 52, large: 64, hero: 76 } as const;

/**
 * Elevation, as `boxShadow` strings (New Architecture: Android 9+ and iOS).
 * Two layers each: a tight contact shadow plus a soft ambient one with negative
 * spread, so surfaces lift off the page without a grey halo. Light shadows are
 * navy-tinted to match the palette. Dark shadows are deeper (black reads weakly
 * on navy) and cards add a faint inner top highlight so their edge still shows.
 *
 * - `soft`: notices, choice rows, small chips that sit on the page
 * - `card`: every Card
 * - `raised`: things that float above cards (pond scene, sheets)
 * - `hero`: the royal pond card on Today, with a blue glow
 * - `button` / `buttonAccent`: filled primary and yellow buttons (coloured glow)
 * - `buttonQuiet`: filled quiet buttons (secondary, danger, round icon buttons)
 * - `bar`: the tab bar and pinned footers, cast upwards
 * - `edge`: the hairline border colour for cards
 */
export const shadows = {
  light: {
    soft: '0 1px 2px rgba(13, 27, 62, 0.05), 0 4px 12px -4px rgba(13, 27, 62, 0.12)',
    card: '0 1px 3px rgba(13, 27, 62, 0.06), 0 10px 28px -8px rgba(13, 27, 62, 0.18)',
    raised: '0 2px 6px rgba(13, 27, 62, 0.08), 0 20px 44px -12px rgba(13, 27, 62, 0.28)',
    hero: '0 4px 10px rgba(17, 48, 127, 0.16), 0 22px 44px -14px rgba(27, 85, 214, 0.55)',
    button: '0 1px 2px rgba(13, 27, 62, 0.10), 0 8px 18px -6px rgba(29, 92, 229, 0.55)',
    buttonAccent: '0 1px 2px rgba(13, 27, 62, 0.12), 0 8px 18px -6px rgba(245, 179, 18, 0.60)',
    buttonQuiet: '0 1px 2px rgba(13, 27, 62, 0.08), 0 4px 10px -4px rgba(13, 27, 62, 0.16)',
    bar: '0 -6px 20px -8px rgba(13, 27, 62, 0.14)',
    edge: 'rgba(13, 27, 62, 0.05)',
  },
  dark: {
    soft: '0 1px 2px rgba(0, 0, 0, 0.30), 0 4px 12px -4px rgba(0, 0, 0, 0.45)',
    card: 'inset 0 1px 0 rgba(255, 255, 255, 0.05), 0 1px 3px rgba(0, 0, 0, 0.40), 0 12px 30px -8px rgba(0, 0, 0, 0.65)',
    raised: '0 2px 6px rgba(0, 0, 0, 0.45), 0 22px 48px -12px rgba(0, 0, 0, 0.75)',
    hero: '0 4px 10px rgba(0, 0, 0, 0.40), 0 22px 48px -14px rgba(24, 68, 174, 0.70)',
    button: '0 1px 2px rgba(0, 0, 0, 0.40), 0 8px 18px -6px rgba(0, 0, 0, 0.65)',
    buttonAccent: '0 1px 2px rgba(0, 0, 0, 0.40), 0 8px 18px -6px rgba(245, 179, 18, 0.35)',
    buttonQuiet: '0 1px 2px rgba(0, 0, 0, 0.35), 0 4px 10px -4px rgba(0, 0, 0, 0.55)',
    bar: '0 -6px 20px -8px rgba(0, 0, 0, 0.6)',
    edge: 'rgba(255, 255, 255, 0.06)',
  },
} as const;

export type Shadows = Record<keyof typeof shadows.light, string>;

export const motion = {
  fast: 150,
  base: 250,
  slow: 400,
  /** Dosey's idle bob, and the quicker bob when a dose is due. */
  bobCalm: 1200,
  bobUrgent: 280,
} as const;
