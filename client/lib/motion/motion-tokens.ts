/**
 * Canonical Cambium Living Materials Motion Tokens.
 * Mirrors W3C DTCG definitions in `tokens/cambium.tokens.json`.
 */

export const CAMBIUM_DURATION = {
  instant: 0.09,
  fast: 0.15,
  normal: 0.26,
  editorial: 0.52,
  slow: 0.72,
} as const;

export const CAMBIUM_EASING = {
  livingEaseOut: [0.16, 1, 0.3, 1] as const,
  botanicalSettle: [0.22, 1, 0.36, 1] as const,
  exit: [0.4, 0, 1, 1] as const,
} as const;

export const CAMBIUM_SPRING = {
  snappy: { type: "spring", stiffness: 420, damping: 32, mass: 0.9 } as const,
  gentle: { type: "spring", stiffness: 240, damping: 26, mass: 1 } as const,
  tabIndicator: { type: "spring", stiffness: 380, damping: 30, mass: 0.85 } as const,
} as const;

export const CAMBIUM_STAGGER = {
  tight: 0.035,
  standard: 0.06,
  editorial: 0.085,
} as const;

export const CAMBIUM_VIEWPORT = {
  once: true,
  amount: 0.15,
  margin: "0px 0px -48px 0px",
} as const;
