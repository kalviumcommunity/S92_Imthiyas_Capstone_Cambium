"use client";

import React, { useState } from "react";
import { Copy, Check, Download, X, BookOpen, Quote } from "lucide-react";
import { useAccessibleModal } from "@/components/ui/useAccessibleModal";

export interface CitationItem {
  id: string;
  title: string;
  author?: string;
  organization?: string;
  year?: number | string;
  url?: string;
  doi?: string;
  type?: string;
}

interface CitationExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  item: CitationItem | null;
}

type CitationFormat = "bibtex" | "apa" | "ieee" | "ris";

export default function CitationExportModal({
  isOpen,
  onClose,
  item,
}: CitationExportModalProps) {
  const [activeFormat, setActiveFormat] = useState<CitationFormat>("bibtex");
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const dialogRef = useAccessibleModal(isOpen && Boolean(item), onClose);

  if (!isOpen || !item) return null;

  const currentYear = item.year || "n.d.";
  const authorOrOrg = item.author || item.organization || "Unknown Author";
  const keyPrefix = authorOrOrg.split(" ")[0].toLowerCase().replace(/[^a-z0-9]/g, "") || "ref";
  const yearSlug = String(currentYear).replace(/[^a-z0-9]/gi, "") || "nd";
  const citeKey = `${keyPrefix}${yearSlug}_${item.id.slice(0, 6).replace(/[^a-z0-9]/gi, "")}`;
  const resolvedUrl = item.url || (item.doi ? `https://doi.org/${item.doi}` : "");

  const generateCitationText = (format: CitationFormat): string => {
    switch (format) {
      case "bibtex": {
        const lines = [
          `@misc{${citeKey},`,
          `  title        = {${item.title}},`,
          `  author       = {${authorOrOrg}},`,
          `  year         = {${currentYear}},`,
        ];
        if (item.doi) lines.push(`  doi          = {${item.doi}},`);
        if (resolvedUrl) lines.push(`  url          = {${resolvedUrl}},`);
        lines.push(`  howpublished = {Cambium Research Platform}`);
        lines.push("}");
        return lines.join("\n");
      }

      case "apa":
        return `${authorOrOrg}. (${currentYear}). ${item.title}.${resolvedUrl ? ` ${resolvedUrl}` : ""}`;

      case "ieee":
        return `[1] ${authorOrOrg}, "${item.title}," ${currentYear}.${resolvedUrl ? ` [Online]. Available: ${resolvedUrl}` : ""}`;

      case "ris": {
        const lines = [
          "TY  - GEN",
          `TI  - ${item.title}`,
          `AU  - ${authorOrOrg}`,
          `PY  - ${currentYear}`,
        ];
        if (item.doi) lines.push(`DO  - ${item.doi}`);
        if (resolvedUrl) lines.push(`UR  - ${resolvedUrl}`);
        lines.push("ER  - ");
        return lines.join("\n");
      }
    }
  };

  const citationText = generateCitationText(activeFormat);

  const handleCopy = async () => {
    setCopyError(false);
    try {
      await navigator.clipboard.writeText(citationText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopyError(true);
    }
  };

  const handleDownload = () => {
    const ext = activeFormat === "bibtex" ? "bib" : activeFormat === "ris" ? "ris" : "txt";
    const blob = new Blob([citationText], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${citeKey}.${ext}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="w-[calc(100%-2rem)] sm:w-full max-w-2xl max-h-[90dvh] bg-[#FAF7F0] dark:bg-[#131C15] border border-[#E4DCCB] dark:border-[#233327] rounded-2xl shadow-2xl overflow-y-auto flex flex-col"
        role="dialog"
        aria-modal="true"
        aria-labelledby="citation-modal-title"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-[#F2EBDD] dark:bg-[#18231B] border-b border-[#E4DCCB] dark:border-[#233327]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#3E6248]/10 dark:bg-[#4ADE80]/15 text-[#3E6248] dark:text-[#4ADE80] flex items-center justify-center">
              <Quote size={16} />
            </div>
            <div>
              <h2 id="citation-modal-title" className="text-base font-serif font-bold text-[#202920] dark:text-[#EDEAE2] m-0">
                Export Academic Citation
              </h2>
              <p className="text-xs text-[#62685E] dark:text-[#A3B899] m-0">
                BibTeX, APA, IEEE, and RIS formats from available metadata
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] hover:bg-[#E4DCCB]/60 dark:hover:bg-[#233327] transition-colors cursor-pointer border-0 bg-transparent"
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        {/* Format Selector Tabs */}
        <div
          role="tablist"
          aria-label="Citation format"
          className="flex border-b border-[#E4DCCB] dark:border-[#233327] bg-[#FAF7F0] dark:bg-[#131C15] px-6 pt-3 gap-2 overflow-x-auto"
        >
          {(
            [
              { id: "bibtex", label: "BibTeX (.bib)" },
              { id: "apa", label: "APA 7th" },
              { id: "ieee", label: "IEEE" },
              { id: "ris", label: "RIS" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeFormat === tab.id}
              onClick={() => setActiveFormat(tab.id)}
              className={`px-4 py-2 text-xs font-medium rounded-t-lg transition-colors border-b-2 whitespace-nowrap cursor-pointer ${
                activeFormat === tab.id
                  ? "border-[#3E6248] dark:border-[#4ADE80] text-[#3E6248] dark:text-[#4ADE80] bg-white/70 dark:bg-[#18231B] font-semibold"
                  : "border-transparent text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Item Summary Card */}
        <div className="px-6 pt-4 pb-2">
          <div className="p-3 bg-white/80 dark:bg-[#18231B] rounded-xl border border-[#E4DCCB]/80 dark:border-[#233327] flex items-start gap-3">
            <BookOpen size={16} className="text-[#3E6248] dark:text-[#4ADE80] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#202920] dark:text-[#EDEAE2] line-clamp-2">
                {item.title}
              </div>
              <div className="text-[11px] text-[#62685E] dark:text-[#A3B899]">
                {authorOrOrg} · {currentYear} {item.type ? `· ${item.type}` : ""}
              </div>
              <div className="text-[11px] font-mono text-[#62685E] dark:text-[#A3B899] mt-0.5">
                {item.doi ? `DOI: ${item.doi} (unverified locally)` : "No DOI recorded in source metadata"}
              </div>
            </div>
          </div>
        </div>

        {/* Code Content */}
        <div className="p-6 pt-2 flex-1">
          <pre className="p-4 bg-[#18231B] text-[#DCE6D7] rounded-xl text-xs font-mono overflow-x-auto max-h-56 leading-relaxed border border-[#3E6248]/40 selection:bg-[#4ADE80] selection:text-[#0E140F]">
            <code>{citationText}</code>
          </pre>
          {copyError && (
            <p role="alert" className="text-xs text-[#9E312A] dark:text-[#FCA5A5] mt-2 mb-0">
              Clipboard access was blocked. Select the citation text above or download the file.
            </p>
          )}
        </div>

        {/* Actions Footer */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-6 py-4 bg-[#F2EBDD]/60 dark:bg-[#18231B] border-t border-[#E4DCCB] dark:border-[#233327]">
          <span className="text-xs text-[#62685E] dark:text-[#A3B899]">
            Review generated fields before final manuscript submission.
          </span>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleDownload}
              className="px-4 py-2 text-xs font-medium rounded-xl border border-[#E4DCCB] dark:border-[#28382C] text-[#202920] dark:text-[#EDEAE2] bg-white dark:bg-[#202D23] hover:bg-[#FAF7F0] dark:hover:bg-[#28382C] transition-colors flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Download size={14} />
              Download .{activeFormat === "bibtex" ? "bib" : activeFormat === "ris" ? "ris" : "txt"}
            </button>
            <button
              type="button"
              onClick={() => void handleCopy()}
              className={`px-4 py-2 text-xs font-semibold rounded-xl transition-colors flex items-center gap-1.5 shadow-sm cursor-pointer border-0 ${
                copied
                  ? "bg-[#293E30] dark:bg-[#38C86E] text-[#4ADE80] dark:text-[#0E140F]"
                  : "bg-[#3E6248] hover:bg-[#293E30] dark:bg-[#4ADE80] dark:hover:bg-[#38C86E] text-[#FAF7F0] dark:text-[#0E140F]"
              }`}
            >
              {copied ? (
                <>
                  <Check size={14} /> Copied
                </>
              ) : (
                <>
                  <Copy size={14} /> Copy Citation
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
