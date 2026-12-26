"use client";

import React, { useState } from "react";
import Link from "next/link";
import { resolveApiBase } from "@/lib/http-client";
import { CheckCircle2, AlertTriangle, XCircle, Play, ExternalLink } from "lucide-react";

type StatusCode = "200" | "201" | "404" | "500";

interface StatusItem {
  code: StatusCode;
  title: string;
  badge: string;
  badgeColor: string;
  description: string;
  exampleUrl: string;
  previewRoute?: string;
  samplePayload: Record<string, any>;
}

const STATUS_ITEMS: Record<StatusCode, StatusItem> = {
  "200": {
    code: "200",
    title: "200 OK — Successful Query & Synthesis",
    badge: "Success · Standard Response",
    badgeColor: "bg-[#DCE6D7] dark:bg-[#1A281E] text-[#3E6248] dark:text-[#4ADE80] border-[#66866A]/40 dark:border-[#4ADE80]/30",
    description: "Returned when a GET/POST request successfully resolves entity records, scholarly graph nodes, or system telemetry.",
    exampleUrl: "GET /api (Health Check) & GET /api/research-opportunities",
    previewRoute: "/dashboard",
    samplePayload: {
      status: "Active",
      code: 200,
      service: "Cambium Core Platform API",
      version: "2.0.0",
      database: "PostgreSQL (Normalized 3NF + pgvector)",
      timestamp: "2026-10-04T12:26:00.000Z",
      data: {
        totalOpportunities: 48,
        activeResearchers: 1420,
        graphNodes: 84200,
        syncStatus: "Synchronized",
      },
    },
  },
  "201": {
    code: "201",
    title: "201 Created — Resource & Artifact Created",
    badge: "Success · Resource Instantiated",
    badgeColor: "bg-[#DCE6D7] dark:bg-[#1A281E] text-[#3E6248] dark:text-[#4ADE80] border-[#66866A]/40 dark:border-[#4ADE80]/30",
    description: "Returned upon successful creation of a new research user, minted DOI, workspace document, or grant bookmark.",
    exampleUrl: "POST /api/auth/register & POST /api/bookmarks",
    previewRoute: "/workspace",
    samplePayload: {
      status: "Created",
      code: 201,
      message: "Research Artifact Successfully Instantiated & Verified",
      timestamp: "2026-10-04T12:26:00.000Z",
      artifact: {
        id: "art_cambium_9841",
        doi: "10.1038/CAMBIUM-2026.04",
        title: "Foundation Models for Medical Image Understanding",
        provenance: "Metadata Verified",
        author: "Cambium Release Engineering",
      },
    },
  },
  "404": {
    code: "404",
    title: "404 Not Found — Resource Missing",
    badge: "Client Error · Resource Missing",
    badgeColor: "bg-[#F2EBDD] dark:bg-[#2A2112] text-[#8A5A12] dark:text-[#FCD34D] border-[#8A5A12]/30 dark:border-amber-500/40",
    description: "Rendered when a paper, researcher profile, or workspace document is missing or moved.",
    exampleUrl: "GET /non-existent-research-path",
    previewRoute: "/404",
    samplePayload: {
      statusCode: 404,
      error: "Not Found",
      message: "Research artifact or horizon not found in current namespace.",
      suggestion: "Return to Workspace or Discover to explore 240M+ cataloged papers.",
    },
  },
  "500": {
    code: "500",
    title: "500 Internal Error — Signal Interruption",
    badge: "Server Error · Interruption Caught",
    badgeColor: "bg-[#FDE8E8] dark:bg-[#2B1B1A] text-[#9B1C1C] dark:text-[#F87171] border-[#F8B4B4] dark:border-[#B33D35]/40",
    description: "Catch-all error boundary with interactive animated particle physics, allowing one-click retry without data loss.",
    exampleUrl: "GET /error-500",
    previewRoute: "/error-500",
    samplePayload: {
      statusCode: 500,
      error: "Internal Server Interruption",
      digest: "cambium_err_5819_signal_break",
      message: "Our servers are experiencing an interruption. Your research data remains securely saved.",
      recoverable: true,
    },
  },
};

