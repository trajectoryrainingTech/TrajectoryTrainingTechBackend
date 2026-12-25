/**
 * Design tokens for Trajectory Training and Consultancy.
 * These four colours are the entire brand palette — do not introduce accents.
 * Mirrored into CSS custom properties in `client/app/globals.css` and
 * consumed by `client/tailwind.config.ts`.
 */

export const colorTokens = {
  /** Deep Navy — primary surface / darkest text */
  navy: '#18244E',
  /** Royal Blue — primary action, headings on light surfaces */
  royal: '#243D86',
  /** Teal Cyan — single accent for emphasis, links, focus rings */
  teal: '#149AB8',
  /** Pure White — page background, inverse text */
  white: '#FFFFFF',
} as const;

export type ColorTokenName = keyof typeof colorTokens;

/** Tailwind utility-safe aliases (`bg-navy`, `text-teal`, …). */
export const colorAliases: Record<ColorTokenName, string> = {
  navy: 'navy',
  royal: 'royal',
  teal: 'teal',
  white: 'white',
};

/** Type scale — fluid clamp() values, 1.25 ratio, no display-font gimmicks. */
export const typeScale = {
  xs: '0.75rem',
  sm: '0.875rem',
  base: '1rem',
  lg: '1.125rem',
  xl: '1.25rem',
  '2xl': '1.5rem',
  '3xl': 'clamp(1.75rem, 1.6rem + 0.8vw, 2.25rem)',
  '4xl': 'clamp(2.125rem, 1.9rem + 1.2vw, 3rem)',
  '5xl': 'clamp(2.5rem, 2.1rem + 2vw, 3.75rem)',
} as const;

/** Section rhythm — used by the builder for the spacing token control. */
export const spacingTokens = {
  none: '0',
  sm: 'clamp(2.5rem, 2rem + 2vw, 3.5rem)',
  md: 'clamp(3.5rem, 2.8rem + 3vw, 5rem)',
  lg: 'clamp(4.5rem, 3.5rem + 4vw, 7rem)',
  xl: 'clamp(6rem, 4.5rem + 6vw, 9rem)',
} as const;

export type SpacingTokenName = keyof typeof spacingTokens;

/** Content column widths, kept in one place so every page lines up. */
export const layoutTokens = {
  contentMax: '1200px',
  proseMax: '68ch',
  headerHeight: '68px',
  radius: '10px',
  radiusSm: '6px',
} as const;

/** Section types the visual builder understands, in default render order. */
export const sectionOrder = [
  'hero',
  'mission',
  'teacher_training',
  'student_tracks',
  'iot_robotics_labs',
  'social_showcase',
  'testimonials',
  'faq',
  'cta_contact',
] as const;
