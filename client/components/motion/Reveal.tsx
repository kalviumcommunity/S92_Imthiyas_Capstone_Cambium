"use client";

import React from "react";
import { m } from "framer-motion";
import { CAMBIUM_DURATION, CAMBIUM_EASING, CAMBIUM_VIEWPORT } from "@/lib/motion/motion-tokens";
import { usePrefersReducedMotion } from "@/lib/motion/reduced-motion";

interface RevealProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  yOffset?: number;
  immediate?: boolean;
}

/**
 * Accessible entrance wrapper built on tree-shaken `m.div`.
 * Never pins initial opacity to 0 when reduced motion is active, and supports immediate above-the-fold rendering.
 */
export function Reveal({
  children,
  className = "",
  delay = 0,
  yOffset = 10,
  immediate = false,
}: RevealProps) {
  const prefersReduced = usePrefersReducedMotion();

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  if (immediate) {
    return (
      <m.div
        initial={{ opacity: 0.92, y: Math.min(8, yOffset) }}
        animate={{ opacity: 1, y: 0 }}
        transition={{
          duration: CAMBIUM_DURATION.normal,
          delay,
          ease: [...CAMBIUM_EASING.livingEaseOut],
        }}
        className={className}
      >
        {children}
      </m.div>
    );
  }

  return (
    <m.div
      initial={{ opacity: 0.01, y: yOffset }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={CAMBIUM_VIEWPORT}
      transition={{
        duration: CAMBIUM_DURATION.normal,
        delay,
        ease: [...CAMBIUM_EASING.livingEaseOut],
      }}
      className={className}
    >
      {children}
    </m.div>
  );
}
