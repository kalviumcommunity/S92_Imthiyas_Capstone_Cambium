"use client";

import React from "react";
import { Plus, ArrowRight, Layers } from "lucide-react";

export interface ReactiveNullStateProps {
  title?: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

export function ReactiveNullState({
  title = "No research materials found",
  description = "This collection is empty. Add a paper, dataset, or research note to get started.",
  actionLabel = "Add to Workspace",
  onAction,
  className = "",
}: ReactiveNullStateProps) {
  return (
    <div
      className={`w-full py-10 px-4 flex flex-col items-center justify-center font-sans ${className}`}
    >
      <div className="max-w-lg w-full p-8 sm:p-10 rounded-3xl bg-[#FAF7F0] dark:bg-[#131C15] border border-[#E4DCCB] dark:border-[#233327] shadow-sm flex flex-col items-center text-center relative overflow-hidden">
        {/* Subtle grid accent */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none opacity-15 dark:opacity-10 z-0"
          style={{
            backgroundImage:
              "linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)",
            backgroundSize: "24px 24px",
          }}
        />

        {/* Icon mark */}
        <div className="relative w-20 h-20 mb-6 flex items-center justify-center z-10">
          <div className="relative w-18 h-18 w-[72px] h-[72px] rounded-2xl bg-white dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#28382C] shadow-sm flex items-center justify-center">
            <Layers className="w-7 h-7 text-[#3E6248] dark:text-[#4ADE80]" aria-hidden="true" />
          </div>
        </div>

        {/* Copy */}
        <div className="space-y-2 z-10">
          <h3 className="font-serif text-[22px] font-medium text-[#202920] dark:text-[#EDEAE2] tracking-tight m-0">
            {title}
          </h3>
          <p className="text-[13.5px] text-[#62685E] dark:text-[#A3B899] leading-relaxed max-w-sm m-0">
            {description}
          </p>
        </div>

        {/* Action Button */}
        {actionLabel && onAction && (
          <div className="mt-6 z-10">
            <button
              type="button"
              onClick={onAction}
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 min-h-[44px] rounded-full bg-[#3E6248] hover:bg-[#293E30] dark:bg-[#4ADE80] dark:hover:bg-[#38C86E] text-[#FAF7F0] dark:text-[#0E140F] text-[13px] font-semibold tracking-wide font-sans shadow-sm transition-colors cursor-pointer border-0"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>{actionLabel}</span>
              <ArrowRight className="w-3.5 h-3.5 opacity-80" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
