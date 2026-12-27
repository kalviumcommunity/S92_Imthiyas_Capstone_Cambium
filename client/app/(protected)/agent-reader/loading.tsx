import React from "react";
import { ManuscriptReaderSkeleton } from "@/components/ui/skeleton";

export default function AgentReaderLoading() {
  return (
    <div role="status" aria-label="Loading document reader" className="flex-1 min-w-0 h-dvh overflow-hidden flex flex-col bg-[#FAF7F0] dark:bg-[#0E140F] font-sans">
      <ManuscriptReaderSkeleton />
    </div>
  );
}
