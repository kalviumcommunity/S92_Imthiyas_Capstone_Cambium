"use client";

import React from "react";
import { m } from "framer-motion";
import { CAMBIUM_STAGGER, CAMBIUM_VIEWPORT } from "@/lib/motion/motion-tokens";
import { staggerContainerVariants } from "@/lib/motion/variants";
import { usePrefersReducedMotion } from "@/lib/motion/reduced-motion";

interface StaggerContainerProps {
  children: React.ReactNode;
  className?: string;
  staggerSeconds?: number;
  immediate?: boolean;
}

export function StaggerContainer({
  children,
  className = "",
  staggerSeconds = CAMBIUM_STAGGER.standard,
  immediate = false,
}: StaggerContainerProps) {
  const prefersReduced = usePrefersReducedMotion();

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <m.div
      variants={staggerContainerVariants(staggerSeconds)}
      initial="hidden"
      animate={immediate ? "visible" : undefined}
      whileInView={immediate ? undefined : "visible"}
      viewport={immediate ? undefined : CAMBIUM_VIEWPORT}
      className={className}
    >
      {children}
    </m.div>
  );
}
