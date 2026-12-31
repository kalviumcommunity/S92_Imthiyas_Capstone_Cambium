"use client";

import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  UploadCloud,
  FileText,
  X,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  FileSpreadsheet,
  FileCode,
  Sparkles,
  Search,
  Clock,
  ShieldCheck,
  Database,
  ExternalLink,
  Trash2,
  RefreshCw,
  FileUp,
  SlidersHorizontal,
  ChevronRight,
  BookOpen,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { UploadedArtifact } from "@/lib/api";
import { useAccessibleModal } from "@/components/ui/useAccessibleModal";
import { apiFetch, resolveApiV1Base } from "@/lib/http-client";
import { useCurrentTime } from "@/lib/hooks/use-current-time";
import { AnimatePresence, m } from "framer-motion";
import { CAMBIUM_DURATION } from "@/lib/motion/motion-tokens";
import {
  listItemVariants,
  panelVariants,
  statusShakeVariants,
} from "@/lib/motion/variants";

export default function UploadPage() {
  const currentTime = useCurrentTime();
  const router = useRouter();
  const [dragging, setDragging] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [ingestedArtifacts, setIngestedArtifacts] = useState<UploadedArtifact[] | null>(null);
  const [dataClassification, setDataClassification] = useState<"PUBLIC" | "INTERNAL" | "CONFIDENTIAL" | "RESTRICTED">("CONFIDENTIAL");
  const [workspaceId, setWorkspaceId] = useState("");
  const [aiProcessingAllowed, setAiProcessingAllowed] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Server-backed Ingestion Ledger State
  const [historyArtifacts, setHistoryArtifacts] = useState<UploadedArtifact[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(true);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historySearch, setHistorySearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "pdf" | "data" | "bib">("all");
  const [confirmClearHistoryOpen, setConfirmClearHistoryOpen] = useState(false);
  const confirmClearRef = useAccessibleModal<HTMLDivElement>(
    confirmClearHistoryOpen,
    () => setConfirmClearHistoryOpen(false),
  );

  const loadServerArtifacts = useCallback(async () => {
    setIsLoadingHistory(true);
    setHistoryError(null);
    try {
      const res = await apiFetch(`${resolveApiV1Base()}/upload`);
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setHistoryError(json?.message || "Couldn't load uploaded files right now. Try refreshing the page.");
        setHistoryArtifacts([]);
        return;
      }
      const json = await res.json();
      const rows = Array.isArray(json?.data) ? json.data : [];
      setHistoryArtifacts(rows);
    } catch {
      setHistoryError("Unable to reach the artifact upload service.");
      setHistoryArtifacts([]);
    } finally {
      setIsLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    loadServerArtifacts();
  }, [loadServerArtifacts]);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    setUploadError(null);
    if (e.dataTransfer.files) {
      setFiles((prev) => [...prev, ...Array.from(e.dataTransfer.files)]);
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    if (e.target.files) {
      setFiles((prev) => [...prev, ...Array.from(e.target.files!)]);
    }
  };

  const removeFile = (index: number) => {
    setUploadError(null);
    setFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleUpload = async () => {
    if (files.length === 0) return;
    setUploading(true);
    setUploadError(null);
    setIngestedArtifacts(null);
    setUploadProgress(20);

    const interval = setInterval(() => {
      setUploadProgress((prev) => (prev >= 85 ? 85 : prev + 15));
    }, 180);

    try {
      const results: UploadedArtifact[] = [];
      for (const file of files) {
        const formData = new FormData();
        formData.append("file", file);
        formData.append("dataClassification", dataClassification);
        if (workspaceId.trim()) {
          formData.append("workspaceId", workspaceId.trim());
        }
        formData.append("aiProcessingAllowed", aiProcessingAllowed ? "true" : "false");

        const res = await apiFetch(`${resolveApiV1Base()}/upload`, {
          method: "POST",
          body: formData,
        });
        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          throw new Error(errJson?.message || "Upload failed. Check the file format and size limit (50 MB), then try again.");
        }
        const json = await res.json();
        if (json?.data) {
          results.push(json.data);
        }
      }
      clearInterval(interval);
      setUploadProgress(100);
      setIngestedArtifacts(results);
      await loadServerArtifacts();
    } catch (err: any) {
      clearInterval(interval);
      setUploadProgress(0);
      setIngestedArtifacts(null);
      setUploadError(
        err?.message ||
          "Upload rejected or failed. Verify authentication, file format (PDF, DOCX, CSV, XLSX, BibTeX, LaTeX), and 50 MB size limit."
      );
    } finally {
      setUploading(false);
    }
  };

  const removeHistoricalArtifact = async (id: string) => {
    try {
      const res = await apiFetch(`${resolveApiV1Base()}/upload/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setHistoryError(json?.message || "Couldn't delete that file right now. Try again in a moment.");
        return;
      }
      setHistoryArtifacts((prev) => prev.filter((artifact) => artifact.id !== id));
    } catch {
      setHistoryError("Network error while deleting artifact.");
    }
  };

  const clearHistoricalArtifacts = () => {
    setConfirmClearHistoryOpen(true);
  };

  const confirmClearHistory = async () => {
    const ids = historyArtifacts.map((a) => a.id);
    for (const id of ids) {
      await removeHistoricalArtifact(id);
    }
    setConfirmClearHistoryOpen(false);
  };

  const getFileIcon = (fileName: string) => {
    const ext = fileName.split(".").pop()?.toLowerCase();
    if (ext === "csv" || ext === "xlsx") {
      return <FileSpreadsheet className="w-5 h-5 text-[#3E6248]" />;
    }
    if (ext === "tex" || ext === "bib" || ext === "json") {
      return <FileCode className="w-5 h-5 text-[#805B43]" />;
    }
    return <FileText className="w-5 h-5 text-[#3E6248]" />;
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const formatTimeAgo = (isoString?: string) => {
    if (!isoString) return "Recently";
    if (currentTime === null) return "Recently";
    const diffMs = currentTime - new Date(isoString).getTime();
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return "Just now";
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  };

  // Filtered History
  const filteredHistory = useMemo(() => {
    return historyArtifacts.filter((item) => {
      const matchesSearch =
        !historySearch.trim() ||
        item.originalName.toLowerCase().includes(historySearch.toLowerCase()) ||
        item.sha256Hash?.toLowerCase().includes(historySearch.toLowerCase());

      const ext = item.originalName.split(".").pop()?.toLowerCase() || "";
      if (typeFilter === "pdf") return matchesSearch && (ext === "pdf" || ext === "doc" || ext === "docx");
      if (typeFilter === "data") return matchesSearch && (ext === "csv" || ext === "xlsx");
      if (typeFilter === "bib") return matchesSearch && (ext === "bib" || ext === "tex" || ext === "json");
      return matchesSearch;
    });
  }, [historyArtifacts, historySearch, typeFilter]);

  const totalBytes = useMemo(() => {
    return historyArtifacts.reduce((acc, a) => acc + (a.sizeBytes || 0), 0);
  }, [historyArtifacts]);

  return (
    <div className="flex-1 min-w-0 h-screen overflow-y-auto bg-[#FAF7F0] dark:bg-[#0E140F] text-[#202920] dark:text-[#EDEAE2] p-6 sm:p-10 font-sans selection:bg-[#3E6248]/20 selection:text-[#173F35]">
      <div className="max-w-4xl mx-auto space-y-10">
        {/* Navigation Breadcrumb */}
        <div className="flex items-center justify-between border-b border-[#E4DCCB] dark:border-[#233327] pb-5">
          <Link
            href="/workspace"
            className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-[#62685E] dark:text-[#8FA89B] hover:text-[#202920] dark:hover:text-[#FAF7F0] transition-colors no-underline"
          >
            <ArrowLeft className="w-4 h-4 text-[#3E6248] dark:text-[#4ADE80]" />
            <span>Return to Workspace</span>
          </Link>
          <div className="flex items-center gap-2 font-mono text-xs text-[#62685E] dark:text-[#6E7D72]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#3E6248] dark:text-[#4ADE80]" />
            <span>File upload · SHA-256 checksum recorded</span>
          </div>
        </div>

        {/* Page Header */}
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#DCE6D7]/60 dark:bg-[#1E2B21] border border-[#66866A]/30 mb-1">
            <Sparkles className="w-3.5 h-3.5 text-[#3E6248] dark:text-[#4ADE80]" />
            <span className="font-mono text-xs uppercase tracking-widest text-[#3E6248] dark:text-[#4ADE80] font-semibold">
              Artifact Ingestion Engine
            </span>
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl font-normal text-[#202920] dark:text-[#EDEAE2] tracking-tight">
            Upload Research Material
          </h1>
          <p className="font-serif text-base text-[#62685E] dark:text-[#8FA89B] max-w-2xl leading-relaxed">
            Ingest scientific preprints, clinical dataset tables, or LaTeX bibliographies directly into your active Cambium workspace ledger with instant vector embedding &amp; citation graph anchoring.
          </p>
        </div>

        {/* Massive Primary Dropzone Container */}
        <div
          className={`border-2 border-dashed rounded-3xl p-10 sm:p-14 text-center cursor-pointer transition-all duration-200 select-none shadow-xs ${
            dragging
              ? "border-[#3E6248] dark:border-[#4ADE80] bg-[#DCE6D7]/40 dark:bg-[#1E2B21]/50 scale-[1.005]"
              : "border-[#E4DCCB] dark:border-[#28382C] hover:border-[#3E6248]/60 dark:hover:border-[#4ADE80]/60 bg-white dark:bg-[#151F17]"
          }`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.doc,.docx,.csv,.xlsx,.bib,.tex"
            className="hidden"
            onChange={handleFileInput}
          />
          <div className="w-16 h-16 sm:w-20 sm:h-20 mx-auto mb-5 rounded-full bg-[#DCE6D7]/35 dark:bg-[#1A261D] border border-[#3E6248]/25 dark:border-[#28382C] flex items-center justify-center text-[#3E6248] dark:text-[#4ADE80] shadow-xs transition-transform duration-200 hover:scale-105 shrink-0 aspect-square">
            <UploadCloud className="w-8 h-8 sm:w-9 sm:h-9" />
          </div>
          <p className="font-serif text-2xl font-normal text-[#202920] dark:text-[#EDEAE2] mb-2">
            Click to upload or drag &amp; drop files
          </p>
          <p className="font-sans text-xs text-[#62685E] dark:text-[#8FA89B] max-w-md mx-auto leading-relaxed mb-4">
            Supports PDF, DOCX, CSV, XLSX, BibTeX, or LaTeX source files (up to 50MB per artifact).
          </p>
          <div className="inline-flex flex-wrap items-center justify-center gap-2 font-mono text-[11px] text-[#62685E] dark:text-[#A3B899] bg-[#FAF7F0] dark:bg-[#111A13] px-3.5 py-1.5 rounded-full border border-[#E4DCCB] dark:border-[#28382C]">
            <span className="w-2 h-2 rounded-full bg-[#4ADE80] animate-pulse" />
            <span>Automatic text extraction and search indexing</span>
          </div>
        </div>

        {/* Upload Metadata Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-2xl bg-white dark:bg-[#151F17] border border-[#E4DCCB] dark:border-[#28382C]">
          <div>
            <label htmlFor="upload-classification" className="block font-mono text-[10.5px] uppercase tracking-wider text-[#62685E] dark:text-[#8FA89B] mb-1">
              Data Classification
            </label>
            <select
              id="upload-classification"
              value={dataClassification}
              onChange={(e) => setDataClassification(e.target.value as "PUBLIC" | "INTERNAL" | "CONFIDENTIAL" | "RESTRICTED")}
              className="w-full px-3 py-2 rounded-lg border border-[#E4DCCB] dark:border-[#28382C] bg-[#FAF7F0] dark:bg-[#111A13] text-xs font-mono"
            >
              <option value="PUBLIC">PUBLIC</option>
              <option value="INTERNAL">INTERNAL</option>
              <option value="CONFIDENTIAL">CONFIDENTIAL</option>
              <option value="RESTRICTED">RESTRICTED</option>
            </select>
          </div>
          <div>
            <label htmlFor="upload-workspace-id" className="block font-mono text-[10.5px] uppercase tracking-wider text-[#62685E] dark:text-[#8FA89B] mb-1">
              Workspace ID (optional)
            </label>
            <input
              id="upload-workspace-id"
              type="text"
              value={workspaceId}
              onChange={(e) => setWorkspaceId(e.target.value)}
              placeholder="Attach to workspace UUID"
              className="w-full px-3 py-2 rounded-lg border border-[#E4DCCB] dark:border-[#28382C] bg-[#FAF7F0] dark:bg-[#111A13] text-xs font-mono"
            />
          </div>
          <label className="flex items-center gap-2 pt-4 text-xs font-sans text-[#202920] dark:text-[#EDEAE2] cursor-pointer">
            <input
              type="checkbox"
              checked={aiProcessingAllowed}
              onChange={(e) => setAiProcessingAllowed(e.target.checked)}
              className="accent-[#3E6248]"
            />
            <span>Allow AI RAG indexing for this artifact</span>
          </label>
        </div>

        {/* File Queue Section */}
        {files.length > 0 && (
          <m.div
            variants={panelVariants}
            initial="hidden"
            animate="visible"
            className="space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-mono text-xs uppercase tracking-wider text-[#202920] dark:text-[#EDEAE2] font-semibold">
                Queued Artifacts ({files.length})
              </h2>
              <button
                onClick={() => setFiles([])}
                className="text-xs text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] transition-colors cursor-pointer bg-transparent border-none"
              >
                Clear queue
              </button>
            </div>

            <ul className="space-y-2.5 m-0 p-0 list-none">
              <AnimatePresence initial={false}>
                {files.map((file, index) => (
                  <m.li
                    key={`${file.name}-${file.size}-${index}`}
                    layout
                    variants={listItemVariants}
                    initial="hidden"
                    animate="visible"
                    exit={{
                      opacity: 0,
                      y: -6,
                      transition: { duration: CAMBIUM_DURATION.instant },
                    }}
                    className="flex items-center justify-between p-3.5 rounded-2xl bg-white dark:bg-[#151F17] border border-[#E4DCCB] dark:border-[#28382C] shadow-2xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-[#FAF7F0] dark:bg-[#1E2B21] border border-[#E4DCCB] dark:border-[#28382C] flex items-center justify-center shrink-0">
                        {getFileIcon(file.name)}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#202920] dark:text-[#EDEAE2] truncate m-0">
                          {file.name}
                        </p>
                        <span className="font-mono text-[11px] text-[#62685E] dark:text-[#A3B899]">
                          {formatFileSize(file.size)}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeFile(index);
                      }}
                      className="p-1.5 rounded-lg text-[#62685E] hover:text-[#B33D35] hover:bg-[#FBF2F0] dark:hover:bg-[#331818] transition-all duration-150 active:scale-95 border-none bg-transparent cursor-pointer dark:text-[#A3B899]"
                      title="Remove artifact"
                      aria-label={`Remove ${file.name}`}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </m.li>
                ))}
              </AnimatePresence>
            </ul>

            {/* Upload Progress Indicator */}
            {uploading && (
              <div className="space-y-2 py-2">
                <div className="flex items-center justify-between text-xs font-mono text-[#62685E] dark:text-[#8FA89B]">
                  <span>Vectorizing and linking references...</span>
                  <span>{uploadProgress}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-[#E4DCCB] dark:bg-[#28382C] overflow-hidden">
                  <div
                    className="h-full bg-[#3E6248] dark:bg-[#4ADE80] transition-all duration-300 ease-out"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            {/* Actions */}
            <div className="flex items-center justify-end gap-3 pt-2">
              <Button
                variant="outline"
                onClick={() => setFiles([])}
                disabled={uploading}
                className="rounded-full border-[#E4DCCB] dark:border-[#28382C] text-[#202920] dark:text-[#EDEAE2] hover:bg-[#F2EBDD] font-sans text-xs uppercase tracking-wider px-6 py-2.5"
              >
                Cancel
              </Button>
              <Button
                onClick={handleUpload}
                disabled={uploading}
                className="bg-[#3E6248] hover:bg-[#293E30] text-[#FAF7F0] rounded-full font-sans text-xs uppercase tracking-wider px-7 py-2.5 border border-[#66866A]/30 shadow-xs cursor-pointer"
              >
                {uploading ? "Ingesting..." : "Ingest into Workspace"}
              </Button>
            </div>
          </m.div>
        )}

        {/* Explicit Upload Failure / Rejection Alert */}
        <AnimatePresence>
          {uploadError && (
            <m.div
              key="upload-error-alert"
              role="alert"
              variants={statusShakeVariants}
              initial="idle"
              animate="error"
              exit={{ opacity: 0, transition: { duration: CAMBIUM_DURATION.instant } }}
              className="p-5 rounded-2xl bg-[#FBF2F0] dark:bg-[#2B1B1A] border border-[#B33D35]/40 text-[#8C3225] dark:text-[#FCA5A5] flex items-start gap-3 shadow-2xs"
            >
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-[#B33D35] dark:text-[#F87171]" />
              <div className="text-xs sm:text-sm font-sans space-y-1">
                <p className="font-semibold m-0">Artifact Ingestion Failed</p>
                <p className="m-0 opacity-90">{uploadError}</p>
              </div>
            </m.div>
          )}
        </AnimatePresence>

        {/* Ingestion Complete Success State */}
        {ingestedArtifacts && (
          <m.div
            variants={panelVariants}
            initial="hidden"
            animate="visible"
            className="p-8 rounded-3xl bg-[#DCE6D7]/40 dark:bg-[#17251B] border border-[#66866A]/40 shadow-xs space-y-5"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-[#3E6248] text-[#FAF7F0] flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-serif text-xl font-normal text-[#202920] dark:text-[#FAF7F0] m-0">
                  Upload complete: checksum recorded (SHA-256)
                </h3>
                <p className="font-mono text-xs text-[#3E6248] dark:text-[#4ADE80] mt-0.5 m-0 font-medium">
                  {ingestedArtifacts.length} {ingestedArtifacts.length === 1 ? "file" : "files"} uploaded and queued for semantic search indexing.
                </p>
              </div>
            </div>

            <div className="space-y-2">
              {ingestedArtifacts.map((art) => (
                <div
                  key={art.id}
                  className="flex items-center justify-between p-3 rounded-2xl bg-white dark:bg-[#1E2B21] border border-[#E4DCCB] dark:border-[#28382C] text-xs font-mono"
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <FileText className="w-4 h-4 text-[#3E6248] dark:text-[#4ADE80] shrink-0" />
                    <span className="font-medium text-[#202920] dark:text-[#FAF7F0] truncate">{art.originalName}</span>
                    <span className="text-[#62685E] dark:text-[#A3B899]">({art.sizeFormatted})</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="px-2 py-0.5 rounded bg-[#FAF7F0] dark:bg-[#141C15] border border-[#E4DCCB] dark:border-[#28382C] text-[10px] text-[#62685E] dark:text-[#A3B899]">
                      SHA-256: {art.sha256Hash?.substring(0, 10)}...
                    </span>
                      <span className="px-2 py-0.5 rounded bg-[#DCE6D7] dark:bg-[#28382C] text-[10px] text-[#3E6248] dark:text-[#4ADE80] font-semibold">
                        CHECKSUM RECORDED
                      </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                href="/workspace"
                className="px-5 py-2.5 rounded-full bg-[#3E6248] hover:bg-[#293E30] text-[#FAF7F0] font-sans text-xs uppercase tracking-wider font-semibold transition-all border border-[#66866A]/30 shadow-xs no-underline inline-flex items-center gap-1.5"
              >
                <span>Open in Workspace →</span>
              </Link>
              <Link
                href="/agent-reader"
                className="px-5 py-2.5 rounded-full bg-white dark:bg-[#1E2B21] hover:bg-[#FAF7F0] dark:hover:bg-[#28382C] text-[#202920] dark:text-[#EDEAE2] font-sans text-xs uppercase tracking-wider font-semibold transition-all border border-[#E4DCCB] dark:border-[#28382C] shadow-2xs no-underline inline-flex items-center gap-1.5"
              >
                <span>Analyze in Agentic Reader →</span>
              </Link>
              <button
                type="button"
                onClick={() => {
                  setFiles([]);
                  setIngestedArtifacts(null);
                }}
                className="px-4 py-2 text-xs font-mono text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] bg-transparent border-0 cursor-pointer ml-auto"
              >
                Upload more files
              </button>
            </div>
          </m.div>
        )}

        {/* ─── UPLOAD HISTORY & INGESTION LEDGER (Requested in Photo 3) ─── */}
        <div className="pt-6 border-t border-[#E4DCCB] dark:border-[#233327] space-y-6">
          {/* Header & Stats Strip */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#3E6248] dark:text-[#4ADE80]" />
                <h2 className="font-serif text-2xl font-normal text-[#202920] dark:text-[#EDEAE2] m-0">
                  Uploaded Documents & Artifacts
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-mono bg-[#DCE6D7] dark:bg-[#1E2B21] text-[#3E6248] dark:text-[#4ADE80] font-semibold border border-[#66866A]/20">
                  {historyArtifacts.length} Indexed
                </span>
              </div>
              <p className="text-xs text-[#62685E] dark:text-[#8FA89B] mt-1 m-0">
                Record of research materials uploaded to your active workspace.
              </p>
            </div>

            {/* Quick Metrics */}
            <div className="flex items-center gap-3 text-xs font-mono">
              <div className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#151F17] border border-[#E4DCCB] dark:border-[#28382C] shadow-2xs">
                <span className="text-[#62685E] dark:text-[#6E7D72]">Total Volume: </span>
                <span className="font-semibold text-[#202920] dark:text-[#EDEAE2]">{formatFileSize(totalBytes)}</span>
              </div>
              {historyArtifacts.length > 0 && (
                <button
                  onClick={clearHistoricalArtifacts}
                  className="px-3 py-1.5 rounded-xl border border-[#E4DCCB] dark:border-[#28382C] bg-white dark:bg-[#151F17] text-[#62685E] hover:text-[#B33D35] transition-colors cursor-pointer text-xs font-mono flex items-center gap-1.5 dark:text-[#A3B899]"
                  title="Clear history"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear history</span>
                </button>
              )}
            </div>
          </div>

          {/* Search & Filter Toolbar */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#62685E] dark:text-[#6E7D72]" size={14} />
              <input
                type="text"
                placeholder="Search past uploads by name or SHA-256..."
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                className="w-full pl-9 pr-8 py-2 rounded-full border border-[#E4DCCB] dark:border-[#28382C] bg-white dark:bg-[#151F17] text-xs font-sans text-[#202920] dark:text-[#EDEAE2] outline-none focus:border-[#3E6248] dark:focus:border-[#4ADE80] focus:ring-2 focus:ring-[#3E6248]/20 transition-all shadow-2xs"
              />
              {historySearch && (
                <button
                  type="button"
                  onClick={() => setHistorySearch("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[#62685E] hover:text-[#202920] p-0.5 dark:text-[#A3B899]"
                >
                  ✕
                </button>
              )}
            </div>

            {/* Filter Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
              {[
                { id: "all", label: "All Formats" },
                { id: "pdf", label: "Preprints (PDF)" },
                { id: "data", label: "Datasets (CSV/XLSX)" },
                { id: "bib", label: "Bibliographies (BibTeX)" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setTypeFilter(tab.id as any)}
                  className={`px-3 py-1.5 rounded-full text-xs font-mono transition-all cursor-pointer whitespace-nowrap ${
                    typeFilter === tab.id
                      ? "bg-[#202920] dark:bg-[#FAF7F0] text-white dark:text-[#18231B] font-semibold shadow-xs"
                      : "bg-white dark:bg-[#151F17] text-[#62685E] dark:text-[#8FA89B] border border-[#E4DCCB] dark:border-[#28382C] hover:text-[#202920] dark:hover:text-[#FAF7F0]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Historical Artifacts Cards List */}
          {historyError && (
            <div className="p-4 rounded-xl bg-[#FBF2F0] dark:bg-[#2B1B1A] border border-[#B33D35]/40 text-xs font-mono text-[#B33D35]">
              {historyError}
            </div>
          )}
          {isLoadingHistory ? (
            <div className="p-8 text-center rounded-2xl bg-white dark:bg-[#151F17] border border-[#E4DCCB] dark:border-[#28382C] text-xs font-mono text-[#62685E] dark:text-[#8FA89B]">
              Loading artifacts from server...
            </div>
          ) : filteredHistory.length === 0 ? (
            <div className="p-10 text-center rounded-2xl bg-white dark:bg-[#151F17] border border-[#E4DCCB] dark:border-[#28382C] space-y-2">
              <Database className="w-8 h-8 mx-auto text-[#62685E] opacity-60 dark:text-[#A3B899]" />
              <p className="font-serif text-base text-[#202920] dark:text-[#EDEAE2] m-0">
                No matching research artifacts found in ledger
              </p>
              <p className="text-xs text-[#62685E] dark:text-[#6E7D72] max-w-sm mx-auto">
                Try searching for another filename or drag &amp; drop a new preprint into the dropzone above.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredHistory.map((item) => (
                <div
                  key={item.id}
                  className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#151F17] border border-[#E4DCCB] dark:border-[#28382C] hover:border-[#8FA89B] dark:hover:border-[#3E7750] transition-all shadow-2xs hover:shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4 group"
                >
                  {/* Left: File icon & Info */}
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-[#FAF7F0] dark:bg-[#1E2B21] border border-[#E4DCCB] dark:border-[#28382C] flex items-center justify-center shrink-0 mt-0.5">
                      {getFileIcon(item.originalName)}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-sm text-[#202920] dark:text-[#EDEAE2] truncate">
                          {item.originalName}
                        </span>
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono font-medium bg-[#FAF7F0] dark:bg-[#1E2B21] border border-[#E4DCCB] dark:border-[#28382C] text-[#62685E] dark:text-[#A3B899]">
                          {item.sizeFormatted}
                        </span>
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-[#DCE6D7] dark:bg-[#1E2B21] text-[#3E6248] dark:text-[#4ADE80] border border-[#66866A]/20">
                          Indexed for semantic search
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-[11px] font-mono text-[#62685E] dark:text-[#6E7D72] flex-wrap">
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          <span>{formatTimeAgo(item.uploadedAt)}</span>
                        </span>
                        <span>·</span>
                        <span className="truncate max-w-xs" title={item.sha256Hash}>
                          SHA: {item.sha256Hash?.substring(0, 16)}...
                        </span>
                        <span>·</span>
                        <span className="text-[#3E6248] dark:text-[#4ADE80] font-medium">
                          ✓ Graph Linked
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right: Actions */}
                  <div className="flex items-center gap-2 self-end md:self-auto shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-[#E4DCCB]/60 dark:border-[#28382C] w-full md:w-auto justify-end">
                    <Link
                      href="/workspace"
                      className="px-3.5 py-1.5 rounded-lg border border-[#E4DCCB] dark:border-[#28382C] bg-[#FAF7F0] dark:bg-[#1E2B21] hover:bg-white text-xs font-mono font-medium text-[#202920] dark:text-[#EDEAE2] flex items-center gap-1.5 transition-all no-underline shadow-2xs"
                    >
                      <BookOpen size={13} className="text-[#3E6248] dark:text-[#4ADE80]" />
                      <span>Workspace</span>
                    </Link>

                    <Link
                      href="/agent-reader"
                      className="px-3.5 py-1.5 rounded-lg border border-[#3E6248]/30 dark:border-[#4ADE80]/30 bg-[#3E6248]/10 hover:bg-[#3E6248]/20 text-xs font-mono font-medium text-[#3E6248] dark:text-[#4ADE80] flex items-center gap-1.5 transition-all no-underline shadow-2xs"
                    >
                      <Sparkles size={13} />
                      <span>Reader</span>
                    </Link>

                    <button
                      type="button"
                      onClick={() => removeHistoricalArtifact(item.id)}
                      className="p-1.5 rounded-lg text-[#62685E] hover:text-[#B33D35] hover:bg-[#FBF2F0] dark:hover:bg-[#331818] transition-colors border border-transparent hover:border-[#B33D35]/20 bg-transparent cursor-pointer dark:text-[#A3B899]"
                      title="Remove from history"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {confirmClearHistoryOpen && (
        <div
          ref={confirmClearRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-labelledby="clear-upload-history-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-sm rounded-2xl border border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#131C15] p-6 shadow-xl space-y-4">
            <h2 id="clear-upload-history-title" className="font-serif text-lg font-medium text-[#202920] dark:text-[#EDEAE2] m-0">
              Delete all listed artifacts?
            </h2>
            <p className="text-xs text-[#62685E] dark:text-[#A4B3A2] m-0">
              This permanently removes your uploaded artifacts shown above via the server API.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmClearHistoryOpen(false)}
                className="px-4 py-2 rounded-full border border-[#E4DCCB] dark:border-[#233327] text-xs font-mono text-[#202920] dark:text-[#EDEAE2] bg-transparent cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmClearHistory}
                className="px-4 py-2 rounded-full bg-[#B33D35] hover:bg-[#96312A] text-white text-xs font-mono font-semibold border-0 cursor-pointer"
              >
                Clear History
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
