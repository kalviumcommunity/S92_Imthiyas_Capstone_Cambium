"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { m } from "framer-motion";
import {
  BookmarkCheck,
  BookmarkPlus,
  CheckCircle2,
  Compass,
  FolderGit2,
  GitBranch,
  KeyRound,
  LayoutDashboard,
  Lock,
  Network,
  Search,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

const NODES = [
  { label: "Scientific ML", x: "15%", y: "16%", dot: "#66866A" },
  { label: "Imthiyas", x: "48%", y: "12%", dot: "#805B43" },
  { label: "Protein Folding", x: "65%", y: "35%", dot: "#3E6248" },
  { label: "Dr. Patel", x: "22%", y: "46%", dot: "#66866A" },
  { label: "Climate Systems", x: "10%", y: "70%", dot: "#3E6248" },
  { label: "Quantum Bio", x: "45%", y: "58%", dot: "#805B43" },
  { label: "Nature, 2026", x: "66%", y: "74%", dot: "#3E6248" },
  { label: "Graph Theory", x: "26%", y: "82%", dot: "#66866A" },
];

const EDGES = [
  [0, 1],
  [1, 2],
  [0, 3],
  [3, 4],
  [3, 5],
  [2, 5],
  [5, 6],
  [5, 7],
  [4, 7],
];

function hexPath(cx: number, cy: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 30);
    pts.push(`${(cx + r * Math.cos(angle)).toFixed(1)},${(cy + r * Math.sin(angle)).toFixed(1)}`);
  }
  return `M ${pts.join(" L ")} Z`;
}

// Organic cluster pattern tile (420x360) with connected clusters, open breathing space, inner rings & dashed links
const CLUSTER_HEXES: Array<{
  col: number;
  row: number;
  ring?: "inner" | "double";
  tone?: "algae" | "root";
  opacity?: number;
}> = [
  // Primary diagonal organic cluster
  { col: 1, row: 1, tone: "algae", opacity: 0.36 },
  { col: 2, row: 1, ring: "inner", tone: "algae", opacity: 0.42 },
  { col: 3, row: 1, tone: "algae", opacity: 0.30 },
  { col: 1, row: 2, ring: "double", tone: "root", opacity: 0.34 },
  { col: 2, row: 2, tone: "algae", opacity: 0.44 },
  { col: 3, row: 2, ring: "inner", tone: "algae", opacity: 0.36 },
  { col: 4, row: 2, tone: "algae", opacity: 0.24 },
  { col: 2, row: 3, tone: "algae", opacity: 0.40 },
  { col: 3, row: 3, ring: "double", tone: "algae", opacity: 0.38 },
  { col: 4, row: 3, tone: "root", opacity: 0.28 },
  { col: 3, row: 4, tone: "algae", opacity: 0.32 },
  { col: 2, row: 4, ring: "inner", tone: "algae", opacity: 0.24 },
  // Secondary offset cluster across tile seam
  { col: 6, row: 0, tone: "algae", opacity: 0.32 },
  { col: 7, row: 0, ring: "inner", tone: "root", opacity: 0.30 },
  { col: 6, row: 1, ring: "double", tone: "algae", opacity: 0.38 },
  { col: 7, row: 1, tone: "algae", opacity: 0.34 },
  { col: 8, row: 1, tone: "algae", opacity: 0.24 },
  { col: 7, row: 2, tone: "algae", opacity: 0.36 },
  { col: 8, row: 2, ring: "inner", tone: "algae", opacity: 0.28 },
  // Lower-left bridging cluster
  { col: 0, row: 5, tone: "algae", opacity: 0.30 },
  { col: 1, row: 5, ring: "inner", tone: "algae", opacity: 0.36 },
  { col: 0, row: 6, tone: "root", opacity: 0.26 },
  { col: 1, row: 6, tone: "algae", opacity: 0.32 },
  { col: 6, row: 5, ring: "double", tone: "algae", opacity: 0.34 },
  { col: 7, row: 5, tone: "algae", opacity: 0.28 },
  { col: 7, row: 6, tone: "algae", opacity: 0.24 },
];

