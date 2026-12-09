import type { Variants } from "framer-motion";
import { CAMBIUM_DURATION, CAMBIUM_EASING, CAMBIUM_SPRING, CAMBIUM_STAGGER } from "./motion-tokens";

/**
 * All variants animate GPU-composited properties (transform + opacity) only
 * to prevent layout recalculation and preserve 60fps interaction responsiveness.
 */
export const fadeUpVariants: Variants = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: CAMBIUM_DURATION.normal,
      ease: [...CAMBIUM_EASING.livingEaseOut],
    },
  },
  exit: {
    opacity: 0,
    y: -6,
    transition: {
      duration: CAMBIUM_DURATION.fast,
      ease: [...CAMBIUM_EASING.exit],
    },
  },
};

export const panelVariants: Variants = {
  hidden: { opacity: 0, x: 16 },
  visible: {
    opacity: 1,
    x: 0,
    transition: {
      duration: CAMBIUM_DURATION.normal,
      ease: [...CAMBIUM_EASING.botanicalSettle],
    },
  },
  exit: {
    opacity: 0,
    x: 12,
    transition: {
      duration: CAMBIUM_DURATION.fast,
      ease: [...CAMBIUM_EASING.exit],
    },
  },
};

export const modalVariants: Variants = {
  hidden: { opacity: 0, scale: 0.97, y: 8 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: CAMBIUM_SPRING.snappy,
  },
  exit: {
    opacity: 0,
    scale: 0.98,
    y: 6,
    transition: {
      duration: CAMBIUM_DURATION.fast,
      ease: [...CAMBIUM_EASING.exit],
    },
  },
};

export const listItemVariants: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: CAMBIUM_DURATION.normal,
      ease: [...CAMBIUM_EASING.livingEaseOut],
    },
  },
};

export const staggerContainerVariants = (staggerSeconds: number = CAMBIUM_STAGGER.standard): Variants => ({
  hidden: {},
  visible: {
    transition: {
      staggerChildren: staggerSeconds,
    },
  },
});

export const statusShakeVariants: Variants = {
  idle: { x: 0 },
  error: {
    x: [0, -5, 5, -3, 3, 0],
    transition: { duration: 0.32, ease: "easeInOut" },
  },
};
