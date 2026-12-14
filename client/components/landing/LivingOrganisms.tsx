"use client";

import React, { useEffect, useRef, useState } from "react";
import { m, useScroll, useTransform } from "framer-motion";

/**
 * HeroMonarchButterfly
 * Restrained biological emblem representing transformation and discovery.
 * Pauses off-screen via IntersectionObserver and snaps to static pose under prefers-reduced-motion.
 */
export function HeroMonarchButterfly() {
  const ref = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const obs = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { threshold: 0.05 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const shouldAnimate = inView && !reducedMotion;

  return (
    <div
      ref={ref}
      aria-hidden="true"
      onMouseMove={(e) => {
        if (reducedMotion) return;
        const rect = e.currentTarget.getBoundingClientRect();
        const nx = (e.clientX - rect.left) / rect.width - 0.5;
        const ny = (e.clientY - rect.top) / rect.height - 0.5;
        setTilt({ x: nx * 8, y: ny * 8 });
      }}
      onMouseLeave={() => setTilt({ x: 0, y: 0 })}
      className="inline-flex items-center justify-center relative select-none ml-3 -mt-2 align-middle"
    >
      <m.div
        animate={
          shouldAnimate
            ? {
                y: [0, -5, 0],
                x: tilt.x,
                rotate: [-4 + tilt.x * 0.4, -1 + tilt.x * 0.4, -4 + tilt.x * 0.4],
              }
            : { x: 0, y: 0, rotate: -3 }
        }
        transition={{
          y: { duration: 4.8, repeat: Infinity, ease: "easeInOut" },
          rotate: { duration: 4.8, repeat: Infinity, ease: "easeInOut" },
          x: { type: "spring", stiffness: 120, damping: 18 },
        }}
        className="w-12 h-10 sm:w-14 sm:h-12 md:w-16 md:h-14"
      >
        <svg
          viewBox="0 0 120 96"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-full drop-shadow-[0_6px_14px_rgba(32,41,32,0.14)]"
        >
          {/* Left Wing Pair */}
          <m.g
            style={{ transformOrigin: "60px 48px" }}
            animate={shouldAnimate ? { scaleX: [1, 0.72, 1] } : { scaleX: 1 }}
            transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }}
          >
            <path
              d="M57 44 C44 18, 12 10, 10 28 C8 42, 30 50, 56 50 Z"
              fill="#D97706"
              stroke="#202920"
              strokeWidth="2.5"
            />
            <path
              d="M56 51 C38 52, 18 62, 24 76 C30 88, 48 76, 57 56 Z"
              fill="#B45309"
              stroke="#202920"
              strokeWidth="2.5"
            />
            {/* Wing Venation & Marginal Spots */}
            <path d="M55 46 L20 26 M54 48 L16 36 M54 53 L30 70" stroke="#202920" strokeWidth="1.4" strokeLinecap="round" />
            <circle cx="16" cy="24" r="1.8" fill="#FAF7F0" />
            <circle cx="14" cy="31" r="1.5" fill="#FAF7F0" />
            <circle cx="28" cy="76" r="1.5" fill="#FAF7F0" />
          </m.g>

          {/* Right Wing Pair */}
          <m.g
            style={{ transformOrigin: "60px 48px" }}
            animate={shouldAnimate ? { scaleX: [1, 0.72, 1] } : { scaleX: 1 }}
            transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }}
          >
            <path
              d="M63 44 C76 18, 108 10, 110 28 C112 42, 90 50, 64 50 Z"
              fill="#D97706"
              stroke="#202920"
              strokeWidth="2.5"
            />
            <path
              d="M64 51 C82 52, 102 62, 96 76 C90 88, 72 76, 63 56 Z"
              fill="#B45309"
              stroke="#202920"
              strokeWidth="2.5"
            />
            <path d="M65 46 L100 26 M66 48 L104 36 M66 53 L90 70" stroke="#202920" strokeWidth="1.4" strokeLinecap="round" />
            <circle cx="104" cy="24" r="1.8" fill="#FAF7F0" />
            <circle cx="106" cy="31" r="1.5" fill="#FAF7F0" />
            <circle cx="92" cy="76" r="1.5" fill="#FAF7F0" />
          </m.g>

          {/* Thorax & Antennae */}
          <ellipse cx="60" cy="49" rx="3.2" ry="13" fill="#202920" />
          <path d="M58 37 Q52 26 47 24 M62 37 Q68 26 73 24" stroke="#202920" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </m.div>
    </div>
  );
}

/**
 * ScrollUnfurlingFern
 * Botanical fiddlehead sprout whose growth and frond reveal respond directly to scroll progress.
 */
export function ScrollUnfurlingFern({ targetRef }: { targetRef: React.RefObject<HTMLElement | null> }) {
  const { scrollYProgress } = useScroll({
    target: targetRef,
    offset: ["start end", "end start"],
  });

  const stemScale = useTransform(scrollYProgress, [0.1, 0.55], [0.45, 1]);
  const frondRotate = useTransform(scrollYProgress, [0.1, 0.6], [-28, 0]);
  const leafOpacity = useTransform(scrollYProgress, [0.22, 0.55], [0.25, 1]);

  return (
    <div className="relative w-24 h-28 sm:w-28 sm:h-32 shrink-0 select-none" aria-hidden="true">
      <m.div
        style={{ scaleY: stemScale, rotate: frondRotate, transformOrigin: "bottom center" }}
        className="w-full h-full"
      >
        <svg viewBox="0 0 110 130" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
          {/* Main Stem */}
          <path
            d="M55 124 C55 96, 52 70, 56 44 C59 24, 72 18, 76 26 C80 34, 70 42, 62 38"
            stroke="#4ADE80"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          {/* Unfurling Pinnae (Leaves) */}
          <m.g style={{ opacity: leafOpacity }}>
            <path d="M55 102 C42 96, 32 98, 28 104 C36 106, 46 106, 55 102 Z" fill="#4ADE80" fillOpacity="0.65" />
            <path d="M55 98 C68 92, 78 94, 82 100 C74 102, 64 102, 55 98 Z" fill="#4ADE80" fillOpacity="0.65" />
            <path d="M54 82 C40 76, 30 78, 25 84 C34 86, 45 86, 54 82 Z" fill="#4ADE80" fillOpacity="0.78" />
            <path d="M55 78 C69 72, 80 74, 85 80 C76 82, 65 82, 55 78 Z" fill="#4ADE80" fillOpacity="0.78" />
            <path d="M54 62 C42 56, 34 58, 30 63 C38 65, 46 65, 54 62 Z" fill="#4ADE80" fillOpacity="0.9" />
            <path d="M56 58 C68 52, 76 54, 80 59 C72 61, 64 61, 56 58 Z" fill="#4ADE80" fillOpacity="0.9" />
          </m.g>
        </svg>
      </m.div>
    </div>
  );
}