const SATELLITE_HEXES: Array<{ x: number; y: number; r: number; double?: boolean; opacity: number }> = [
  { x: 182, y: 38, r: 10, opacity: 0.28 },
  { x: 208, y: 58, r: 14, double: true, opacity: 0.30 },
  { x: 356, y: 175, r: 11, opacity: 0.26 },
  { x: 46, y: 162, r: 9, opacity: 0.26 },
  { x: 224, y: 278, r: 12, double: true, opacity: 0.28 },
  { x: 256, y: 245, r: 8, opacity: 0.24 },
];

function GeometricBackdropGrid() {
  const r = 21;
  const dx = Math.sqrt(3) * r; // ~36.37
  const dy = 1.5 * r; // 31.5
  const tileW = dx * 9; // ~327.36
  const tileH = dy * 8; // 252

  return (
    <div
      className="absolute inset-0 pointer-events-none overflow-hidden"
      aria-hidden="true"
    >
      <svg
        className="w-full h-full opacity-[0.44] dark:opacity-[0.26]"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <pattern
            id="cambium-honeycomb-clusters"
            width={tileW}
            height={tileH}
            patternUnits="userSpaceOnUse"
          >
            {/* Delicate dashed connector lines between clusters */}
            <line
              x1={115}
              y1={126}
              x2={198}
              y2={66}
              stroke="#66866A"
              strokeWidth="0.75"
              strokeOpacity="0.26"
              strokeDasharray="2.5 3.5"
            />
            <line
              x1={148}
              y1={156}
              x2={224}
              y2={212}
              stroke="#805B43"
              strokeWidth="0.75"
              strokeOpacity="0.22"
              strokeDasharray="2.5 3.5"
            />

            {CLUSTER_HEXES.map((cell, idx) => {
              const cx = cell.col * dx + (cell.row % 2 === 1 ? dx / 2 : 0) + 18;
              const cy = cell.row * dy + 22;
              const strokeColor = cell.tone === "root" ? "#805B43" : "#66866A";
              const op = cell.opacity ?? 0.32;

              return (
                <g key={idx}>
                  <path
                    d={hexPath(cx, cy, r - 0.6)}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth="0.9"
                    strokeOpacity={op}
                    strokeLinejoin="round"
                  />
                  {cell.ring === "inner" && (
                    <path
                      d={hexPath(cx, cy, r * 0.45)}
                      fill="none"
                      stroke={strokeColor}
                      strokeWidth="0.7"
                      strokeOpacity={op * 0.78}
                      strokeLinejoin="round"
                    />
                  )}
                  {cell.ring === "double" && (
                    <path
                      d={hexPath(cx, cy, r * 0.74)}
                      fill="none"
                      stroke="#3E6248"
                      strokeWidth="0.7"
                      strokeOpacity={op * 0.8}
                      strokeLinejoin="round"
                    />
                  )}
                </g>
              );
            })}

            {SATELLITE_HEXES.map((sat, idx) => (
              <g key={`sat-${idx}`}>
                <path
                  d={hexPath(sat.x, sat.y, sat.r)}
                  fill="none"
                  stroke="#66866A"
                  strokeWidth="0.75"
                  strokeOpacity={sat.opacity}
                  strokeLinejoin="round"
                />
                {sat.double && (
                  <path
                    d={hexPath(sat.x, sat.y, sat.r * 0.65)}
                    fill="none"
                    stroke="#805B43"
                    strokeWidth="0.65"
                    strokeOpacity={sat.opacity * 0.85}
                    strokeLinejoin="round"
                  />
                )}
              </g>
            ))}
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#cambium-honeycomb-clusters)" />
      </svg>
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_55%_48%,transparent_55%,#F2EBDD_100%)] dark:bg-[radial-gradient(circle_at_55%_48%,transparent_55%,#131C15_100%)]" />
    </div>
  );
}

