"use client";

import React, { useRef } from "react";
import Link from "next/link";
import { m, useScroll, useTransform } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import { ScrollUnfurlingFern } from "@/components/landing/LivingOrganisms";

/**
 * ResearchPrincipleSection
 * Scroll-illuminated narrative ("THE CAMBIUM PRINCIPLE") paired with the scroll-unfurling fern
 * and a restrained, first-person builder's note explaining why Cambium exists.
 */
export function ResearchPrincipleSection() {
  const containerRef = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start 80%", "end 45%"],
  });

  const line1Opacity = useTransform(scrollYProgress, [0.05, 0.28], [0.28, 1]);
  const line2Opacity = useTransform(scrollYProgress, [0.25, 0.52], [0.28, 1]);
  const line3Opacity = useTransform(scrollYProgress, [0.48, 0.78], [0.28, 1]);

  return (
    <section
      ref={containerRef}
      aria-labelledby="cambium-principle-heading"
      className="w-full bg-[#FAF7F0] dark:bg-[#0E140F] py-16 md:py-24 px-6 border-b border-[#E4DCCB] dark:border-[#233327] transition-colors duration-200"
    >
      <div className="max-w-6xl mx-auto space-y-12">
        {/* Scroll-Revealing Botanical Canvas */}
        <div className="relative rounded-3xl overflow-hidden bg-[#131C15] border border-[#233327] px-7 sm:px-12 md:px-16 py-12 md:py-16 shadow-[0_24px_60px_rgba(14,20,15,0.20)]">
          {/* Subtle River-Delta / Cambium Vascular Contour SVG Backdrop */}
          <svg
            aria-hidden="true"
            viewBox="0 0 1200 500"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full opacity-25 pointer-events-none"
          >
            <path
              d="M0 380 C240 310, 420 430, 680 340 C920 260, 1080 320, 1200 240"
              stroke="#4ADE80"
              strokeWidth="1.5"
              fill="none"
            />
            <path
              d="M0 430 C280 360, 480 460, 760 380 C960 320, 1100 370, 1200 310"
              stroke="#66866A"
              strokeWidth="1.2"
              fill="none"
            />
            <path
              d="M120 0 C220 140, 360 180, 520 280 C660 365, 840 390, 1200 440"
              stroke="#805B43"
              strokeWidth="1.4"
              fill="none"
              strokeOpacity="0.65"
            />
          </svg>

          <div className="relative z-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-10">
            <div className="max-w-3xl space-y-5">
              <p
                id="cambium-principle-heading"
                className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#4ADE80] m-0"
              >
                The Cambium Principle
              </p>

              <div className="font-serif text-[clamp(1.65rem,3.3vw,2.75rem)] leading-[1.22] tracking-[-0.015em] text-[#EDEAE2] space-y-1.5">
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
              <ScrollUnfurlingFern targetRef={containerRef} />
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#A3B899]">
                Living Knowledge Cycle
              </span>
            </div>
          </div>
        </div>

        {/* Restrained Human Builder's Note */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start pt-2">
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
