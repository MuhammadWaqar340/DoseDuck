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

export const radius = {
  sm: 10,
  md: 14,
  lg: 20,
  xl: 28,
  full: 9999,
} as const;

/** Minimum touch target (dp). Bigger than the 48dp Android minimum on purpose: many users are older. */
export const touch = { min: 52, large: 64, hero: 76 } as const;

export const shadows = {
  light: {
    card: '0 1px 2px rgba(23, 37, 44, 0.05), 0 4px 16px rgba(23, 37, 44, 0.06)',
    raised: '0 8px 24px rgba(23, 37, 44, 0.12)',
  },
  dark: {
    card: '0 0 0 rgba(0, 0, 0, 0)',
    raised: '0 8px 24px rgba(0, 0, 0, 0.4)',
  },
} as const;

export const motion = {
  fast: 150,
  base: 250,
  slow: 400,
  /** Dosey's idle bob, and the quicker bob when a dose is due. */
  bobCalm: 1200,
  bobUrgent: 280,
} as const;
