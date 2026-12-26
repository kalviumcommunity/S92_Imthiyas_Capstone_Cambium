"use client";

import React from "react";
import { X, Quote } from "lucide-react";
import CitationExportModal, {
  type CitationItem as ExportCitationItem,
} from "@/components/CitationExportModal";
import { useAccessibleModal } from "@/components/ui/useAccessibleModal";

export interface CitationItem {
  title: string;
  authors: string[];
  year: number | string;
  venue: string;
  doi?: string;
  volume?: string;
  issue?: string;
  pages?: string;
  publisher?: string;
}

export type CitationStyle = "apa" | "ieee" | "mla" | "chicago" | "harvard" | "bibtex";

export interface CitationModalProps {
  isOpen: boolean;
  onClose: () => void;
  item?: CitationItem;
}

/**
 * Backward-compatible wrapper around the shared CitationExportModal.
 * Displays an honest empty state when no citation item is provided (no hardcoded
 * fallback paper and no simulated CrossRef verification).
 */
export function CitationModal({
  isOpen,
  onClose,
  item,
}: CitationModalProps) {
  const hasItem = Boolean(item && item.title.trim());
  const emptyDialogRef = useAccessibleModal(isOpen && !hasItem, onClose);

  if (!isOpen) {
    return null;
  }

  if (!hasItem || !item) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="citation-empty-title"
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150"
        onClick={onClose}
      >
        <div
          ref={emptyDialogRef}
          tabIndex={-1}
          onClick={(e) => e.stopPropagation()}
          className="w-[calc(100%-2rem)] sm:w-full max-w-md bg-[#FAF7F0] dark:bg-[#131C15] border border-[#E4DCCB] dark:border-[#233327] rounded-2xl p-6 shadow-2xl text-[#202920] dark:text-[#EDEAE2]"
        >
          <div className="flex items-start justify-between gap-3 mb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#3E6248]/10 dark:bg-[#4ADE80]/15 text-[#3E6248] dark:text-[#4ADE80] flex items-center justify-center shrink-0">
                <Quote size={16} />
              </div>
              <h2 id="citation-empty-title" className="font-serif text-lg font-semibold m-0">
                No citation selected
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close citation modal"
              className="p-1.5 rounded-lg text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] bg-transparent border-0 cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
          <p className="text-sm text-[#62685E] dark:text-[#A3B899] leading-relaxed m-0">
            Select a publication or grant record with citation metadata before exporting.
          </p>
        </div>
      </div>
    );
  }

  const normalizedUrl = item.doi
    ? item.doi.startsWith("http")
      ? item.doi
      : `https://doi.org/${item.doi}`
    : undefined;

  const exportItem: ExportCitationItem = {
    id: item.doi || item.title.slice(0, 12).toLowerCase().replace(/[^a-z0-9]/g, "") || "item",
    title: item.title,
    author: item.authors.length > 0 ? item.authors.join(", ") : undefined,
    organization: item.venue || item.publisher || undefined,
    year: item.year,
    doi: item.doi,
    url: normalizedUrl,
    type: item.venue ? "Article" : undefined,
  };

  return (
    <CitationExportModal
      isOpen={isOpen}
      onClose={onClose}
      item={exportItem}
    />
  );
}
