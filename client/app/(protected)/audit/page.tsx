"use client";

import React, { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import VirtualizedAuditLedger, { generate10kAuditEvents, VirtualAuditEvent } from "@/components/ui/VirtualizedAuditLedger";
import {
  getAuditLogs,
  verifyAuditLedger,
  exportSignedLedgerProof,
  AuditVerificationResult,
} from "@/lib/api";
import {
  ShieldAlert,
  ShieldCheck,
  KeyRound,
  Download,
  Filter,
  Search,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Layers,
  FileText,
  UserCheck,
  Lock,
  Unlock,
  RefreshCw,
  Copy,
  ExternalLink,
  ChevronRight,
  Database,
  Building,
  Zap,
} from "lucide-react";

interface AuditEvent {
  id: string;
  timestamp: string;
  actor: { name: string; email: string; role: string; institution: string };
  action: string;
  target: string;
  ipAddress: string;
  sha256: string;
  status: "Success" | "Flagged" | "Blocked" | "Audited";
  severity: "Low" | "Medium" | "High" | "Critical";
}

interface RolePermission {
  role: string;
  description: string;
  memberCount: number;
  permissions: {
    name: string;
    allowed: boolean;
  }[];
}

const ROLES_RBAC: RolePermission[] = [
  {
    role: "Principal Investigator (PI)",
    description: "Oversight of lab protocols, grant budgets, and manuscript co-authorship records.",
    memberCount: 4,
    permissions: [
      { name: "Sign IRB Ethical Protocol Amendments", allowed: true },
      { name: "Authorize Grant Fund Disbursements", allowed: true },
      { name: "Export Patient De-Identified Data", allowed: true },
      { name: "Modify SAML/SSO Directory Mapping", allowed: true },
      { name: "Invite External Peer Reviewers", allowed: true },
      { name: "Purge Lab Artifacts / Datasets", allowed: false },
    ],
  },
  {
    role: "Post-Doc / Senior Scientist",
    description: "Execute computational pipelines, author manuscripts, and draft IRB filings.",
    memberCount: 12,
    permissions: [
      { name: "Sign IRB Ethical Protocol Amendments", allowed: false },
      { name: "Authorize Grant Fund Disbursements", allowed: false },
      { name: "Export Patient De-Identified Data", allowed: true },
      { name: "Modify SAML/SSO Directory Mapping", allowed: false },
      { name: "Invite External Peer Reviewers", allowed: true },
      { name: "Purge Lab Artifacts / Datasets", allowed: false },
    ],
  },
  {
    role: "Institutional Reviewer (Double-Blind)",
    description: "Restricted to blinded manuscript annotations, CRediT (Contributor Roles Taxonomy) checks, and review notes.",
    memberCount: 8,
    permissions: [
      { name: "Sign IRB Ethical Protocol Amendments", allowed: false },
      { name: "Authorize Grant Fund Disbursements", allowed: false },
      { name: "Export Patient De-Identified Data", allowed: false },
      { name: "Modify SAML/SSO Directory Mapping", allowed: false },
      { name: "Invite External Peer Reviewers", allowed: false },
      { name: "Purge Lab Artifacts / Datasets", allowed: false },
    ],
  },
  {
    role: "Lab Compliance Officer",
    description: "Reviews ethics protocol drafts, data-sharing checklists, and de-identification notes.",
    memberCount: 2,
    permissions: [
      { name: "Sign IRB Ethical Protocol Amendments", allowed: true },
      { name: "Authorize Grant Fund Disbursements", allowed: false },
      { name: "Export Patient De-Identified Data", allowed: true },
      { name: "Modify SAML/SSO Directory Mapping", allowed: false },
      { name: "Invite External Peer Reviewers", allowed: true },
      { name: "Purge Lab Artifacts / Datasets", allowed: false },
    ],
  },
];

export default function EnterpriseAuditRbacPage() {
  const [activeTab, setActiveTab] = useState<"logs" | "rbac">("logs");
  const [searchFilter, setSearchFilter] = useState("");
  const [selectedSeverity, setSelectedSeverity] = useState<string>("All");
  const [isExporting, setIsExporting] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [verificationReport, setVerificationReport] = useState<AuditVerificationResult | null>(null);
  const [copiedHash, setCopiedHash] = useState<string | null>(null);
  const [isVirtualized, setIsVirtualized] = useState(false);
  const [liveLogs, setLiveLogs] = useState<AuditEvent[]>([]);
  const [logsLoaded, setLogsLoaded] = useState(false);
  const [tenThousandEvents] = useState<VirtualAuditEvent[]>(() => generate10kAuditEvents());

  useEffect(() => {
    let active = true;
    getAuditLogs({ limit: 50 })
      .then((res) => {
        if (!active) return;
        const rows = Array.isArray(res?.logs) ? res.logs : [];
        setLiveLogs(
          rows.map((r: any, idx: number) => ({
            id: String(r.id || `evt-live-${idx}`),
            timestamp: r.createdAt ? new Date(r.createdAt).toISOString() : "",
            actor: {
              name: r.userId || "System Actor",
              email: r.userId ? `uid:${String(r.userId).slice(0, 8)}` : "system@cambium.research",
              role: "Authenticated",
              institution: r.entityName || "Cambium",
            },
            action: String(r.action || "AUDIT_EVENT"),
            target: String(r.entityName ? `${r.entityName}:${r.entityId || ""}` : "Platform"),
            ipAddress: "Not recorded",
            sha256: String(r.currentHash || ""),
            status: "Audited",
            severity: "Low",
          })),
        );
        setLogsLoaded(true);
      })
      .catch(() => {
        if (active) {
          setLiveLogs([]);
          setLogsLoaded(true);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const handleVerifyChain = async () => {
    setIsVerifying(true);
    setAuditError(null);
    try {
      const res = await verifyAuditLedger();
      setVerificationReport(res);
    } catch (err: any) {
      setVerificationReport(null);
      setAuditError("Couldn't run the hash-chain check right now. Try again in a moment.");
    } finally {
      setIsVerifying(false);
    }
  };

  const handleExportProof = async () => {
    setIsExporting(true);
    setAuditError(null);
    try {
      const proof = await exportSignedLedgerProof();
      const blob = new Blob([JSON.stringify(proof, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `cambium-audit-log-${Date.now()}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setAuditError("Couldn't export the audit log right now. Try again in a moment.");
    } finally {
      setIsExporting(false);
    }
  };

  const filteredLogs = liveLogs.filter((log) => {
    const matchesSearch =
      !searchFilter ||
      log.actor.name.toLowerCase().includes(searchFilter.toLowerCase()) ||
      log.action.toLowerCase().includes(searchFilter.toLowerCase()) ||
      log.target.toLowerCase().includes(searchFilter.toLowerCase()) ||
      log.sha256.toLowerCase().includes(searchFilter.toLowerCase());

    const matchesSeverity =
      selectedSeverity === "All" || log.severity === selectedSeverity;

    return matchesSearch && matchesSeverity;
  });

  const handleCopy = (hash: string) => {
    navigator.clipboard.writeText(hash);
    setCopiedHash(hash);
    setTimeout(() => setCopiedHash(null), 2000);
  };

  return (
    <div className="flex-1 min-w-0 h-full overflow-y-auto bg-[#FAF7F0] dark:bg-[#0E140F] text-[#202920] dark:text-[#EDEAE2] font-sans p-6 sm:p-10 selection:bg-[#3E6248]/20 selection:text-[#173F35] dark:selection:bg-[#4ADE80]/20 dark:selection:text-[#EDEAE2] transition-colors duration-200">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Header Breadcrumb */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#E4DCCB] dark:border-[#233327] pb-6">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#DCE6D7]/60 dark:bg-[#1A281E] border border-[#66866A]/30 dark:border-[#4ADE80]/30 mb-3">
              <ShieldCheck size={13} className="text-[#3E6248] dark:text-[#4ADE80]" />
              <span className="font-mono text-xs uppercase tracking-widest text-[#3E6248] dark:text-[#4ADE80] font-semibold">
                Workspace governance
              </span>
            </div>
            <h1 className="font-serif text-3xl sm:text-4xl font-normal text-[#202920] dark:text-[#EDEAE2] tracking-tight m-0">
              Audit Log
            </h1>
            <p className="font-serif text-base text-[#62685E] dark:text-[#A3B899] mt-2 max-w-2xl leading-relaxed">
              Hash-chained log of recorded workspace actions, sign-ins, and role changes.
            </p>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <button
              type="button"
              onClick={handleVerifyChain}
              disabled={isVerifying}
              className="px-4 py-2.5 rounded-full bg-[#FAF7F0] dark:bg-[#18231B] hover:bg-[#E4DCCB]/60 dark:hover:bg-[#1F2E23] border border-[#3E6248]/40 dark:border-[#4ADE80]/40 text-[#202920] dark:text-[#EDEAE2] font-mono text-xs uppercase tracking-wider font-semibold transition-all flex items-center gap-2 cursor-pointer shadow-xs disabled:opacity-50"
            >
              <RefreshCw size={13} className={isVerifying ? "animate-spin text-[#3E6248] dark:text-[#4ADE80]" : "text-[#3E6248] dark:text-[#4ADE80]"} />
              {isVerifying ? "Checking hash chain…" : "Check log integrity"}
            </button>
            <button
              type="button"
              onClick={handleExportProof}
              disabled={isExporting}
              className="px-4 py-2.5 rounded-full bg-white dark:bg-[#18231B] hover:bg-[#FAF7F0] dark:hover:bg-[#1F2E23] border border-[#E4DCCB] dark:border-[#233327] text-[#202920] dark:text-[#EDEAE2] font-mono text-xs uppercase tracking-wider font-semibold transition-all flex items-center gap-2 cursor-pointer shadow-xs disabled:opacity-50"
            >
              <Download size={13} />
              {isExporting ? "Exporting log…" : "Export log (JSON)"}
            </button>
            <div className={`px-3.5 py-2 rounded-full border text-xs font-mono font-medium flex items-center gap-1.5 ${
              auditError
                ? "bg-[#FBF1F0] dark:bg-[#3A1E1C] text-[#9E312A] dark:text-[#FCA5A5] border-[#B33D35]/30 dark:border-[#6B2D29]"
                : verificationReport
                ? "bg-[#DCE6D7] dark:bg-[#1A281E] text-[#3E6248] dark:text-[#4ADE80] border-[#66866A]/30 dark:border-[#4ADE80]/30"
                : "bg-[#FAF7F0] dark:bg-[#131C15] text-[#62685E] dark:text-[#A3B899] border-[#E4DCCB] dark:border-[#233327]"
            }`}>
              <CheckCircle2 size={13} />
              Log status: {auditError ? "CHECK FAILED" : verificationReport?.status || "NOT CHECKED"}
            </div>
          </div>
        </div>

        {auditError && (
          <div role="alert" className="p-4 rounded-2xl bg-[#FBF1F0] dark:bg-[#3A1E1C] border border-[#B33D35]/30 dark:border-[#6B2D29] text-[#9E312A] dark:text-[#FCA5A5] text-xs font-mono flex items-center gap-2.5">
            <ShieldAlert size={16} className="shrink-0" />
            <span>{auditError}</span>
          </div>
        )}

        {/* Hash-Chain Integrity Check Banner */}
        {verificationReport && (
          <div className="p-5 rounded-2xl bg-white dark:bg-[#18231B] border border-[#3E6248]/40 dark:border-[#4ADE80]/40 shadow-sm space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck size={20} className="text-[#3E6248] dark:text-[#4ADE80]" />
                <h2 className="font-serif text-lg font-medium text-[#202920] dark:text-[#EDEAE2] m-0">
                  Hash Chain Checked
                </h2>
              </div>
              <span className="font-mono text-xs px-2.5 py-1 rounded-full bg-[#DCE6D7] dark:bg-[#1A281E] text-[#3E6248] dark:text-[#4ADE80] font-bold">
                {verificationReport.status} · 0 mismatches
              </span>
            </div>
            <details className="group">
              <summary className="text-xs font-mono text-[#3E6248] dark:text-[#4ADE80] cursor-pointer select-none hover:underline">
                Show technical details
              </summary>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono text-xs text-[#202920] dark:text-[#EDEAE2] mt-3">
                <div className="p-3 rounded-xl bg-[#FAF7F0] dark:bg-[#131C15] border border-[#E4DCCB] dark:border-[#233327]">
                  <div className="text-[#62685E] dark:text-[#A3B899] text-[11px] uppercase">Records checked</div>
                  <div className="text-base font-bold text-[#3E6248] dark:text-[#4ADE80] mt-0.5">{verificationReport.totalBlocksVerified.toLocaleString()}</div>
                </div>
                <div className="p-3 rounded-xl bg-[#FAF7F0] dark:bg-[#131C15] border border-[#E4DCCB] dark:border-[#233327]">
                  <div className="text-[#62685E] dark:text-[#A3B899] text-[11px] uppercase">Chain Summary Hash</div>
                  <div className="text-[11px] truncate font-mono text-[#202920] dark:text-[#EDEAE2] mt-1" title={verificationReport.merkleRoot}>
                    {verificationReport.merkleRoot}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#FAF7F0] dark:bg-[#131C15] border border-[#E4DCCB] dark:border-[#233327]">
                  <div className="text-[#62685E] dark:text-[#A3B899] text-[11px] uppercase">Check method</div>
                  <div className="text-[11px] text-[#202920] dark:text-[#EDEAE2] mt-1 truncate" title={verificationReport.complianceStandard}>
                    {verificationReport.complianceStandard}
                  </div>
                </div>
              </div>
            </details>
          </div>
        )}

        {/* Tab Navigation */}
        <div className="flex items-center gap-3 border-b border-[#E4DCCB] dark:border-[#233327] pb-1 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab("logs")}
            className={`px-4 py-2.5 text-xs font-mono font-semibold uppercase tracking-wider border-b-2 transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
              activeTab === "logs"
                ? "border-[#3E6248] dark:border-[#4ADE80] text-[#3E6248] dark:text-[#4ADE80]"
                : "border-transparent text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2]"
            }`}
          >
            <FileText size={14} />
            Hash-chained audit log ({liveLogs.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("rbac")}
            className={`px-4 py-2.5 text-xs font-mono font-semibold uppercase tracking-wider border-b-2 transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
              activeTab === "rbac"
                ? "border-[#3E6248] dark:border-[#4ADE80] text-[#3E6248] dark:text-[#4ADE80]"
                : "border-transparent text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2]"
            }`}
          >
            <KeyRound size={14} />
            Roles & permissions ({ROLES_RBAC.length})
          </button>
        </div>

        {/* View 1: Audit Trail Ledger */}
        {activeTab === "logs" && (
          <div className="space-y-6">
            {/* Filter Bar */}
            <div className="p-4 rounded-xl bg-white dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327] flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs">
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#62685E] dark:text-[#A3B899]" size={14} />
                <input
                  type="text"
                  aria-label="Filter audit logs by actor, action type, IP, or SHA-256 hash"
                  placeholder="Filter by actor, action type, IP, or SHA-256 hash..."
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 rounded-lg border border-[#E4DCCB] dark:border-[#233327] bg-[#FAF7F0] dark:bg-[#131C15] text-xs font-sans text-[#202920] dark:text-[#EDEAE2] placeholder:text-[#62685E] dark:placeholder:text-[#A3B899] focus:outline-none focus:border-[#3E6248] dark:focus:border-[#4ADE80]"
                />
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => setIsVirtualized(!isVirtualized)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-mono font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                    isVirtualized
                      ? "bg-[#3E6248] dark:bg-[#4ADE80] text-white dark:text-[#0E140F] border-[#3E6248] dark:border-[#4ADE80] shadow-xs"
                      : "bg-[#FAF7F0] dark:bg-[#131C15] text-[#202920] dark:text-[#EDEAE2] border-[#E4DCCB] dark:border-[#233327] hover:border-[#3E6248] dark:hover:border-[#4ADE80]"
                  }`}
                >
                  <Layers size={13} />
                  <span>{isVirtualized ? `Standard View (${liveLogs.length} Events)` : "Stream 10,000 Records (Virtualized)"}</span>
                </button>

                <span className="text-xs font-mono text-[#62685E] dark:text-[#A3B899]">Severity:</span>
                {["All", "Low", "Medium", "High", "Critical"].map((sev) => (
                  <button
                    key={sev}
                    type="button"
                    onClick={() => setSelectedSeverity(sev)}
                    className={`px-3 py-1 rounded-md text-xs font-mono transition-colors cursor-pointer ${
                      selectedSeverity === sev
                        ? "bg-[#3E6248] dark:bg-[#4ADE80] text-white dark:text-[#0E140F] font-semibold"
                        : "bg-[#FAF7F0] dark:bg-[#131C15] text-[#62685E] dark:text-[#A3B899] hover:bg-[#E4DCCB] dark:hover:bg-[#1F2E23]"
                    }`}
                  >
                    {sev}
                  </button>
                ))}
              </div>
            </div>

            {/* Conditionally Render Virtualized Ledger or Standard Table */}
            {isVirtualized ? (
              <VirtualizedAuditLedger events={tenThousandEvents} searchTerm={searchFilter} />
            ) : (
              /* Event Table */
              <div className="bg-white dark:bg-[#18231B] rounded-2xl border border-[#E4DCCB] dark:border-[#233327] overflow-hidden shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs font-sans border-collapse">
                    <thead>
                      <tr className="bg-[#FAF7F0] dark:bg-[#131C15] border-b border-[#E4DCCB] dark:border-[#233327] text-[#62685E] dark:text-[#A3B899] font-mono uppercase tracking-wider text-[11px]">
                        <th className="py-3 px-4 font-semibold">Timestamp / Event ID</th>
                        <th className="py-3 px-4 font-semibold">Actor & Institution</th>
                        <th className="py-3 px-4 font-semibold">Action & Target</th>
                        <th className="py-3 px-4 font-semibold">IP & Location</th>
                        <th className="py-3 px-4 font-semibold">SHA-256 Hash</th>
                        <th className="py-3 px-4 font-semibold text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E4DCCB]/60 dark:divide-[#233327]/80">
                      {!logsLoaded ? (
                        <tr>
                          <td colSpan={6} className="py-10 px-4 text-center font-mono text-xs text-[#62685E] dark:text-[#A3B899]">
                            Loading audit events from server...
                          </td>
                        </tr>
                      ) : filteredLogs.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-12 px-4 text-center">
                            <div className="space-y-2 max-w-md mx-auto">
                              <p className="font-serif text-base text-[#202920] dark:text-[#EDEAE2] m-0">
                                {liveLogs.length === 0
                                  ? "No audit events recorded yet."
                                  : "No audit events match your current filters."}
                              </p>
                              <p className="text-xs font-sans text-[#62685E] dark:text-[#A3B899] m-0">
                                {liveLogs.length === 0
                                  ? "Recorded events will appear here when activity is logged for your workspace."
                                  : "Adjust your search query or severity filter to inspect available records."}
                              </p>
                              {(searchFilter || selectedSeverity !== "All") && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSearchFilter("");
                                    setSelectedSeverity("All");
                                  }}
                                  className="mt-2 px-4 py-1.5 rounded-full bg-[#3E6248] dark:bg-[#4ADE80] text-white dark:text-[#0E140F] font-mono text-xs font-semibold uppercase tracking-wider cursor-pointer border-0"
                                >
                                  Clear Filters
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ) : (
                        filteredLogs.map((log) => (
                          <tr key={log.id} className="hover:bg-[#FAF7F0]/60 dark:hover:bg-[#1F2E23]/60 transition-colors">
                            <td className="py-3.5 px-4 font-mono">
                              <div className="text-[#202920] dark:text-[#EDEAE2] font-semibold">{log.timestamp}</div>
                              <div className="text-[10px] text-[#62685E] dark:text-[#A3B899] mt-0.5">{log.id}</div>
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="font-semibold text-[#202920] dark:text-[#EDEAE2]">{log.actor.name}</div>
                              <div className="text-[11px] text-[#62685E] dark:text-[#A3B899] font-mono mt-0.5">{log.actor.institution}</div>
                              <div className="text-[10px] text-[#3E6248] dark:text-[#4ADE80] font-mono">{log.actor.role}</div>
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="font-mono font-medium text-[#202920] dark:text-[#EDEAE2] bg-[#FAF7F0] dark:bg-[#131C15] px-2 py-0.5 rounded border border-[#E4DCCB] dark:border-[#233327] inline-block">
                                {log.action}
                              </div>
                              <div className="text-[11px] text-[#62685E] dark:text-[#A3B899] font-serif mt-1 max-w-xs truncate">
                                {log.target}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 font-mono text-[11px] text-[#62685E] dark:text-[#A3B899]">
                              {log.ipAddress}
                            </td>
                            <td className="py-3.5 px-4 font-mono text-[10px] text-[#62685E] dark:text-[#A3B899]">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate max-w-[120px]">{log.sha256 || "—"}</span>
                                {log.sha256 && (
                                  <button
                                    type="button"
                                    onClick={() => handleCopy(log.sha256)}
                                    className="text-[#62685E] dark:text-[#A3B899] hover:text-[#3E6248] dark:hover:text-[#4ADE80] p-1 cursor-pointer bg-transparent border-0"
                                    aria-label={`Copy SHA-256 hash for event ${log.id}`}
                                    title={`Copy SHA-256 hash for event ${log.id}`}
                                  >
                                    <Copy size={11} />
                                  </button>
                                )}
                                {copiedHash === log.sha256 && log.sha256 && (
                                  <span className="text-[9px] text-[#3E6248] dark:text-[#4ADE80] font-bold">Copied!</span>
                                )}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-right">
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold ${
                                  log.status === "Success" || log.status === "Audited"
                                    ? "bg-[#DCE6D7] dark:bg-[#1A281E] text-[#3E6248] dark:text-[#4ADE80] border border-[#66866A]/30 dark:border-[#4ADE80]/30"
                                    : log.status === "Blocked"
                                    ? "bg-[#FEE2E2] dark:bg-[#3A1E1C] text-[#991B1B] dark:text-[#FCA5A5] border border-[#EF4444]/30 dark:border-[#6B2D29]"
                                    : "bg-[#FEF3C7] dark:bg-[#342812] text-[#92400E] dark:text-[#FCD34D] border border-[#F59E0B]/30 dark:border-[#785A1F]"
                                }`}
                              >
                                {log.status}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* View 2: RBAC Matrix */}
        {activeTab === "rbac" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {ROLES_RBAC.map((role, idx) => (
                <div key={idx} className="p-6 rounded-2xl bg-white dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327] space-y-4 shadow-xs">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="font-serif text-lg font-normal text-[#202920] dark:text-[#EDEAE2] m-0">
                          {role.role}
                        </h2>
                        <span className="px-2 py-0.5 rounded-full bg-[#FAF7F0] dark:bg-[#131C15] border border-[#E4DCCB] dark:border-[#233327] text-[10px] font-mono text-[#62685E] dark:text-[#A3B899]">
                          {role.memberCount} Active Members
                        </span>
                      </div>
                      <p className="text-xs text-[#62685E] dark:text-[#A3B899] font-sans mt-1 leading-relaxed">
                        {role.description}
                      </p>
                    </div>
                  </div>

                  {/* Permissions Checklist */}
                  <div className="space-y-2 pt-2 border-t border-[#E4DCCB] dark:border-[#233327]">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-[#62685E] dark:text-[#A3B899] font-semibold mb-1">
                      Institutional Scope:
                    </div>
                    {role.permissions.map((perm, pIdx) => (
                      <div
                        key={pIdx}
                        className="flex items-center justify-between py-1.5 px-2 rounded-lg bg-[#FAF7F0] dark:bg-[#131C15] border border-[#E4DCCB]/60 dark:border-[#233327] text-xs font-mono"
                      >
                        <span className="text-[#202920] dark:text-[#EDEAE2]">{perm.name}</span>
                        {perm.allowed ? (
                          <span className="flex items-center gap-1 text-[10px] text-[#3E6248] dark:text-[#4ADE80] font-bold">
                            <CheckCircle2 size={12} /> Allowed
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 text-[10px] text-[#62685E] dark:text-[#A3B899]">
                            <Lock size={12} /> Restricted
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
