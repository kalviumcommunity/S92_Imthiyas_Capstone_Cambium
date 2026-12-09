"use client";

import { usePathname } from "next/navigation";
import { m } from "framer-motion";
import { CAMBIUM_DURATION, CAMBIUM_EASING } from "@/lib/motion/motion-tokens";

export function CambiumSpatialTransition() {
  const pathname = usePathname() ?? "";
  const targetLabel = pathname.includes("workspace")
    ? "Scholar Workspace"
    : pathname.includes("opportunities")
      ? "Opportunity Discovery"
      : pathname.includes("discover")
        ? "Literature Discovery"
        : pathname.includes("notifications")
          ? "Peer Network & Alerts"
          : pathname.includes("settings")
            ? "Identity & Privacy"
            : pathname.includes("billing")
              ? "Grants & Compute"
              : pathname.includes("portfolio")
                ? "Scholar Portfolio"
                : "Research Workspace";

  return (
    <div
      key={pathname}
      aria-hidden="true"
      className="cambium-spatial-transition fixed top-3 left-1/2 -translate-x-1/2 z-[9990] pointer-events-none flex items-center justify-center"
    >
      <m.div
        initial={{ opacity: 0.9, y: -6 }}
        animate={{ opacity: 0, y: -10 }}
        transition={{
          duration: CAMBIUM_DURATION.slow,
          delay: 0.35,
          ease: [...CAMBIUM_EASING.livingEaseOut],
        }}
        className="px-3.5 py-1.5 rounded-full bg-[#1B231D]/90 border border-[#3E6248]/60 text-[#FAF7F0] shadow-md flex items-center gap-2 backdrop-blur-sm"
      >
        <span className="w-1.5 h-1.5 rounded-full bg-[#4ADE80]" />
        <span className="font-sans text-[11px] font-medium tracking-wide text-[#FAF7F0]">
          {targetLabel}
        </span>
      </m.div>
    </div>
  );
}
