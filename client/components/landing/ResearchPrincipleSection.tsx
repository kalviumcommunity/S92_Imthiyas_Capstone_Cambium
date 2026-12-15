"use client";

import React, { useRef } from "react";
import Link from "next/link";
import { m, useScroll, useTransform } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import { FloatingCottonSeed } from "@/components/landing/LivingOrganisms";

/**
 * ResearchPrincipleSection
 * Scroll-popping botanical backdrop canvas ("THE CAMBIUM PRINCIPLE") with progressive
 * line-by-line illumination, floating cotton/milkweed seed, and the Builder's Note.
 */
export function ResearchPrincipleSection() {
  const containerRef = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start 88%", "end 38%"],
  });

  // Scroll-triggered pop-up elevation for the entire principle canvas
  const cardScale = useTransform(scrollYProgress, [0, 0.25], [0.94, 1]);
  const cardY = useTransform(scrollYProgress, [0, 0.25], [32, 0]);
  const cardOpacity = useTransform(scrollYProgress, [0, 0.18], [0.5, 1]);

  // Progressive line-by-line scroll illumination
  const line1Opacity = useTransform(scrollYProgress, [0.08, 0.28], [0.3, 1]);
  const line2Opacity = useTransform(scrollYProgress, [0.26, 0.50], [0.3, 1]);
  const line3Opacity = useTransform(scrollYProgress, [0.46, 0.72], [0.3, 1]);

  return (
    <section
      id="cambium-principle"
      ref={containerRef}
      aria-labelledby="cambium-principle-heading"
      className="w-full bg-[#FAF7F0] dark:bg-[#0E140F] py-16 md:py-24 px-6 sm:px-10 lg:px-12 border-b border-[#E4DCCB] dark:border-[#233327] transition-colors duration-200"
    >
      <div className="max-w-[1360px] mx-auto space-y-12">
        {/* Scroll-Popping Botanical Backdrop Canvas */}
        <m.div
          style={{ scale: cardScale, y: cardY, opacity: cardOpacity }}
          className="relative rounded-3xl overflow-hidden bg-[#0E140F] border border-[#233327] px-7 sm:px-12 md:px-16 py-14 md:py-20 shadow-[0_28px_70px_rgba(14,20,15,0.28)]"
        >
          {/* Calm Aerial Braided River Delta Backdrop + Dark Contrast Scrim */}
          <img
            src="/backgrounds/cambium-river-delta.webp"
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover object-center opacity-65"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#0E140F]/84 via-[#0E140F]/68 to-[#0E140F]/48"
          />

          <div className="relative z-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-10">
            <div className="max-w-3xl space-y-5">
              <p
                id="cambium-principle-heading"
                className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#4ADE80] m-0"
              >
                The Cambium Principle
              </p>

              <div className="font-serif text-[clamp(1.7rem,3.4vw,2.85rem)] leading-[1.22] tracking-[-0.015em] text-[#FAF7F0] space-y-1.5">
                <m.p style={{ opacity: line1Opacity }} className="m-0">
                  Every discovery begins with a question.
                </m.p>
                <m.p style={{ opacity: line2Opacity }} className="m-0">
                  Every connection adds perspective.
                </m.p>
                <m.p style={{ opacity: line3Opacity }} className="m-0 text-[#A3E6B9]">
                  Every insight opens another possibility.
                </m.p>
              </div>
            </div>

            <div className="flex flex-col items-center gap-2 self-end lg:self-center">
              <FloatingCottonSeed targetRef={containerRef} />
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#C2D6BB]">
                Ideas in Motion
              </span>
            </div>
          </div>
        </m.div>

        {/* Restrained Human Builder's Note */}
        <div id="builders-note" className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start pt-2">
          <div className="lg:col-span-4">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#3E6248] dark:text-[#4ADE80] mb-2">
              A Note on Why Cambium Exists
            </p>
            <h2 className="font-serif text-2xl sm:text-3xl font-normal text-[#202920] dark:text-[#EDEAE2] leading-tight m-0">
              Built around the people behind research.
            </h2>
          </div>
          <div className="lg:col-span-8 space-y-4">
            <p className="font-sans text-[15.5px] leading-relaxed text-[#62685E] dark:text-[#A3B899] m-0">
              Modern scholarship is scattered across grant portals, disconnected PDFs, reference managers, and isolated lab drives. Cambium brings opportunity discovery, verified scholarly identity, citation mapping, and collaborative workspaces into one calm environment—so researchers spend less time stitching tools together and more time advancing original work.
            </p>
            <Link
              href="/about"
              className="inline-flex items-center gap-1.5 font-sans text-sm font-medium text-[#3E6248] dark:text-[#4ADE80] hover:underline no-underline"
            >
              <span>Read our engineering principles</span>
              <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
