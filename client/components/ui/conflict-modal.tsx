"use client";

import React, { useState, useRef } from "react";
import { AlertTriangle, GitMerge, Laptop, Cloud, ArrowRight, X, ShieldAlert } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { useAccessibleModal } from "@/components/ui/useAccessibleModal";

export interface ConflictModalProps {
  isOpen: boolean;
  onClose: () => void;
  onResolve: (strategy: "local" | "remote" | "merge") => void;
  artifactTitle?: string;
}

const STRATEGIES: Array<"local" | "remote" | "merge"> = ["local", "remote", "merge"];

export function ConflictModal({
  isOpen,
  onClose,
  onResolve,
  artifactTitle = "Literature Review: Transformer Architectures in Clinical AI",
}: ConflictModalProps) {
  const [selectedStrategy, setSelectedStrategy] = useState<"merge" | "local" | "remote">("merge");
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const { toast } = useToast();
  const dialogRef = useAccessibleModal(isOpen, onClose);

  if (!isOpen) return null;

  const handleApply = () => {
    onResolve(selectedStrategy);
    onClose();
    toast({
      title: "Conflict Resolved",
      description:
        selectedStrategy === "merge"
          ? "Successfully merged local edits with cloud branch."
          : selectedStrategy === "local"
          ? "Local draft promoted to authoritative cloud snapshot."
          : "Remote cloud changes pulled and synced locally.",
      variant: "success",
    });
  };

  const handleRadioKeyDown = (e: React.KeyboardEvent, idx: number) => {
    let nextIdx = -1;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      nextIdx = (idx + 1) % STRATEGIES.length;
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      nextIdx = (idx - 1 + STRATEGIES.length) % STRATEGIES.length;
    }
    if (nextIdx !== -1) {
      e.preventDefault();
      setSelectedStrategy(STRATEGIES[nextIdx]);
      requestAnimationFrame(() => optionRefs.current[nextIdx]?.focus());
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#141A14]/75 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="conflict-modal-title"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="w-[calc(100%-2rem)] sm:w-full max-w-3xl max-h-[90dvh] overflow-y-auto bg-[#FAF7F0] dark:bg-[#131C15] border border-[#E4DCCB] dark:border-[#233327] rounded-2xl shadow-2xl font-sans"
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-[#E4DCCB] dark:border-[#233327] bg-[#F2EBDD]/40 dark:bg-[#18231B] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#FBF5E8] dark:bg-[#342812] border border-[#E2C898] dark:border-[#5D481E] text-[#7E5812] dark:text-[#FCD34D] flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-mono uppercase tracking-wider text-[#7E5812] dark:text-[#FCD34D] font-semibold bg-[#FBF5E8] dark:bg-[#342812] px-2 py-0.5 rounded border border-[#E2C898] dark:border-[#5D481E]">
                  State Divergence
                </span>
                <span className="text-[12px] text-[#62685E] dark:text-[#A3B899] font-mono">Snapshot #8492</span>
              </div>
              <h2 id="conflict-modal-title" className="font-serif text-[19px] font-semibold text-[#202920] dark:text-[#EDEAE2] m-0 mt-0.5">
                Version Synchronization Conflict
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close conflict resolution dialog"
            className="w-8 h-8 rounded-lg border border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#18231B] text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6">
          <p className="text-[13px] text-[#62685E] dark:text-[#A3B899] mb-5 m-0 leading-relaxed">
            A newer version of <strong className="text-[#202920] dark:text-[#EDEAE2]">&ldquo;{artifactTitle}&rdquo;</strong> exists on the server. Choose how to reconcile your local edits with the remote version.
          </p>

          <div role="radiogroup" aria-label="Conflict resolution strategy">
            {/* Diff Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
              {/* Local Copy */}
              <button
                ref={(el) => {
                  optionRefs.current[0] = el;
                }}
                type="button"
                role="radio"
                aria-checked={selectedStrategy === "local"}
                tabIndex={selectedStrategy === "local" ? 0 : -1}
                onClick={() => setSelectedStrategy("local")}
                onKeyDown={(e) => handleRadioKeyDown(e, 0)}
                className={`p-4 rounded-xl border transition-all cursor-pointer text-left w-full ${
                  selectedStrategy === "local"
                    ? "bg-white dark:bg-[#18231B] border-[#3E6248] dark:border-[#4ADE80] ring-2 ring-[#3E6248]/25 dark:ring-[#4ADE80]/30 shadow-sm"
                    : "bg-white/60 dark:bg-[#131C15] border-[#E4DCCB] dark:border-[#233327] hover:border-[#62685E]"
                }`}
              >
                <div className="flex items-center justify-between mb-2.5">
                  <div className="flex items-center gap-2">
                    <Laptop className="w-4 h-4 text-[#3E6248] dark:text-[#4ADE80]" />
                    <span className="text-[12.5px] font-semibold text-[#202920] dark:text-[#EDEAE2]">Keep Local Draft</span>
                  </div>
                  <span className="text-[11px] font-mono text-[#62685E] dark:text-[#A3B899]">Offline edit</span>
                </div>
                <div className="p-3 bg-[#FAF7F0] dark:bg-[#0E140F] rounded-lg border border-[#E4DCCB] dark:border-[#233327] font-mono text-[11.5px] text-[#202920] dark:text-[#EDEAE2] space-y-1">
                  <div className="text-[#62685E] dark:text-[#A3B899]">Use the draft saved on this device.</div>
                </div>
              </button>

              {/* Remote Cloud Copy */}
              <button
                ref={(el) => {
                  optionRefs.current[1] = el;
                }}
                type="button"
                role="radio"
                aria-checked={selectedStrategy === "remote"}
                tabIndex={selectedStrategy === "remote" ? 0 : -1}
                onClick={() => setSelectedStrategy("remote")}
                onKeyDown={(e) => handleRadioKeyDown(e, 1)}
                className={`p-4 rounded-xl border transition-all cursor-pointer text-left w-full ${
                  selectedStrategy === "remote"
                    ? "bg-white dark:bg-[#18231B] border-[#3E6248] dark:border-[#4ADE80] ring-2 ring-[#3E6248]/25 dark:ring-[#4ADE80]/30 shadow-sm"
                    : "bg-white/60 dark:bg-[#131C15] border-[#E4DCCB] dark:border-[#233327] hover:border-[#62685E]"
                }`}
              >
                <div className="flex items-center justify-between mb-2.5">
                  <div className="flex items-center gap-2">
                    <Cloud className="w-4 h-4 text-[#2C5278] dark:text-[#93C5FD]" />
                    <span className="text-[12.5px] font-semibold text-[#202920] dark:text-[#EDEAE2]">Keep Remote Version</span>
                  </div>
                  <span className="text-[11px] font-mono text-[#62685E] dark:text-[#A3B899]">Server copy</span>
                </div>
                <div className="p-3 bg-[#FAF7F0] dark:bg-[#0E140F] rounded-lg border border-[#E4DCCB] dark:border-[#233327] font-mono text-[11.5px] text-[#202920] dark:text-[#EDEAE2] space-y-1">
                  <div className="text-[#62685E] dark:text-[#A3B899]">Discard local changes and pull the latest server copy.</div>
                </div>
              </button>
            </div>

            {/* Merge Option (Recommended) */}
            <button
              ref={(el) => {
                optionRefs.current[2] = el;
              }}
              type="button"
              role="radio"
              aria-checked={selectedStrategy === "merge"}
              tabIndex={selectedStrategy === "merge" ? 0 : -1}
              onClick={() => setSelectedStrategy("merge")}
              onKeyDown={(e) => handleRadioKeyDown(e, 2)}
              className={`p-4 rounded-xl border transition-all cursor-pointer mb-6 text-left w-full ${
                selectedStrategy === "merge"
                  ? "bg-white dark:bg-[#18231B] border-[#3E6248] dark:border-[#4ADE80] ring-2 ring-[#3E6248]/25 dark:ring-[#4ADE80]/30 shadow-sm"
                  : "bg-white/60 dark:bg-[#131C15] border-[#E4DCCB] dark:border-[#233327] hover:border-[#62685E]"
              }`}
            >
              <div className="flex items-center justify-between mb-1.5 gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <GitMerge className="w-4 h-4 text-[#3E6248] dark:text-[#4ADE80]" />
                  <span className="text-[13px] font-semibold text-[#202920] dark:text-[#EDEAE2]">
                    Merge Both Versions (Recommended)
                  </span>
                  <span className="px-2 py-0.5 bg-[#DCE6D7] dark:bg-[#203326] text-[#3E6248] dark:text-[#4ADE80] font-mono text-[10.5px] rounded-full font-medium">
                    Preserves Both
                  </span>
                </div>
                <div className="w-4 h-4 rounded-full border border-[#3E6248] dark:border-[#4ADE80] flex items-center justify-center shrink-0">
                  {selectedStrategy === "merge" && <div className="w-2.5 h-2.5 rounded-full bg-[#3E6248] dark:bg-[#4ADE80]" />}
                </div>
              </div>
              <p className="text-[12px] text-[#62685E] dark:text-[#A3B899] m-0 pl-6">
                Keeps both local and remote sections so you can review and combine them safely.
              </p>
            </button>
          </div>

          {/* Actions */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-4 border-t border-[#E4DCCB] dark:border-[#233327]">
            <div className="flex items-center gap-2 text-[12px] text-[#62685E] dark:text-[#A3B899]">
              <ShieldAlert className="w-4 h-4 text-[#7E5812] dark:text-[#FCD34D] shrink-0" />
              <span>Previous revisions remain available in Audit Logs.</span>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#18231B] text-[13px] text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] font-medium transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleApply}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#3E6248] hover:bg-[#293E30] dark:bg-[#4ADE80] dark:hover:bg-[#38C86E] text-[#FAF7F0] dark:text-[#0E140F] text-[13px] font-semibold transition-colors shadow-sm cursor-pointer border-0"
              >
                <span>Apply Reconciled State</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
