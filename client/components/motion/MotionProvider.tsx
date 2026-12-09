"use client";

import React from "react";
import { LazyMotion, MotionConfig, domAnimation } from "framer-motion";
import { CAMBIUM_EASING, CAMBIUM_DURATION } from "@/lib/motion/motion-tokens";

interface MotionProviderProps {
  children: React.ReactNode;
}

/**
 * Tree-shaken motion configuration provider (`domAnimation` only)
 * enforcing OS `prefers-reduced-motion` across all descendant `m.*` primitives.
 */
export function MotionProvider({ children }: MotionProviderProps) {
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig
        reducedMotion="user"
        transition={{
          duration: CAMBIUM_DURATION.normal,
          ease: [...CAMBIUM_EASING.livingEaseOut],
        }}
      >
        {children}
      </MotionConfig>
    </LazyMotion>
  );
}
