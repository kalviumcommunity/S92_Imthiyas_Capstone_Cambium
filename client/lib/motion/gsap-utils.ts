"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

let registered = false;

/**
 * Registers GSAP plugins safely on the browser client once.
 */
export function registerCambiumGsap() {
  if (typeof window === "undefined") {
    return { gsap: null, ScrollTrigger: null };
  }
  if (!registered) {
    gsap.registerPlugin(ScrollTrigger);
    registered = true;
  }
  return { gsap, ScrollTrigger };
}

/**
 * Creates a GSAP matchMedia context that automatically honours `prefers-reduced-motion: reduce`
 * and skips displaced/scrubbed choreography cleanly when reduced motion is active.
 */
export function runReducedMotionSafeGsap(
  scopeEl: HTMLElement | null,
  setupAnimated: (context: gsap.Context) => void,
  setupReduced?: () => void,
): () => void {
  if (typeof window === "undefined" || !scopeEl) {
    return () => {};
  }

  registerCambiumGsap();
  const mm = gsap.matchMedia();

  mm.add("(prefers-reduced-motion: no-preference)", (context) => {
    setupAnimated(context);
  });

  if (setupReduced) {
    mm.add("(prefers-reduced-motion: reduce)", () => {
      setupReduced();
    });
  }

  return () => {
    mm.revert();
  };
}
