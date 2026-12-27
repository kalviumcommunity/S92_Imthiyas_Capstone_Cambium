import React from "react";
import { GraphConstellationSkeleton } from "@/components/ui/skeleton";

export default function GraphLoading() {
  return (
    <div role="status" aria-label="Loading citation graph" className="flex-1 min-w-0 h-dvh overflow-hidden flex flex-col bg-[#FAF7F0] dark:bg-[#0E140F] font-sans">
      <GraphConstellationSkeleton />
    </div>
  );
}