type NavTab = "Dashboard" | "Discover" | "Opportunities" | "Graph";
type TourStepId = "nav-discover" | "nav-opportunities" | "nav-graph" | "pin-citation" | "nav-dashboard";

const DASHBOARD_TOUR: Array<{ id: TourStepId; label: string }> = [
  { id: "nav-discover", label: "Discover" },
  { id: "nav-opportunities", label: "Grants" },
  { id: "nav-graph", label: "Graph" },
  { id: "pin-citation", label: "Pin Source" },
  { id: "nav-dashboard", label: "Dashboard" },
];

function DashboardCutoutShowcase() {
  const [stepIdx, setStepIdx] = useState(0);
  const [clicking, setClicking] = useState(false);
  const [paused, setPaused] = useState(false);
  const [pinnedCitation, setPinnedCitation] = useState(false);
  const [activeNav, setActiveNav] = useState<NavTab>("Discover");
  const [reducedMotion, setReducedMotion] = useState(false);
  const [pointerPos, setPointerPos] = useState<{ x: number; y: number } | null>(null);

  const stageRef = useRef<HTMLDivElement>(null);
  const targetRefs = useRef<Partial<Record<TourStepId, HTMLElement | null>>>({});

  const updatePointerToTarget = useCallback((id: TourStepId) => {
    const stage = stageRef.current;
    const el = targetRefs.current[id];
    if (!stage || !el) return;
    const stageRect = stage.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    setPointerPos({
      x: Math.round(elRect.left - stageRect.left + elRect.width * 0.78),
      y: Math.round(elRect.top - stageRect.top + elRect.height * 0.58),
    });
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    const current = DASHBOARD_TOUR[stepIdx];
    updatePointerToTarget(current.id);
    const onResize = () => updatePointerToTarget(current.id);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [stepIdx, updatePointerToTarget]);

  useEffect(() => {
    if (paused || reducedMotion) return;

    const current = DASHBOARD_TOUR[stepIdx];
    const tClick = window.setTimeout(() => {
      setClicking(true);
      if (current.id === "nav-dashboard") setActiveNav("Dashboard");
      if (current.id === "nav-discover") setActiveNav("Discover");
      if (current.id === "nav-opportunities") setActiveNav("Opportunities");
      if (current.id === "nav-graph") setActiveNav("Graph");
      if (current.id === "pin-citation") setPinnedCitation((prev) => !prev);
    }, 650);

    const tRelease = window.setTimeout(() => setClicking(false), 1100);
    const tNext = window.setTimeout(() => {
      setStepIdx((prev) => (prev + 1) % DASHBOARD_TOUR.length);
    }, 2500);

    return () => {
      window.clearTimeout(tClick);
      window.clearTimeout(tRelease);
      window.clearTimeout(tNext);
    };
  }, [paused, reducedMotion, stepIdx]);

  const activeTarget = DASHBOARD_TOUR[stepIdx];

  return (
    <div className="flex flex-col justify-center gap-6 w-full max-w-[610px] mx-auto relative z-10">
      {/* Concise Editorial Header */}
      <div className="space-y-2 max-w-[520px]">
        <h2 className="text-3xl lg:text-[34px] text-[#202920] dark:text-[#EDEAE2] font-serif font-normal leading-[1.14] tracking-[-0.02em] m-0">
          Smooth access,{" "}
          <em className="italic text-[#3E6248] dark:text-[#4ADE80] font-serif">
            scholarly control
          </em>
          .
        </h2>
        <p className="text-[14.5px] text-[#62685E] dark:text-[#A3B899] font-sans leading-relaxed m-0">
          One unified workspace for OpenAlex literature discovery, grounded RAG citations, and active grant pipelines.
        </p>
      </div>

      {/* Layered Dashboard Cutout Stage (hover pauses auto-pointer so user can click freely) */}
      <div
        ref={stageRef}
        className="relative pb-12 pt-3"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
      >
        {/* Floating Top-Right Collaborator / Identity Pill (Cutout Layer 2) */}
        <div className="relative z-20 ml-auto mb-[-16px] mr-4 w-fit flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#0E140F] border border-[#E4DCCB] dark:border-[#233327] shadow-[0_10px_30px_rgba(32,41,32,0.10)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.45)]">
          <div className="flex -space-x-2" aria-hidden="true">
            {[
              { initials: "SI", bg: "bg-[#3E6248] text-[#FAF7F0]" },
              { initials: "AP", bg: "bg-[#805B43] text-[#FAF7F0]" },
              { initials: "MK", bg: "bg-[#DCE6D7] text-[#202920] dark:bg-[#233327] dark:text-[#EDEAE2]" },
            ].map((member) => (
              <span
                key={member.initials}
                className={`w-6 h-6 rounded-full text-[10px] font-mono font-semibold flex items-center justify-center ring-2 ring-white dark:ring-[#0E140F] ${member.bg}`}
              >
                {member.initials}
              </span>
            ))}
          </div>
          <div className="text-[11px] font-mono text-[#202920] dark:text-[#EDEAE2] whitespace-nowrap">
            ORCID 2.0 · <span className="text-[#3E6248] dark:text-[#4ADE80] font-semibold">SAML Ready</span>
          </div>
        </div>

        {/* Back Layer: Main Cambium Workspace Frame */}
        <div className="relative z-10 rounded-2xl border border-[#E4DCCB] dark:border-[#233327] bg-[#FAF7F0] dark:bg-[#0E140F] shadow-[0_22px_54px_rgba(32,41,32,0.10)] dark:shadow-[0_24px_60px_rgba(0,0,0,0.5)] overflow-hidden">
          {/* Top Bar */}
          <div className="flex items-center justify-between gap-3 px-4 py-2.5 bg-white/95 dark:bg-[#131C15] border-b border-[#E4DCCB] dark:border-[#233327]">
            <div className="flex items-center gap-1.5 shrink-0" aria-hidden="true">
              <span className="w-2.5 h-2.5 rounded-full bg-[#B33D35]/65" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#8A5A12]/65" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#3E6248]/75" />
            </div>
            <div className="flex-1 max-w-[270px] flex items-center gap-2 px-3 py-1 rounded-lg border border-[#E4DCCB] dark:border-[#233327] bg-[#FAF7F0] dark:bg-[#0E140F] text-[11px] font-sans text-[#62685E] dark:text-[#A3B899]">
              <Search size={12} className="shrink-0" aria-hidden="true" />
              <span className="truncate whitespace-nowrap">Search 250M+ papers &amp; grants…</span>
            </div>
            <span className="hidden sm:inline-flex whitespace-nowrap shrink-0 text-[10px] font-mono px-2 py-0.5 rounded bg-[#DCE6D7]/70 dark:bg-[#1F2E23] text-[#3E6248] dark:text-[#4ADE80]">
              LIVE INDEX
            </span>
          </div>

          {/* Workspace Interior: Left Mini-Rail + Distinct Route Views */}
          <div className="grid grid-cols-[136px_1fr] min-h-[258px]">
            {/* Mini Sidebar Rail */}
            <div className="border-r border-[#E4DCCB] dark:border-[#233327] bg-[#F2EBDD]/55 dark:bg-[#131C15]/70 p-2.5 space-y-1.5">
              {(
                [
                  { label: "Dashboard", Icon: LayoutDashboard, refId: "nav-dashboard" },
                  { label: "Discover", Icon: Compass, refId: "nav-discover" },
                  { label: "Opportunities", Icon: FolderGit2, refId: "nav-opportunities" },
                  { label: "Graph", Icon: Network, refId: "nav-graph" },
                ] as const
              ).map(({ label, Icon, refId }) => {
                const isSelected = activeNav === label;
                return (
                  <button
                    key={label}
                    ref={(el) => {
                      targetRefs.current[refId] = el;
                    }}
                    type="button"
                    onClick={() => setActiveNav(label)}
                    className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      isSelected
                        ? "bg-[#3E6248] text-[#FAF7F0] dark:bg-[#4ADE80] dark:text-[#0E140F]"
                        : "text-[#62685E] dark:text-[#A3B899] hover:bg-[#FAF7F0] dark:hover:bg-[#18231B]"
                    }`}
                  >
                    <Icon size={12} className="shrink-0" aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            {/* Distinct Content per Selected View */}
            <div className="p-4 space-y-2.5 bg-[#FAF7F0] dark:bg-[#0E140F]">
              {activeNav === "Dashboard" && (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-[#62685E] dark:text-[#A3B899]">
                      Scholarly Overview
                    </span>
                    <span className="text-[10px] font-mono text-[#3E6248] dark:text-[#4ADE80] whitespace-nowrap">
                      ORCID Synced
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="p-3 rounded-xl border border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#131C15]">
                      <p className="text-[10px] font-mono uppercase text-[#62685E] dark:text-[#A3B899]">Saved Grants</p>
                      <p className="text-lg font-serif text-[#202920] dark:text-[#EDEAE2] mt-0.5">4 Active</p>
                    </div>
                    <div className="p-3 rounded-xl border border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#131C15]">
                      <p className="text-[10px] font-mono uppercase text-[#62685E] dark:text-[#A3B899]">Workspaces</p>
                      <p className="text-lg font-serif text-[#202920] dark:text-[#EDEAE2] mt-0.5">2 Shared</p>
                    </div>
                  </div>
                  <div className="p-3 rounded-xl border border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#131C15]">
                    <p className="text-xs font-semibold text-[#202920] dark:text-[#EDEAE2]">
                      Weekly Literature Digest Ready
                    </p>
                    <p className="text-[11px] text-[#62685E] dark:text-[#A3B899] mt-0.5">
                      3 new OpenAlex matches in Computational Biology
                    </p>
                  </div>
                </>
              )}

              {activeNav === "Discover" && (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-[#62685E] dark:text-[#A3B899]">
                      Discover · Semantic Index
                    </span>
                    <span className="text-[10px] font-mono text-[#3E6248] dark:text-[#4ADE80] whitespace-nowrap">
                      OpenAlex · Europe PMC
                    </span>
                  </div>
                  <div className="p-3 rounded-xl border border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#131C15] space-y-1">
                    <p className="text-[11px] font-mono text-[#805B43] dark:text-[#D4B483]">
                      Nature Computational Science · 2026
                    </p>
                    <p className="text-xs font-semibold text-[#202920] dark:text-[#EDEAE2]">
                      Geometric Graph Neural Networks for Molecular Modeling
                    </p>
                  </div>
                  <div className="p-3 rounded-xl border border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#131C15] space-y-1">
                    <p className="text-[11px] font-mono text-[#3E6248] dark:text-[#4ADE80]">
                      Europe PMC · Open Access Preprint
                    </p>
                    <p className="text-xs font-semibold text-[#202920] dark:text-[#EDEAE2]">
                      Cross-Modal Spatial Transcriptomics Benchmarks
                    </p>
                  </div>
                </>
              )}

              {activeNav === "Opportunities" && (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-[#62685E] dark:text-[#A3B899]">
                      Funding &amp; CFP Pipeline
                    </span>
                    <span className="text-[10px] font-mono text-[#3E6248] dark:text-[#4ADE80] whitespace-nowrap">
                      NSF · NIH · ERC
                    </span>
                  </div>
                  <div className="p-3 rounded-xl border border-[#3E6248]/40 dark:border-[#4ADE80]/40 bg-[#DCE6D7]/30 dark:bg-[#1F2E23]/60 flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-[#202920] dark:text-[#EDEAE2]">
                        NSF SaTC Interdisciplinary Track
                      </p>
                      <p className="text-[11px] font-mono text-[#62685E] dark:text-[#A3B899]">
                        Deadline Tracked · Preparing
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-[#3E6248] text-[#FAF7F0] dark:bg-[#4ADE80] dark:text-[#0E140F] whitespace-nowrap shrink-0">
                      Active
                    </span>
                  </div>
                  <div className="p-3 rounded-xl border border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#131C15] flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-[#202920] dark:text-[#EDEAE2]">
                        NIH R01 Translational Biomarkers
                      </p>
                      <p className="text-[11px] font-mono text-[#62685E] dark:text-[#A3B899]">
                        Saved · Reviewing Eligibility
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-[#F2EBDD] dark:bg-[#18231B] text-[#62685E] dark:text-[#A3B899] whitespace-nowrap shrink-0">
                      Saved
                    </span>
                  </div>
                </>
              )}

              {activeNav === "Graph" && (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-[#62685E] dark:text-[#A3B899]">
                      Constellation Citation Graph
                    </span>
                    <span className="text-[10px] font-mono text-[#3E6248] dark:text-[#4ADE80] whitespace-nowrap">
                      2-Hop Lineage
                    </span>
                  </div>
                  <div className="p-3 rounded-xl border border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#131C15] space-y-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#202920] dark:text-[#EDEAE2]">
                      <GitBranch size={13} className="text-[#3E6248] dark:text-[#4ADE80]" />
                      <span>Co-Citation &amp; Ancestor Map</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-[10px] font-mono text-center">
                      <div className="p-2 rounded bg-[#F2EBDD]/80 dark:bg-[#18231B] text-[#202920] dark:text-[#EDEAE2]">
                        14 Ancestors
                      </div>
                      <div className="p-2 rounded bg-[#DCE6D7]/80 dark:bg-[#1F2E23] text-[#3E6248] dark:text-[#4ADE80]">
                        9 Co-Authors
                      </div>
                      <div className="p-2 rounded bg-[#F2EBDD]/80 dark:bg-[#18231B] text-[#202920] dark:text-[#EDEAE2]">
                        APA / BibTeX
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Floating Cutout Layer 1 (Foreground Card overlapping bottom-right cleanly without clipping) */}
        <div className="relative z-20 mt-[-46px] ml-auto mr-3 w-[90%] sm:w-[356px] rounded-xl border border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#131C15] p-3.5 shadow-[0_18px_40px_rgba(32,41,32,0.16)] dark:shadow-[0_18px_40px_rgba(0,0,0,0.55)] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold text-[#202920] dark:text-[#EDEAE2] whitespace-nowrap">
              <Sparkles size={12} className="text-[#3E6248] dark:text-[#4ADE80] shrink-0" aria-hidden="true" />
              <span>Grounded RAG &amp; Citation Match</span>
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-[#DCE6D7] dark:bg-[#1F2E23] text-[#3E6248] dark:text-[#4ADE80] whitespace-nowrap shrink-0">
              DOI Verified
            </span>
          </div>
          <p className="text-[11px] font-mono text-[#62685E] dark:text-[#A3B899] whitespace-nowrap">
            doi:10.1038/s43588-026 · BibTeX Ready
          </p>
          <div className="flex items-center justify-between pt-1">
            <span className="text-[11px] text-[#62685E] dark:text-[#A3B899] whitespace-nowrap">
              4 Scholarly Auditor Modes
            </span>
            <button
              ref={(el) => {
                targetRefs.current["pin-citation"] = el;
              }}
              type="button"
              onClick={() => setPinnedCitation((prev) => !prev)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                pinnedCitation
                  ? "bg-[#3E6248] text-[#FAF7F0] dark:bg-[#4ADE80] dark:text-[#0E140F]"
                  : "bg-[#F2EBDD] dark:bg-[#18231B] text-[#202920] dark:text-[#EDEAE2] border border-[#E4DCCB] dark:border-[#233327]"
              }`}
            >
              {pinnedCitation ? <BookmarkCheck size={12} /> : <BookmarkPlus size={12} />}
              <span>{pinnedCitation ? "Pinned" : "Pin Source"}</span>
            </button>
          </div>
        </div>

        {/* Auto-Clicking Guided Pointer (Pixel-exact DOM coordinates measured via ref) */}
        {!paused && !reducedMotion && pointerPos && (
          <m.div
            aria-hidden="true"
            className="pointer-events-none absolute z-30 left-0 top-0"
            animate={{
              x: pointerPos.x,
              y: pointerPos.y,
              scale: clicking ? 0.88 : 1,
            }}
            transition={{ type: "spring", stiffness: 210, damping: 24 }}
          >
            <div className="relative flex items-start gap-1">
              {clicking && (
                <m.span
                  initial={{ scale: 0.7, opacity: 0.85 }}
                  animate={{ scale: 1.9, opacity: 0 }}
                  transition={{ duration: 0.45 }}
                  className="absolute -left-2 -top-2 w-7 h-7 rounded-full border-2 border-[#3E6248] dark:border-[#4ADE80]"
                />
              )}
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                className="drop-shadow-md"
              >
                <path
                  d="M4 3L19 10.5L12.5 13L10 19.5L4 3Z"
                  fill="#3E6248"
                  stroke="#FAF7F0"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                />
              </svg>
              <span className="mt-4 px-2 py-0.5 rounded-full text-[10px] font-mono font-medium bg-[#202920] text-[#FAF7F0] dark:bg-[#4ADE80] dark:text-[#0E140F] shadow-md whitespace-nowrap">
                {activeTarget.label}
              </span>
            </div>
          </m.div>
        )}
      </div>
    </div>
  );
}

function PillNetworkGraph() {
  return (
    <div className="relative w-full h-[260px]" aria-hidden="true">
      <svg className="absolute inset-0 w-full h-full pointer-events-none z-0">
        {EDGES.map(([a, b], i) => {
          const na = NODES[a];
          const nb = NODES[b];
          return (
            <line
              key={i}
              x1={na.x}
              y1={na.y}
              x2={nb.x}
              y2={nb.y}
              stroke="#66866A"
              strokeOpacity="0.45"
              strokeWidth="1.5"
              strokeDasharray="4 4"
            />
          );
        })}
      </svg>

      {NODES.map((node) => (
        <div
          key={node.label}
          className="absolute z-10 select-none cursor-default transition-transform duration-200 hover:scale-105"
          style={{ left: node.x, top: node.y, transform: "translate(-50%,-50%)" }}
        >
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-sans font-medium whitespace-nowrap bg-[#FAF7F0] dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327] text-[#202920] dark:text-[#EDEAE2] shadow-[0_2px_8px_rgba(32,41,32,0.08)] hover:border-[#66866A] dark:hover:border-[#4ADE80] transition-all">
            <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: node.dot }} />
            {node.label}
          </div>
        </div>
      ))}
    </div>
  );
}

function CommunityNetworkShowcase() {
  return (
    <div className="flex flex-col justify-center gap-6 w-full max-w-[540px] mx-auto relative z-10">
      <div>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono uppercase tracking-wider bg-[#DCE6D7]/80 dark:bg-[#1F2E23] text-[#3E6248] dark:text-[#4ADE80] border border-[#3E6248]/20 dark:border-[#4ADE80]/25 mb-3">
          <Network size={12} aria-hidden="true" />
          <span>Connected Research Ecosystem</span>
        </span>
        <p className="text-3xl lg:text-4xl text-[#202920] dark:text-[#EDEAE2] mb-3 font-serif font-normal leading-[1.14] tracking-[-0.02em]">
          Research begins with a{" "}
          <em className="italic text-[#3E6248] dark:text-[#4ADE80] font-serif">connection</em>.
        </p>
        <p className="text-[15px] text-[#62685E] dark:text-[#A3B899] font-sans leading-relaxed">
          Link your ORCID record, GitHub repositories, and institutional affiliation to organize literature, track grants, and collaborate securely.
        </p>
      </div>

      <PillNetworkGraph />

      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E4DCCB] dark:border-[#233327]">
        {["OpenAlex", "Europe PMC", "Crossref", "ORCID 2.0", "InCommon SAML"].map((source) => (
          <span
            key={source}
            className="px-2.5 py-1 rounded-md text-[11px] font-mono bg-[#FAF7F0] dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327] text-[#62685E] dark:text-[#A3B899]"
          >
            {source}
          </span>
        ))}
      </div>
    </div>
  );
}

function RecoveryTrustShowcase({ pathname }: { pathname: string }) {
  const activeStep = pathname.startsWith("/reset-password")
    ? 3
    : pathname.startsWith("/verify-otp")
      ? 2
      : 1;

  const steps = [
    { num: 1, title: "Identify Account", desc: "Enter your registered scholar or institutional email.", Icon: KeyRound },
    { num: 2, title: "6-Digit OTP Verification", desc: "Confirm ownership with a single-use 10-minute code.", Icon: ShieldCheck },
    { num: 3, title: "Rotate Password & Sessions", desc: "Set a new password and revoke all prior active sessions.", Icon: Lock },
  ];

  return (
    <div className="flex flex-col justify-center gap-6 w-full max-w-[520px] mx-auto relative z-10">
      <div>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono uppercase tracking-wider bg-[#DCE6D7]/80 dark:bg-[#1F2E23] text-[#3E6248] dark:text-[#4ADE80] border border-[#3E6248]/20 dark:border-[#4ADE80]/25 mb-3">
          <ShieldCheck size={12} aria-hidden="true" />
          <span>Zero-Trust Account Recovery</span>
        </span>
        <p className="text-3xl lg:text-4xl text-[#202920] dark:text-[#EDEAE2] mb-3 font-serif font-normal leading-[1.15]">
          Verified recovery with{" "}
          <em className="italic text-[#3E6248] dark:text-[#4ADE80] font-serif">session revocation</em>.
        </p>
        <p className="text-[15px] text-[#62685E] dark:text-[#A3B899] leading-relaxed">
          Every password reset issues a SHA-256 hashed verification code and automatically invalidates existing refresh tokens.
        </p>
      </div>

      <div className="space-y-3">
        {steps.map(({ num, title, desc, Icon }) => {
          const isCurrent = activeStep === num;
          const isComplete = activeStep > num;
          return (
            <div
              key={num}
              className={`flex items-start gap-3.5 p-4 rounded-xl border transition-colors ${
                isCurrent
                  ? "bg-[#FAF7F0] dark:bg-[#0E140F] border-[#3E6248] dark:border-[#4ADE80] shadow-xs"
                  : "bg-[#FAF7F0]/60 dark:bg-[#18231B]/60 border-[#E4DCCB] dark:border-[#233327]"
              }`}
            >
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-xs font-mono font-bold ${
                  isComplete || isCurrent
                    ? "bg-[#3E6248] text-[#FAF7F0] dark:bg-[#4ADE80] dark:text-[#0E140F]"
                    : "bg-[#E4DCCB]/70 dark:bg-[#233327] text-[#62685E] dark:text-[#A3B899]"
                }`}
              >
                {isComplete ? <CheckCircle2 size={15} /> : <Icon size={15} />}
              </div>
              <div>
                <p className="text-sm font-semibold text-[#202920] dark:text-[#EDEAE2]">
                  {num}. {title}
                </p>
                <p className="text-xs text-[#62685E] dark:text-[#A3B899] mt-0.5">{desc}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function AuthShowcasePanel() {
  const pathname = usePathname() || "/sign-in";

  return (
    <>
      <GeometricBackdropGrid />
      {pathname.startsWith("/forgot-password") ||
      pathname.startsWith("/verify-otp") ||
      pathname.startsWith("/reset-password") ? (
        <RecoveryTrustShowcase pathname={pathname} />
      ) : pathname.startsWith("/sign-up") ? (
        <CommunityNetworkShowcase />
      ) : (
        <DashboardCutoutShowcase />
      )}
    </>
  );
}
