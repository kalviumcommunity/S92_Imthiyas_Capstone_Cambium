"use client";

import React, { useEffect, useRef, useState } from "react";
import { m, useScroll, useTransform } from "framer-motion";

/**
 * HeroMonarchButterfly
 * Photorealistic scientific-specimen Monarch butterfly (/landing/monarch-butterfly.png)
 * with subtle wing-flutter, floating motion, pointer proximity tilt, off-screen pause,
 * and reduced-motion static fallback.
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
        setTilt({ x: nx * 10, y: ny * 10 });
      }}
      onMouseLeave={() => setTilt({ x: 0, y: 0 })}
      className="inline-flex items-center justify-center relative select-none ml-3 -mt-3 align-middle"
    >
      <m.div
        animate={
          shouldAnimate
            ? {
                y: [0, -6, 0],
                x: tilt.x,
                rotate: [-5 + tilt.x * 0.4, -1 + tilt.x * 0.4, -5 + tilt.x * 0.4],
                scaleX: [1, 0.88, 1],
              }
            : { x: 0, y: 0, rotate: -4, scaleX: 1 }
        }
        transition={{
          y: { duration: 4.6, repeat: Infinity, ease: "easeInOut" },
          rotate: { duration: 4.6, repeat: Infinity, ease: "easeInOut" },
          scaleX: { duration: 2.8, repeat: Infinity, ease: "easeInOut" },
          x: { type: "spring", stiffness: 120, damping: 18 },
        }}
        className="w-16 h-14 sm:w-20 sm:h-16 md:w-24 md:h-20"
      >
        <img
          src="/landing/monarch-butterfly.png"
          alt=""
          className="w-full h-full object-contain drop-shadow-[0_10px_18px_rgba(32,41,32,0.22)] dark:drop-shadow-[0_10px_22px_rgba(0,0,0,0.55)]"
        />
      </m.div>
    </div>
  );
}

/**
 * FloatingCottonSeed
 * Photorealistic complete dandelion puffball (/landing/dandelion-puffball.png)
 * swaying and drifting gracefully across the Research Principle canvas as the user scrolls.
 */
export function FloatingCottonSeed({
  targetRef,
}: {
  targetRef: React.RefObject<HTMLElement | null>;
}) {
  const { scrollYProgress } = useScroll({
    target: targetRef,
    offset: ["start end", "end start"],
  });

  const driftY = useTransform(scrollYProgress, [0, 1], [24, -28]);
  const driftX = useTransform(scrollYProgress, [0, 1], [-8, 12]);
  const driftRotate = useTransform(scrollYProgress, [0, 1], [-6, 6]);
  const seedOpacity = useTransform(scrollYProgress, [0.08, 0.3, 0.85, 1], [0.55, 1, 1, 0.78]);

  return (
    <div className="relative w-36 h-36 sm:w-44 sm:h-44 shrink-0 select-none" aria-hidden="true">
      <m.div
        style={{ y: driftY, x: driftX, rotate: driftRotate, opacity: seedOpacity }}
        className="w-full h-full"
      >
        <img
          src="/landing/dandelion-puffball.png"
          alt=""
          className="w-full h-full object-contain drop-shadow-[0_14px_26px_rgba(0,0,0,0.45)]"
        />
      </m.div>
    </div>
  );
}
