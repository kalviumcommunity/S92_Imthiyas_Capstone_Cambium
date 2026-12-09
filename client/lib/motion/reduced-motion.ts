"use client";

import { useEffect, useState } from "react";
import type { Transition } from "framer-motion";
import { CAMBIUM_DURATION } from "./motion-tokens";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

export function isReducedMotionPreferred(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

export function usePrefersReducedMotion(): boolean {
  const [prefersReduced, setPrefersReduced] = useState<boolean>(() => isReducedMotionPreferred());

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mediaQuery = window.matchMedia(REDUCED_MOTION_QUERY);
    const onChange = () => setPrefersReduced(mediaQuery.matches);
    onChange();
    if (typeof mediaQuery.addEventListener === "function") {
      mediaQuery.addEventListener("change", onChange);
      return () => mediaQuery.removeEventListener("change", onChange);
    }
    mediaQuery.addListener(onChange);
    return () => mediaQuery.removeListener(onChange);
  }, []);

  return prefersReduced;
}

export function getReducedMotionTransition(
  normalTransition: Transition,
  prefersReduced: boolean,
): Transition {
  if (prefersReduced) {
    return { duration: 0.01 };
  }
  return normalTransition;
}

export const INSTANT_TRANSITION: Transition = {
  duration: CAMBIUM_DURATION.instant,
};
