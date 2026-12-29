"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { AnimatePresence, m, useReducedMotion } from "framer-motion";
import { CAMBIUM_EASING } from "@/lib/motion/motion-tokens";

export const INTRO_SEEN_STORAGE_KEY = "cambium-intro-seen";
const INTRO_SEQUENCE_DURATION_MS = 1850;
const INTRO_EXIT_DURATION_MS = 260;

export interface CambiumIntroPreloaderProps {
  onComplete?: () => void;
  forceShow?: boolean;
}

/**
 * CambiumIntroPreloader
 * Five-stage "Living Research Instrument" opening sequence transitioning smoothly into the Hero.
 * Uses GPU-composited Motion for React primitives (no continuous canvas loops, no fake telemetry),
 * skips intra-session revisits via sessionStorage, and resolves immediately under prefers-reduced-motion.
 */
export function CambiumIntroPreloader({
  onComplete,
  forceShow = false,
}: CambiumIntroPreloaderProps) {
  const prefersReducedMotion = useReducedMotion();
  const [phase, setPhase] = useState<"active" | "exiting" | "done">("active");

  const completedRef = useRef(false);
  const autoCompleteTimerRef = useRef<number | null>(null);
  const exitTimerRef = useRef<number | null>(null);

  const persistIntroSeen = useCallback(() => {
    try {
      window.sessionStorage.setItem(INTRO_SEEN_STORAGE_KEY, "1");
    } catch {
      // Non-blocking in restricted storage contexts
    }
  }, []);

  const beginExit = useCallback(
    (exitDurationMs: number) => {
      if (completedRef.current) return;
      completedRef.current = true;
      persistIntroSeen();

      if (autoCompleteTimerRef.current !== null) {
        window.clearTimeout(autoCompleteTimerRef.current);
        autoCompleteTimerRef.current = null;
      }

      if (exitDurationMs <= 0) {
        setPhase("done");
        onComplete?.();
        return;
      }

      setPhase("exiting");
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
      }
      exitTimerRef.current = window.setTimeout(() => {
        setPhase("done");
        onComplete?.();
      }, exitDurationMs);
    },
    [onComplete, persistIntroSeen],
  );

  const handleSkip = useCallback(() => {
    beginExit(prefersReducedMotion ? 0 : 160);
  }, [beginExit, prefersReducedMotion]);

  // Fast-skip policy: honor prefers-reduced-motion immediately, replay on browser reload, and skip intra-session SPA returns
  useEffect(() => {
    if (completedRef.current) return;

    const isBrowserReload = (() => {
      try {
        const entries = window.performance?.getEntriesByType?.(
          "navigation",
        ) as PerformanceNavigationTiming[] | undefined;
        return entries?.[0]?.type === "reload";
      } catch {
        return false;
      }
    })();

    const alreadySeenInSession = (() => {
      if (forceShow || isBrowserReload) return false;
      try {
        return window.sessionStorage.getItem(INTRO_SEEN_STORAGE_KEY) === "1";
      } catch {
        return false;
      }
    })();

    if ((!forceShow && prefersReducedMotion) || alreadySeenInSession) {
      const raf = window.requestAnimationFrame(() => {
        beginExit(0);
      });
      return () => window.cancelAnimationFrame(raf);
    }

    autoCompleteTimerRef.current = window.setTimeout(() => {
      beginExit(INTRO_EXIT_DURATION_MS);
    }, INTRO_SEQUENCE_DURATION_MS);

    return () => {
      if (autoCompleteTimerRef.current !== null) {
        window.clearTimeout(autoCompleteTimerRef.current);
        autoCompleteTimerRef.current = null;
      }
    };
  }, [beginExit, forceShow, prefersReducedMotion]);

  // Global Esc shortcut & unmount cleanup
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        handleSkip();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
      }
    };
  }, [handleSkip]);

  return (
    <AnimatePresence>
      {phase !== "done" && (
        <m.div
          key="cambium-intro-instrument"
          role="dialog"
          aria-modal="true"
          aria-label="Cambium Research opening sequence"
          initial={{ opacity: 1, scale: 1 }}
          animate={
            phase === "exiting"
              ? { opacity: 0, scale: 1.012 }
              : { opacity: 1, scale: 1 }
          }
          exit={{ opacity: 0, scale: 1.012 }}
          transition={{
            duration: phase === "exiting" ? 0.24 : 0.2,
            ease: [...CAMBIUM_EASING.livingEaseOut],
          }}
          className="fixed inset-0 z-[10000] bg-[#141A14] text-[#FAF7F0] flex flex-col justify-between p-5 sm:p-10 md:p-12 overflow-hidden select-none font-sans"
        >
          {/* Stage 1A: Subtle Precision Topological Grid (40px minor + 160px major) */}
          <m.div
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.2 }}
            transition={{ duration: 0.3, ease: [...CAMBIUM_EASING.livingEaseOut] }}
            className="absolute inset-0 pointer-events-none z-0"
            style={{
              backgroundImage:
                "linear-gradient(to right, rgba(228,220,203,0.10) 1px, transparent 1px), linear-gradient(to bottom, rgba(228,220,203,0.10) 1px, transparent 1px), linear-gradient(to right, rgba(74,222,128,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(74,222,128,0.08) 1px, transparent 1px)",
              backgroundSize: "40px 40px, 40px 40px, 160px 160px, 160px 160px",
            }}
          />

          {/* Stage 1B: Restrained Radial Instrument Glow & Vignette */}
          <m.div
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.45, ease: [...CAMBIUM_EASING.livingEaseOut] }}
            className="absolute inset-0 pointer-events-none z-1"
            style={{
              background:
                "radial-gradient(circle at 50% 48%, rgba(62,98,72,0.18) 0%, rgba(20,26,20,0.45) 48%, rgba(20,26,20,0.88) 100%)",
            }}
          />

          {/* Top Bar: Truthful Workspace Identifier + Accessible Skip Control */}
          <m.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.32, ease: [...CAMBIUM_EASING.livingEaseOut] }}
            className="relative z-10 flex items-center justify-between gap-3 w-full max-w-6xl mx-auto"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-6 h-6 flex items-center justify-center shrink-0">
                <img
                  src="/public_logo/cambium-logo-dark.svg"
                  alt=""
                  aria-hidden="true"
                  className="w-full h-full object-contain"
                />
              </div>
              <span className="font-mono text-[10.5px] sm:text-[11px] uppercase tracking-[0.16em] text-[#A3B899] truncate">
                CAMBIUM RESEARCH · WORKSPACE
              </span>
            </div>

            <button
              type="button"
              onClick={handleSkip}
              className="shrink-0 text-[11px] font-mono tracking-wider uppercase px-3 py-1.5 rounded-full border border-[#3E6248]/50 bg-[#1B231D]/90 hover:bg-[#253228] text-[#EDEAE2] transition-colors cursor-pointer inline-flex items-center gap-1.5 shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4ADE80]"
            >
              <span>Skip [Esc]</span>
              <ArrowRight size={11} className="text-[#4ADE80]" aria-hidden="true" />
            </button>
          </m.div>

          {/* Centerpiece: Stage 2 Emblem -> Stage 3 Wordmark -> Stage 4 Descriptor */}
          <div className="relative z-10 flex flex-col items-center justify-center text-center my-auto px-2 sm:px-4 max-w-5xl mx-auto w-full">
            {/* Stage 2: Official Dual Fibonacci Spiral Emblem (finite settle, no infinite spin) */}
            <m.div
              initial={{ opacity: 0, scale: 0.94, rotate: -6 }}
              animate={{ opacity: 1, scale: 1, rotate: 0 }}
              transition={{
                duration: 0.55,
                delay: 0.25,
                ease: [...CAMBIUM_EASING.botanicalSettle],
              }}
              className="relative mb-6 sm:mb-8 flex items-center justify-center"
            >
              <div
                aria-hidden="true"
                className="w-14 h-14 sm:w-16 sm:h-16 flex items-center justify-center rounded-2xl bg-[#18231B]/60 border border-[#3E6248]/30 p-2.5 shadow-[0_0_28px_rgba(74,222,128,0.16)]"
              >
                <img
                  src="/public_logo/cambium-logo-dark.svg"
                  alt=""
                  aria-hidden="true"
                  className="w-full h-full object-contain"
                />
              </div>
            </m.div>

            {/* Stage 3: Monumental CAMBIUM RESEARCH Wordmark + Finite Axis Line */}
            <div className="relative overflow-visible py-2 sm:py-3 w-full">
              <svg
                aria-hidden="true"
                className="absolute inset-0 w-full h-full pointer-events-none overflow-visible"
              >
                <m.line
                  x1="8%"
                  y1="50%"
                  x2="92%"
                  y2="50%"
                  stroke="#3E6248"
                  strokeWidth="1"
                  strokeDasharray="4 6"
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: 1, opacity: 0.45 }}
                  transition={{
                    pathLength: { duration: 0.65, delay: 0.55, ease: [...CAMBIUM_EASING.livingEaseOut] },
                    opacity: { duration: 0.35, delay: 0.55 },
                  }}
                />
                {[12, 32, 50, 68, 88].map((pct, idx) => (
                  <m.circle
                    key={pct}
                    cx={`${pct}%`}
                    cy="50%"
                    r="2.2"
                    fill="#66866A"
                    initial={{ opacity: 0, scale: 0.5 }}
                    animate={{ opacity: 0.85, scale: 1 }}
                    transition={{
                      duration: 0.3,
                      delay: 0.68 + idx * 0.06,
                      ease: [...CAMBIUM_EASING.livingEaseOut],
                    }}
                  />
                ))}
              </svg>

              {/* Styled presentation heading so Landing Hero owns the document's single <h1> */}
              <div
                aria-label="Cambium Research"
                className="relative font-sans font-bold text-[34px] sm:text-6xl md:text-7xl lg:text-[88px] tracking-[-0.04em] leading-none uppercase m-0 flex flex-wrap items-center justify-center gap-x-3 sm:gap-x-5 gap-y-1 text-[#FAF7F0]"
              >
                <m.span
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.45,
                    delay: 0.6,
                    ease: [...CAMBIUM_EASING.livingEaseOut],
                  }}
                  className="inline-block"
                >
                  CAMBIUM
                </m.span>
                <m.span
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{
                    duration: 0.48,
                    delay: 0.82,
                    ease: [...CAMBIUM_EASING.livingEaseOut],
                  }}
                  className="inline-block font-light tracking-[0.04em] text-[#78A880]"
                >
                  RESEARCH
                </m.span>
              </div>
            </div>

            {/* Stage 4: Editorial Serif Descriptor & Neutral Brand Capabilities */}
            <div className="mt-5 sm:mt-6 flex flex-col items-center gap-2">
              <m.p
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.4,
                  delay: 1.05,
                  ease: [...CAMBIUM_EASING.livingEaseOut],
                }}
                className="font-serif italic text-base sm:text-lg text-[#EDEAE2] m-0 font-normal"
              >
                The Research Operating System.
              </m.p>
              <m.span
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.35,
                  delay: 1.24,
                  ease: [...CAMBIUM_EASING.livingEaseOut],
                }}
                className="font-mono text-[10px] sm:text-[11px] text-[#A3B899] tracking-[0.16em] uppercase"
              >
                DISCOVERY · KNOWLEDGE GRAPH · WORKSPACES
              </m.span>
            </div>
          </div>

          {/* Stage 5: Truthful Footer Brand Line & Decorative Timing Hairline (no fake percentages) */}
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.35, delay: 1.38, ease: [...CAMBIUM_EASING.livingEaseOut] }}
            className="relative z-10 w-full max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-[#3E6248]/35 pt-4 sm:pt-5"
          >
            <div className="flex items-center gap-2 text-[10.5px] sm:text-[11px] font-mono text-[#A3B899] tracking-wider uppercase">
              <span className="w-1.5 h-1.5 rounded-full bg-[#4ADE80] inline-block shrink-0" />
              <span>DISCOVER · CONNECT · PUBLISH</span>
            </div>

            {/* Explicit decorative choreography completion line (GPU scaleX transform) */}
            <div
              aria-hidden="true"
              className="w-full sm:w-52 h-[2px] bg-[#233327] overflow-hidden rounded-full"
            >
              <m.div
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{
                  duration: INTRO_SEQUENCE_DURATION_MS / 1000 - 0.15,
                  ease: [...CAMBIUM_EASING.livingEaseOut],
                }}
                style={{ transformOrigin: "left" }}
                className="w-full h-full bg-[#66866A]"
              />
            </div>
          </m.div>
        </m.div>
      )}
    </AnimatePresence>
  );
}
