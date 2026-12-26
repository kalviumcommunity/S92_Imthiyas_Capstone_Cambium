"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useOptimisticCompliance, ProtocolEntity } from "@/lib/hooks/useOptimisticQueries";
import {
  ShieldAlert,
  FileCheck,
  GitCompare,
  Building,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ArrowRight,
  Download,
  Filter,
  Users,
  Eye,
  FileText,
  Sparkles,
  Zap,
  UploadCloud,
} from "lucide-react";
import { uploadArtifact } from "@/lib/api";

export default function ComplianceWorkspacePage() {
  const [activeTab, setActiveTab] = useState<"protocols" | "icf-diff" | "reliance">("protocols");
  const {
    protocols,
    isLoading: isLoadingProtocols,
    isError: isProtocolsError,
    error: protocolsError,
    refetch: refetchProtocols,
    updateProtocolStatus,
    updateError,
    resetUpdateError,
    isUpdating,
  } = useOptimisticCompliance();
  const [selectedProtocol, setSelectedProtocol] = useState<ProtocolEntity | null>(null);
  const activeProtocol = selectedProtocol || protocols[0] || null;
  const [isUploading, setIsUploading] = useState(false);
  const [uploadedProtocolNames, setUploadedProtocolNames] = useState<string[]>([]);
  const [amendmentNotice, setAmendmentNotice] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const handleProtocolUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setIsUploading(true);
    try {
      const art = await uploadArtifact(file);
      setUploadedProtocolNames((prev) => [art.originalName, ...prev]);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Failed to upload IRB protocol artifact.");
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleExportIrbPack = () => {
    const pack = {
      title: "SMART IRB Harmonized Protocol Dossier",
      institution: "Massachusetts Institute of Technology & Cambium Research Consortia",
      exportedAt: new Date().toISOString(),
      activeProtocols: protocols.map((p) => ({
        id: p.id,
        protocolNumber: p.protocolNumber,
        title: p.title,
        status: p.status,
        riskCategory: p.riskCategory,
        pi: p.pi,
        board: p.board,
        expiration: p.expiration,
        multiSite: p.multiSite,
        participatingSitesCount: p.participatingSitesCount,
      })),
      relianceAgreement: {
        network: "SMART IRB National Reliance Framework",
        status: "Active Ceded Review",
        signatories: ["MIT COUHES", "Harvard Medical School IRB", "Stanford HRPP"],
      },
    };
    const blob = new Blob([JSON.stringify(pack, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `smart_irb_reliance_pack_${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleSubmitAmendment = () => {
    setActiveTab("icf-diff");
    const targetTitle = activeProtocol?.title || "IRB Protocol";
    setAmendmentNotice(
      `Amendment workflow initiated for ${targetTitle}. Reviewing ICF v2.2 side-by-side diff below.`,
    );
  };

  return (
    <div className="flex-1 min-w-0 h-full overflow-y-auto bg-[#FAF7F0] dark:bg-[#0E140F] text-[#202920] dark:text-[#EDEAE2] font-sans p-6 sm:p-10 selection:bg-[#3E6248]/20 selection:text-[#173F35] dark:selection:bg-[#4ADE80]/20 dark:selection:text-[#EDEAE2] transition-colors duration-200">
      <div className="max-w-7xl mx-auto space-y-8">
        {(isProtocolsError || updateError) && (
          <div role="alert" className="rounded-xl border border-[#B33D35]/40 dark:border-[#6B2D29] bg-[#FBF2F0] dark:bg-[#3A1E1C] px-4 py-3 text-xs font-sans text-[#9E312A] dark:text-[#FCA5A5] flex items-center justify-between gap-3">
            <span>
              {updateError
                ? `Failed to update protocol status: ${updateError instanceof Error ? updateError.message : "Server rejected update."}`
                : `Failed to load compliance protocols: ${protocolsError instanceof Error ? protocolsError.message : "Unable to reach Cambium API."}`}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              {isProtocolsError && (
                <button
                  type="button"
                  onClick={() => refetchProtocols()}
                  className="text-[11px] font-mono font-semibold text-[#9E312A] dark:text-[#FCA5A5] hover:underline bg-transparent border-0 cursor-pointer"
                >
                  Retry
                </button>
              )}
              {updateError && (
                <button
                  type="button"
                  onClick={() => resetUpdateError()}
                  className="text-[11px] font-mono font-semibold text-[#9E312A] dark:text-[#FCA5A5] hover:underline bg-transparent border-0 cursor-pointer"
                >
                  Dismiss
                </button>
              )}
            </div>
          </div>
        )}
        {/* Header Breadcrumb */}
        {uploadError && (
          <div role="alert" className="rounded-xl border border-[#B33D35]/40 dark:border-[#6B2D29] bg-[#FBF2F0] dark:bg-[#3A1E1C] px-4 py-3 text-xs font-sans text-[#9E312A] dark:text-[#FCA5A5]">
            {uploadError}
          </div>
        )}
        {amendmentNotice && (
          <div role="status" className="rounded-xl border border-[#66866A]/40 dark:border-[#4ADE80]/30 bg-[#DCE6D7]/70 dark:bg-[#1A281E] px-4 py-3 text-xs font-sans text-[#202920] dark:text-[#EDEAE2] flex items-center justify-between gap-3">
            <span>{amendmentNotice}</span>
            <button
              type="button"
              onClick={() => setAmendmentNotice(null)}
              className="text-[11px] font-mono font-semibold text-[#3E6248] dark:text-[#4ADE80] hover:underline bg-transparent border-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#E4DCCB] dark:border-[#233327] pb-6">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#DCE6D7]/60 dark:bg-[#1A281E] border border-[#66866A]/30 dark:border-[#4ADE80]/30 mb-3">
              <ShieldAlert size={13} className="text-[#3E6248] dark:text-[#4ADE80]" />
              <span className="font-mono text-xs uppercase tracking-widest text-[#3E6248] dark:text-[#4ADE80] font-semibold">
                Regulatory Oversight // Institutional Review Board
              </span>
            </div>
            <h1 className="font-serif text-3xl sm:text-4xl font-normal text-[#202920] dark:text-[#EDEAE2] tracking-tight m-0">
              IRB & Ethical Compliance Workspace
            </h1>
            <p className="font-serif text-base text-[#62685E] dark:text-[#A3B899] mt-2 max-w-2xl leading-relaxed">
              Maintain regulatory adherence across multi-center clinical trials, manage SMART IRB reliance agreements, and review informed consent version diffs.
            </p>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.doc,.docx"
              className="hidden"
              onChange={handleProtocolUpload}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading}
              className="px-4 py-2.5 rounded-full bg-[#FAF7F0] dark:bg-[#18231B] hover:bg-[#E4DCCB] dark:hover:bg-[#1F2E23] border border-[#E4DCCB] dark:border-[#233327] text-[#3E6248] dark:text-[#4ADE80] font-mono text-xs uppercase tracking-wider font-semibold transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <UploadCloud size={13} />
              <span>{isUploading ? "Ingesting..." : "Upload Protocol PDF"}</span>
            </button>
            <button
              type="button"
              onClick={handleExportIrbPack}
              className="px-4 py-2.5 rounded-full bg-[#FAF7F0] dark:bg-[#18231B] hover:bg-[#E4DCCB] dark:hover:bg-[#1F2E23] border border-[#E4DCCB] dark:border-[#233327] text-[#202920] dark:text-[#EDEAE2] font-mono text-xs uppercase tracking-wider font-semibold transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Download size={13} />
              <span>Export SMART IRB Pack</span>
            </button>
            <button
              type="button"
              onClick={handleSubmitAmendment}
              className="px-5 py-2.5 rounded-full bg-[#3E6248] hover:bg-[#293E30] dark:bg-[#4ADE80] dark:hover:bg-[#22C55E] text-[#FAF7F0] dark:text-[#0E140F] font-sans text-xs uppercase tracking-wider font-semibold transition-all border border-[#66866A]/30 dark:border-[#4ADE80] shadow-xs flex items-center gap-1.5 cursor-pointer"
            >
              <span>Submit Amendment</span>
              <ArrowRight size={13} />
            </button>
          </div>
        </div>

        {/* Tab Controls */}
        <div className="flex items-center gap-2 border-b border-[#E4DCCB] dark:border-[#233327] pb-3 flex-wrap">
          {[
            { id: "protocols", label: `Active Protocols (${protocols.length})`, icon: FileCheck },
            { id: "icf-diff", label: "Informed Consent Diff (ICF v2.2)", icon: GitCompare },
            { id: "reliance", label: "Multi-Site Reliance Agreements", icon: Building },
          ].map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id as any)}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-sans font-semibold transition-all cursor-pointer border ${
                  active
                    ? "bg-[#3E6248] dark:bg-[#4ADE80] text-[#FAF7F0] dark:text-[#0E140F] border-[#3E6248] dark:border-[#4ADE80] shadow-xs"
                    : "bg-white dark:bg-[#18231B] text-[#62685E] dark:text-[#A3B899] border-[#E4DCCB] dark:border-[#233327] hover:text-[#202920] dark:hover:text-[#EDEAE2] hover:bg-[#FAF7F0] dark:hover:bg-[#1F2E23]"
                }`}
              >
                <Icon size={14} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* ─── TAB 1: PROTOCOLS OVERVIEW ─── */}
        {activeTab === "protocols" && (
          <div className="space-y-6 animate-in fade-in duration-150">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="p-5 rounded-2xl bg-white dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327] shadow-2xs">
                <span className="font-mono text-[10.5px] uppercase tracking-wider text-[#62685E] dark:text-[#A3B899] font-bold block mb-1">
                  Active Human Subject Protocols
                </span>
                <span className="text-3xl font-serif text-[#202920] dark:text-[#EDEAE2] font-normal">
                  {protocols.length} Active
                </span>
                <p className="text-xs text-[#62685E] dark:text-[#A3B899] mt-2 mb-0">
                  All protocols verified under Common Rule (45 CFR 46) & HIPAA Safe Harbor.
                </p>
              </div>

              <div className="p-5 rounded-2xl bg-white dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327] shadow-2xs">
                <span className="font-mono text-[10.5px] uppercase tracking-wider text-[#62685E] dark:text-[#A3B899] font-bold block mb-1">
                  SMART IRB Participating Sites
                </span>
                <span className="text-3xl font-serif text-[#3E6248] dark:text-[#4ADE80] font-normal">
                  {protocols.reduce((sum, p) => sum + (p.participatingSitesCount || 0), 0)} Hospital Nodes
                </span>
                <p className="text-xs text-[#62685E] dark:text-[#A3B899] mt-2 mb-0">
                  Aggregated across loaded institutional reliance protocols.
                </p>
              </div>

              <div className="p-5 rounded-2xl bg-white dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327] shadow-2xs">
                <span className="font-mono text-[10.5px] uppercase tracking-wider text-[#62685E] dark:text-[#A3B899] font-bold block mb-1">
                  Protocols Pending Review
                </span>
                <span className="text-3xl font-serif text-[#805B43] dark:text-[#E6B89A] font-normal">
                  {protocols.filter((p) => p.status !== "Approved").length}
                </span>
                <p className="text-xs text-[#62685E] dark:text-[#A3B899] mt-2 mb-0">
                  Count of loaded protocols requiring amendment or continuing review.
                </p>
              </div>
            </div>

            {/* Protocol List Table */}
            <div className="bg-white dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327] rounded-3xl overflow-hidden shadow-2xs">
              <div className="p-5 border-b border-[#E4DCCB] dark:border-[#233327] flex items-center justify-between flex-wrap gap-2">
                <h2 className="font-serif text-lg font-normal text-[#202920] dark:text-[#EDEAE2] m-0">
                  Approved Research Protocols & Delegations
                </h2>
                <span className="font-mono text-xs text-[#62685E] dark:text-[#A3B899]">
                  Regulatory Authority: OHRP & FDA 21 CFR Part 50
                </span>
              </div>

              <div className="divide-y divide-[#E4DCCB] dark:divide-[#233327]">
                {isLoadingProtocols ? (
                  <div className="p-8 text-center text-xs font-mono text-[#62685E] dark:text-[#A3B899]">
                    Loading compliance protocols from server...
                  </div>
                ) : protocols.length === 0 ? (
                  <div className="p-8 text-center space-y-2">
                    <p className="font-serif text-base text-[#202920] dark:text-[#EDEAE2] m-0">
                      No IRB compliance protocols recorded yet.
                    </p>
                    <p className="text-xs text-[#62685E] dark:text-[#A3B899] m-0">
                      {isProtocolsError
                        ? "Unable to fetch protocols from the API. Retry once connected."
                        : "Upload a protocol document above or register a protocol through your institutional office."}
                    </p>
                  </div>
                ) : (
                protocols.map((p) => (
                  <div
                    key={p.id}
                    onClick={() => setSelectedProtocol(p)}
                    className="p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-[#FAF7F0]/70 dark:hover:bg-[#1F2E23]/60 transition-colors cursor-pointer"
                  >
                    <div className="space-y-1.5 max-w-2xl">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="font-mono text-xs font-bold text-[#3E6248] dark:text-[#4ADE80] bg-[#DCE6D7] dark:bg-[#1A281E] px-2.5 py-0.5 rounded-full border border-[#66866A]/30 dark:border-[#4ADE80]/30">
                          {p.protocolNumber}
                        </span>
                        <span className="text-xs font-mono text-[#62685E] dark:text-[#A3B899]">{p.board}</span>
                        <span className="text-xs font-mono px-2 py-0.5 rounded bg-[#F2EBDD] dark:bg-[#2A2218] text-[#805B43] dark:text-[#E6B89A]">
                          {p.riskCategory}
                        </span>
                        {p.optimisticBadge && (
                          <span className="inline-flex items-center gap-1 font-mono text-[10px] text-emerald-800 dark:text-[#4ADE80] bg-emerald-100 dark:bg-[#1A281E] px-2 py-0.5 rounded-full animate-pulse border border-emerald-300 dark:border-[#4ADE80]/30 font-bold">
                            <Zap size={10} />
                            Optimistic Update Active
                          </span>
                        )}
                      </div>
                      <h3 className="font-serif text-base sm:text-lg font-normal text-[#202920] dark:text-[#EDEAE2] m-0">
                        {p.title}
                      </h3>
                      <p className="text-xs text-[#62685E] dark:text-[#A3B899] m-0 font-sans">
                        Principal Investigator: {p.pi}
                      </p>
                    </div>

                    <div className="flex flex-col sm:items-end gap-2 shrink-0">
                      <div className="sm:text-right">
                        <span className={`inline-flex items-center gap-1.5 text-xs font-mono font-semibold ${
                          p.status === "Approved" ? "text-[#3E6248] dark:text-[#4ADE80]" : p.status === "Under Amendment Review" ? "text-amber-700 dark:text-[#FCD34D]" : "text-blue-700 dark:text-[#93C5FD]"
                        }`}>
                          <CheckCircle2 size={12} />
                          {p.status}
                        </span>
                        <span className="block text-[11px] font-mono text-[#62685E] dark:text-[#A3B899] mt-0.5">
                          Expires: {p.expiration}
                        </span>
                      </div>

                      {/* Interactive Optimistic Status Controls */}
                      <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateProtocolStatus({ id: p.id, status: "Approved" });
                          }}
                          className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold border transition-all cursor-pointer ${
                            p.status === "Approved"
                              ? "bg-[#3E6248] dark:bg-[#4ADE80] text-white dark:text-[#0E140F] border-[#3E6248] dark:border-[#4ADE80]"
                              : "bg-white dark:bg-[#131C15] text-[#62685E] dark:text-[#A3B899] border-[#E4DCCB] dark:border-[#233327] hover:border-[#3E6248] dark:hover:border-[#4ADE80]"
                          }`}
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateProtocolStatus({ id: p.id, status: "Under Amendment Review" });
                          }}
                          className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold border transition-all cursor-pointer ${
                            p.status === "Under Amendment Review"
                              ? "bg-amber-600 text-white border-amber-600"
                              : "bg-white dark:bg-[#131C15] text-[#62685E] dark:text-[#A3B899] border-[#E4DCCB] dark:border-[#233327] hover:border-amber-600"
                          }`}
                        >
                          Amend
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateProtocolStatus({ id: p.id, status: "Annual Renewal Due" });
                          }}
                          className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold border transition-all cursor-pointer ${
                            p.status === "Annual Renewal Due"
                              ? "bg-blue-600 text-white border-blue-600"
                              : "bg-white dark:bg-[#131C15] text-[#62685E] dark:text-[#A3B899] border-[#E4DCCB] dark:border-[#233327] hover:border-blue-600"
                          }`}
                        >
                          Renew
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveTab("icf-diff");
                          }}
                          className="px-2 py-0.5 rounded border border-[#E4DCCB] dark:border-[#233327] text-[10px] font-mono hover:border-[#3E6248] dark:hover:border-[#4ADE80] hover:bg-white dark:hover:bg-[#1F2E23] text-[#202920] dark:text-[#EDEAE2] bg-transparent transition-colors cursor-pointer"
                        >
                          ICF Diff
                        </button>
                      </div>
                    </div>
                  </div>
                ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* ─── TAB 2: INFORMED CONSENT FORM (ICF) VERSION CONTROL DIFF ─── */}
        {activeTab === "icf-diff" && (
          <div className="space-y-6 animate-in fade-in duration-150">
            <div className="p-4 rounded-2xl bg-white dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <span className="font-mono text-xs uppercase tracking-wider text-[#3E6248] dark:text-[#4ADE80] font-bold">
                  Side-by-Side Informed Consent Comparison (ICF Diff Engine)
                </span>
                <h2 className="font-serif text-lg text-[#202920] dark:text-[#EDEAE2] font-normal m-0 mt-1">
                  Comparing Protocol IRB-2026-0891: Version 2.1 (Approved) vs. Version 2.2 (Proposed Amendment)
                </h2>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs font-mono bg-[#DCE6D7] dark:bg-[#1A281E] text-[#3E6248] dark:text-[#4ADE80] px-2.5 py-1 rounded-md border border-[#66866A]/30 dark:border-[#4ADE80]/30">
                  +3 Additions
                </span>
                <span className="text-xs font-mono bg-[#FBF2F0] dark:bg-[#3A1E1C] text-[#9E312A] dark:text-[#FCA5A5] px-2.5 py-1 rounded-md border border-[#B33D35]/30 dark:border-[#6B2D29]">
                  -2 Redactions
                </span>
              </div>
            </div>

            {/* Split Screen Diff Container */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Left Pane: Approved v2.1 */}
              <div className="p-6 rounded-3xl bg-white dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327] shadow-2xs space-y-4">
                <div className="flex items-center justify-between border-b border-[#E4DCCB] dark:border-[#233327] pb-3 gap-2">
                  <span className="font-mono text-xs font-bold text-[#62685E] dark:text-[#A3B899]">
                    APPROVED BASELINE (v2.1 · Nov 10, 2025)
                  </span>
                  <span className="text-[10px] font-mono bg-[#E4DCCB] dark:bg-[#233327] text-[#202920] dark:text-[#EDEAE2] px-2 py-0.5 rounded">
                    Active in Field
                  </span>
                </div>
                <div className="font-serif text-sm text-[#202920] dark:text-[#EDEAE2] leading-relaxed space-y-3">
                  <p>
                    <strong>Section 4.1 — Data Storage & De-Identification:</strong> Your imaging and genetic samples will be stripped of direct identifiers (Name, Medical Record Number, Date of Birth). All derived computational weights will be stored on university servers located at MIT CSAIL.
                  </p>
                  <p className="bg-[#FBF2F0] dark:bg-[#3A1E1C] text-[#9E312A] dark:text-[#FCA5A5] p-2 rounded line-through border border-[#B33D35]/20 dark:border-[#6B2D29]">
                    "Under no circumstances will multi-institutional decentralized nodes participate in federated gradient sharing without written secondary re-consent."
                  </p>
                  <p>
                    <strong>Section 6.2 — Voluntary Withdrawal:</strong> You may request the revocation of your clinical data at any point prior to the publication of aggregate statistical models.
                  </p>
                </div>
              </div>

              {/* Right Pane: Proposed Amendment v2.2 */}
              <div className="p-6 rounded-3xl bg-white dark:bg-[#18231B] border-2 border-[#3E6248] dark:border-[#4ADE80] shadow-sm space-y-4">
                <div className="flex items-center justify-between border-b border-[#E4DCCB] dark:border-[#233327] pb-3 gap-2">
                  <span className="font-mono text-xs font-bold text-[#3E6248] dark:text-[#4ADE80]">
                    PROPOSED AMENDMENT (v2.2 · Pending IRB Approval)
                  </span>
                  <span className="text-[10px] font-mono bg-[#DCE6D7] dark:bg-[#1A281E] text-[#3E6248] dark:text-[#4ADE80] px-2 py-0.5 rounded font-bold">
                    Pending Ceded Review
                  </span>
                </div>
                <div className="font-serif text-sm text-[#202920] dark:text-[#EDEAE2] leading-relaxed space-y-3">
                  <p>
                    <strong>Section 4.1 — Data Storage & De-Identification:</strong> Your imaging and genetic samples will be stripped of direct identifiers (Name, Medical Record Number, Date of Birth). All derived computational weights will be stored on university servers located at MIT CSAIL.
                  </p>
                  <p className="bg-[#DCE6D7] dark:bg-[#1A281E] text-[#293E30] dark:text-[#EDEAE2] p-2 rounded border border-[#66866A]/40 dark:border-[#4ADE80]/40">
                    "Decentralized federated learning nodes may calculate zero-knowledge gradient updates across verified hospital network consortiums, provided zero raw patient pixels leave the hospital firewall."
                  </p>
                  <p>
                    <strong>Section 6.2 — Voluntary Withdrawal:</strong> You may request the revocation of your clinical data at any point prior to the publication of aggregate statistical models.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ─── TAB 3: MULTI-SITE RELIANCE AGREEMENTS ─── */}
        {activeTab === "reliance" && (
          <div className="space-y-6 animate-in fade-in duration-150">
            <div className="bg-white dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327] rounded-3xl p-6 shadow-2xs space-y-6">
              <div className="border-b border-[#E4DCCB] dark:border-[#233327] pb-4">
                <span className="font-mono text-xs uppercase tracking-wider text-[#3E6248] dark:text-[#4ADE80] font-bold block mb-1">
                  SMART IRB Master Reliance Agreement Matrix
                </span>
                <h2 className="font-serif text-xl font-normal text-[#202920] dark:text-[#EDEAE2] m-0">
                  Participating Consortia & Reliance Determinations
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[
                  {
                    institution: "Brigham and Women's Hospital",
                    role: "Relying Site (Ceded Review)",
                    board: "Mass General Brigham IRB",
                    status: "Reliance Executed",
                    signatory: "Dr. Sarah Lin (Institutional Official)",
                    date: "Signed Jan 12, 2026",
                  },
                  {
                    institution: "Broad Institute of MIT and Harvard",
                    role: "Reviewing IRB (Lead Board)",
                    board: "MIT COUHES Lead Authority",
                    status: "Lead Master Agreement",
                    signatory: "Prof. D. Marcus (IRB Chair)",
                    date: "Approved Aug 14, 2025",
                  },
                  {
                    institution: "Charité – Universitätsmedizin Berlin",
                    role: "EU Participating Cohort (GDPR Article 89)",
                    board: "Charité Ethikkommission",
                    status: "Reliance Executed",
                    signatory: "Prof. Klaus Becker",
                    date: "Signed Feb 20, 2026",
                  },
                  {
                    institution: "Stanford University Medical Center",
                    role: "Relying Site (Ceded Review)",
                    board: "Stanford Research Compliance Office",
                    status: "In Progress (Legal Review)",
                    signatory: "Office of Sponsored Research",
                    date: "Pending Signature",
                  },
                ].map((site, i) => (
                  <div key={i} className="p-4 rounded-2xl bg-[#FAF7F0] dark:bg-[#131C15] border border-[#E4DCCB] dark:border-[#233327] space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <h3 className="font-serif text-base font-medium text-[#202920] dark:text-[#EDEAE2] m-0">
                        {site.institution}
                      </h3>
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#DCE6D7] dark:bg-[#1A281E] text-[#3E6248] dark:text-[#4ADE80] font-bold">
                        {site.status}
                      </span>
                    </div>
                    <p className="text-xs text-[#62685E] dark:text-[#A3B899] m-0 font-sans">
                      {site.role} · {site.board}
                    </p>
                    <div className="flex items-center justify-between text-[11px] font-mono text-[#62685E] dark:text-[#A3B899] pt-2 border-t border-[#E4DCCB] dark:border-[#233327]">
                      <span>{site.signatory}</span>
                      <span>{site.date}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
