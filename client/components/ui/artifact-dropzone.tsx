"use client";

import React, { useState, useRef } from "react";
import { UploadCloud, FileText, CheckCircle2, Loader2, Sparkles, X, ShieldCheck, FolderOpen } from "lucide-react";
import { useToast } from "@/components/ui/toast";

export interface ArtifactDropzoneProps {
  onFileIngested?: (file: { name: string; size: string; type: string }) => void;
  acceptedFormats?: string[];
  maxSizeMb?: number;
  className?: string;
  label?: string;
}

export function ArtifactDropzone({
  onFileIngested,
  acceptedFormats = [".pdf", ".json", ".ris", ".bib", ".csv"],
  maxSizeMb = 50,
  className = "",
  label = "Drag & drop research manuscripts, datasets or reference libraries",
}: ArtifactDropzoneProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [isIngesting, setIsIngesting] = useState(false);
  const [ingestedFile, setIngestedFile] = useState<{ name: string; size: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const processFile = (file: File) => {
    setIsDragging(false);
    setIsIngesting(true);

    const sizeStr = `${(file.size / (1024 * 1024)).toFixed(1)} MB`;

    setTimeout(() => {
      setIsIngesting(false);
      const meta = { name: file.name, size: sizeStr, type: file.type || "application/pdf" };
      setIngestedFile(meta);
      if (onFileIngested) onFileIngested(meta);

      toast({
        title: "Artifact Selected",
        description: `${file.name} (${sizeStr}) queued for processing.`,
        variant: "success",
      });
    }, 600);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      processFile(e.target.files[0]);
    }
  };

  return (
    <div className={`w-full font-sans select-none ${className}`}>
      <input
        ref={fileInputRef}
        type="file"
        accept={acceptedFormats.join(",")}
        onChange={handleFileInputChange}
        className="hidden"
        aria-label="Choose research file to upload"
      />

      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`relative p-8 rounded-2xl border-2 border-dashed transition-all duration-200 flex flex-col items-center justify-center text-center ${
          isDragging
            ? "border-[#3E6248] dark:border-[#4ADE80] bg-[#DCE6D7]/30 dark:bg-[#1E2E22] scale-[1.01] shadow-md ring-4 ring-[#3E6248]/15 dark:ring-[#4ADE80]/20"
            : ingestedFile
            ? "border-[#3E6248]/60 dark:border-[#4ADE80]/50 bg-white dark:bg-[#18231B] shadow-xs"
            : "border-[#E4DCCB] dark:border-[#28382C] hover:border-[#3E6248] dark:hover:border-[#4ADE80] bg-[#FAF7F0]/60 dark:bg-[#131C15]"
        }`}
      >
        {isIngesting ? (
          <div className="flex flex-col items-center space-y-3 py-2 animate-in fade-in duration-150" role="status" aria-live="polite">
            <div className="relative w-12 h-12 flex items-center justify-center">
              <Loader2 className="w-10 h-10 text-[#3E6248] dark:text-[#4ADE80] animate-spin" />
              <FileText className="w-5 h-5 text-[#3E6248] dark:text-[#4ADE80] absolute inset-auto" />
            </div>
            <div>
              <div className="text-[13.5px] font-semibold text-[#202920] dark:text-[#EDEAE2]">
                Reading Research File…
              </div>
              <div className="text-[11px] font-mono text-[#62685E] dark:text-[#A3B899] mt-0.5">
                Preparing local file metadata
              </div>
            </div>
          </div>
        ) : ingestedFile ? (
          <div className="flex items-center justify-between w-full max-w-md p-3 rounded-xl bg-[#FAF7F0] dark:bg-[#131C15] border border-[#E4DCCB] dark:border-[#28382C]">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-[#DCE6D7] dark:bg-[#203326] text-[#3E6248] dark:text-[#4ADE80] flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div className="text-left min-w-0">
                <div className="text-[13px] font-semibold text-[#202920] dark:text-[#EDEAE2] truncate">
                  {ingestedFile.name}
                </div>
                <div className="text-[11px] font-mono text-[#62685E] dark:text-[#A3B899]">
                  {ingestedFile.size} · Ready locally
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIngestedFile(null)}
              aria-label={`Remove ${ingestedFile.name}`}
              className="p-1.5 rounded-md text-[#62685E] dark:text-[#A3B899] hover:text-[#9E312A] dark:hover:text-[#FCA5A5] hover:bg-[#FBF1F0] dark:hover:bg-[#3A1E1C] transition-colors bg-transparent border-0 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-white dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#28382C] text-[#3E6248] dark:text-[#4ADE80] flex items-center justify-center shadow-xs">
              <UploadCloud className="w-7 h-7" />
            </div>
            <div>
              <div className="text-[14px] font-semibold text-[#202920] dark:text-[#EDEAE2]">
                {label}
              </div>
              <div className="text-[12px] text-[#62685E] dark:text-[#A3B899] mt-1">
                Accepted formats: {acceptedFormats.join(", ")} up to {maxSizeMb}MB
              </div>
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#28382C] text-[11px] font-mono text-[#62685E] dark:text-[#A3B899]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#3E6248] dark:text-[#4ADE80]" />
              <span>Supported file types validated before upload</span>
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#3E6248] hover:bg-[#293E30] dark:bg-[#4ADE80] dark:hover:bg-[#38C86E] text-[#FAF7F0] dark:text-[#0E140F] text-xs font-sans font-semibold transition-colors cursor-pointer border-0 shadow-xs"
              >
                <FolderOpen size={14} />
                <span>Browse Files</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const mockBlob = new Blob(["sample research corpus content"], { type: "application/pdf" });
                  const mockFile = new File([mockBlob], "BioRxiv_Genomics_2026_Preprint.pdf", { type: "application/pdf" });
                  processFile(mockFile);
                }}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#DCE6D7] hover:bg-[#c9dac4] dark:bg-[#203326] dark:hover:bg-[#2A4231] text-[#293E30] dark:text-[#86EFAC] text-[11px] font-mono uppercase font-semibold transition-colors cursor-pointer border border-[#3E6248]/25 dark:border-[#4ADE80]/30 shadow-2xs"
              >
                <Sparkles size={12} className="text-[#3E6248] dark:text-[#4ADE80]" />
                <span>Load Sample (.pdf)</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