export default function StatusHubPage() {
  const [selectedCode, setSelectedCode] = useState<StatusCode>("200");
  const [simulating, setSimulating] = useState(false);
  const [lastExecuted, setLastExecuted] = useState<string | null>(null);
  const [liveHealthPayload, setLiveHealthPayload] = useState<Record<string, unknown> | null>(null);

  const current = STATUS_ITEMS[selectedCode];

  async function runSimulation() {
    setSimulating(true);
    try {
      const res = await fetch(`${resolveApiBase()}/health`, {
        signal: AbortSignal.timeout(5000),
      });
      const json = await res.json().catch(() => ({ status: res.status }));
      setLiveHealthPayload(json);
      setLastExecuted(`Live /api/health returned HTTP ${res.status} at ${new Date().toLocaleTimeString()}`);
    } catch {
      setLiveHealthPayload(null);
      setLastExecuted(`Backend /api/health unreachable at ${new Date().toLocaleTimeString()}`);
    } finally {
      setSimulating(false);
    }
  }

  return (
    <div className="min-h-dvh bg-[#FAF7F0] dark:bg-[#0E140F] font-sans pb-24 text-[#202920] dark:text-[#EDEAE2] transition-colors">
      {/* Top Header */}
      <header className="sticky top-0 z-20 border-b border-[#E4DCCB] dark:border-[#233327] bg-[#FAF7F0]/90 dark:bg-[#0E140F]/90 backdrop-blur-md px-6 sm:px-8 h-16 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="w-2.5 h-2.5 rounded-full bg-[#3E6248] dark:bg-[#4ADE80] animate-pulse" aria-hidden="true" />
          <span className="font-mono text-xs font-bold uppercase tracking-wider text-[#3E6248] dark:text-[#4ADE80]">
            Cambium System Status &amp; Endpoints Explorer
          </span>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/dashboard"
            className="text-xs font-semibold text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] no-underline font-mono uppercase tracking-wider"
          >
            ← Return to Dashboard
          </Link>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="max-w-5xl mx-auto px-6 sm:px-8 pt-10 outline-none">
        {/* Title area */}
        <div className="mb-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#DCE6D7] dark:bg-[#1A281E] border border-[#66866A]/30 dark:border-[#4ADE80]/30 text-[#3E6248] dark:text-[#4ADE80] text-[11px] font-mono tracking-wider uppercase mb-3 font-semibold">
            HTTP Status Registry · 200 · 201 · 404 · 500
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl font-normal text-[#202920] dark:text-[#EDEAE2] m-0 mb-2">
            Status Codes &amp; Endpoint Handlers
          </h1>
          <p className="text-sm text-[#62685E] dark:text-[#A3B899] font-sans max-w-2xl leading-relaxed">
            Directly test, inspect, and preview all operational and error status pages implemented in Cambium Research.
          </p>
        </div>

        {/* Code Selector Tabs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
          {(["200", "201", "404", "500"] as StatusCode[]).map((code) => {
            const isSelected = selectedCode === code;
            return (
              <button
                key={code}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setSelectedCode(code)}
                className={`p-4 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                  isSelected
                    ? "bg-white dark:bg-[#18231B] border-[#3E6248] dark:border-[#4ADE80] shadow-md ring-2 ring-[#3E6248]/15 dark:ring-[#4ADE80]/15"
                    : "bg-white/60 dark:bg-[#131C15] border-[#E4DCCB] dark:border-[#233327] hover:bg-white dark:hover:bg-[#18231B] hover:border-[#66866A] dark:hover:border-[#4ADE80]/60"
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="font-mono text-xl sm:text-2xl font-bold text-[#202920] dark:text-[#EDEAE2]">
                    {code}
                  </span>
                  {code === "200" || code === "201" ? (
                    <CheckCircle2 size={16} aria-hidden="true" className="text-[#3E6248] dark:text-[#4ADE80]" />
                  ) : code === "404" ? (
                    <AlertTriangle size={16} aria-hidden="true" className="text-[#8A5A12] dark:text-[#FCD34D]" />
                  ) : (
                    <XCircle size={16} aria-hidden="true" className="text-[#9B1C1C] dark:text-[#F87171]" />
                  )}
                </div>
                <div className="text-xs font-semibold text-[#62685E] dark:text-[#A3B899] font-sans truncate">
                  {code === "200" ? "OK" : code === "201" ? "Created" : code === "404" ? "Not Found" : "Server Error"}
                </div>
              </button>
            );
          })}
        </div>

        {/* Active Status Detail Card */}
        <div className="bg-white dark:bg-[#131C15] border border-[#E4DCCB] dark:border-[#233327] rounded-3xl p-6 sm:p-8 shadow-2xs mb-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#E4DCCB] dark:border-[#233327]">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <span className={`text-[10px] font-mono uppercase tracking-wider font-bold px-2.5 py-0.5 rounded-full border ${current.badgeColor}`}>
                  {current.badge}
                </span>
                <span className="text-xs font-mono text-[#62685E] dark:text-[#A3B899]">{current.exampleUrl}</span>
              </div>
              <h2 className="font-serif text-2xl font-normal text-[#202920] dark:text-[#EDEAE2] m-0">
                {current.title}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={runSimulation}
                disabled={simulating}
                className="px-4 py-2 rounded-full bg-[#3E6248] dark:bg-[#4ADE80] hover:bg-[#202920] dark:hover:bg-[#22C55E] text-white dark:text-[#0E140F] text-xs font-mono uppercase tracking-wider font-semibold transition-all cursor-pointer flex items-center gap-1.5 shadow-2xs border-none disabled:opacity-60"
              >
                <Play size={12} fill="currentColor" aria-hidden="true" />
                <span>{simulating ? "Executing..." : "Execute Query"}</span>
              </button>

              {current.previewRoute && (
                <Link
                  href={current.previewRoute}
                  prefetch={false}
                  className="px-4 py-2 rounded-full bg-[#FAF7F0] dark:bg-[#18231B] hover:bg-[#E4DCCB] dark:hover:bg-[#202E24] border border-[#E4DCCB] dark:border-[#233327] text-[#202920] dark:text-[#EDEAE2] text-xs font-mono uppercase tracking-wider font-semibold transition-all no-underline flex items-center gap-1.5"
                >
                  <span>Open Page</span>
                  <ExternalLink size={12} aria-hidden="true" />
                </Link>
              )}
            </div>
          </div>

          <div className="py-6">
            <h3 className="text-xs font-mono uppercase tracking-wider text-[#62685E] dark:text-[#A3B899] font-bold mb-2">
              Behavior &amp; Purpose
            </h3>
            <p className="text-sm text-[#62685E] dark:text-[#A3B899] font-sans leading-relaxed mb-6">
              {current.description}
            </p>

            <h3 className="text-xs font-mono uppercase tracking-wider text-[#62685E] dark:text-[#A3B899] font-bold mb-2 flex flex-wrap items-center justify-between gap-2">
              <span>{liveHealthPayload ? "Live /api/health Payload (JSON)" : "Sample Response Payload (JSON)"}</span>
              {lastExecuted && <span className="text-[#3E6248] dark:text-[#4ADE80] font-normal">{lastExecuted}</span>}
            </h3>
            <div
              role="region"
              aria-label="Response JSON payload"
              tabIndex={0}
              className="rounded-2xl bg-[#202920] dark:bg-[#0B100C] p-5 text-[#FAF7F0] font-mono text-xs overflow-x-auto max-h-[380px] overflow-y-auto shadow-inner border border-[#3E6248]/30 dark:border-[#233327]"
            >
              <pre className="m-0 leading-relaxed font-mono">
                {JSON.stringify(liveHealthPayload ?? current.samplePayload, null, 2)}
              </pre>
            </div>
          </div>
        </div>

        {/* Quick Links List */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Link
            href="/404"
            prefetch={false}
            className="p-5 rounded-2xl bg-white dark:bg-[#131C15] border border-[#E4DCCB] dark:border-[#233327] hover:border-[#66866A] dark:hover:border-[#4ADE80]/60 transition-all no-underline group"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="font-mono text-sm font-bold text-[#202920] dark:text-[#EDEAE2] group-hover:text-[#3E6248] dark:group-hover:text-[#4ADE80]">
                View 404 Page Directly →
              </span>
              <span className="text-xs font-mono text-[#62685E] dark:text-[#A3B899]">/404</span>
            </div>
            <p className="text-xs text-[#62685E] dark:text-[#A3B899] m-0">
              Displays interactive particle constellation canvas with &quot;Research artifact not found&quot;.
            </p>
          </Link>

          <Link
            href="/error-500"
            prefetch={false}
            className="p-5 rounded-2xl bg-white dark:bg-[#131C15] border border-[#E4DCCB] dark:border-[#233327] hover:border-[#66866A] dark:hover:border-[#4ADE80]/60 transition-all no-underline group"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="font-mono text-sm font-bold text-[#202920] dark:text-[#EDEAE2] group-hover:text-[#3E6248] dark:group-hover:text-[#4ADE80]">
                View 500 Error Page Directly →
              </span>
              <span className="text-xs font-mono text-[#62685E] dark:text-[#A3B899]">/error-500</span>
            </div>
            <p className="text-xs text-[#62685E] dark:text-[#A3B899] m-0">
              Displays interactive particle physics canvas with &quot;500 — System disruption&quot; &amp; reset.
            </p>
          </Link>
        </div>
      </main>
    </div>
  );
}
