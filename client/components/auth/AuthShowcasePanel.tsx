"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  CheckCircle2,
  Compass,
  GitBranch,
  KeyRound,
  Lock,
  Network,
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

type PreviewTab = "discovery" | "graph" | "grants";

function ProductPreviewShowcase() {
  const [activeTab, setActiveTab] = useState<PreviewTab>("discovery");

  return (
    <div className="flex flex-col justify-center gap-6 w-full max-w-[540px] mx-auto relative z-10">
      <div className="space-y-3">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono uppercase tracking-wider bg-[#DCE6D7]/80 dark:bg-[#1F2E23] text-[#3E6248] dark:text-[#4ADE80] border border-[#3E6248]/20 dark:border-[#4ADE80]/25">
          <Sparkles size={12} aria-hidden="true" />
          <span>Cambium Workspace Preview</span>
        </span>
        <p className="text-3xl lg:text-4xl text-[#202920] dark:text-[#EDEAE2] font-serif font-normal leading-[1.15] tracking-[-0.02em]">
          One desk for{" "}
          <em className="italic text-[#3E6248] dark:text-[#4ADE80] font-serif">
            discovery, citations,
          </em>{" "}
          and grants.
        </p>
        <p className="text-[15px] text-[#62685E] dark:text-[#A3B899] font-sans leading-relaxed">
          Resume saved funding opportunities, grounded RAG literature synthesis, and collaborative workspaces right where you left off.
        </p>
      </div>

      {/* Interactive Workspace Frame */}
      <div className="rounded-xl border border-[#E4DCCB] dark:border-[#233327] bg-[#FAF7F0] dark:bg-[#0E140F] shadow-[0_18px_48px_rgba(32,41,32,0.08)] dark:shadow-[0_18px_48px_rgba(0,0,0,0.35)] overflow-hidden">
        {/* Window Chrome + Preview Tabs */}
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 bg-[#F2EBDD]/80 dark:bg-[#18231B] border-b border-[#E4DCCB] dark:border-[#233327]">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="w-2.5 h-2.5 rounded-full bg-[#B33D35]/60" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#8A5A12]/60" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#3E6248]/70" />
          </div>
          <div className="flex items-center gap-1" role="tablist" aria-label="Workspace preview modes">
            {(
              [
                { id: "discovery", label: "Discovery", Icon: Compass },
                { id: "graph", label: "Citations", Icon: Network },
                { id: "grants", label: "Grants", Icon: BookOpen },
              ] as const
            ).map(({ id, label, Icon }) => {
              const selected = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-mono transition-colors cursor-pointer ${
                    selected
                      ? "bg-[#3E6248] text-[#FAF7F0] dark:bg-[#4ADE80] dark:text-[#0E140F] font-semibold"
                      : "text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2]"
                  }`}
                >
                  <Icon size={12} aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Preview Body */}
        <div className="p-5 space-y-3 min-h-[210px]">
          {activeTab === "discovery" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-[11px] font-mono text-[#62685E] dark:text-[#A3B899]">
                <span>OPENALEX + EUROPE PMC · LIVE INDEX</span>
                <span className="text-[#3E6248] dark:text-[#4ADE80]">DOI VERIFIED</span>
              </div>
              <div className="p-3.5 rounded-lg border border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#131C15] space-y-1.5">
                <p className="text-xs font-mono text-[#805B43] dark:text-[#D4B483]">
                  Nature Computational Science · Preprint &amp; Primary Source
                </p>
                <p className="text-sm font-semibold text-[#202920] dark:text-[#EDEAE2]">
                  Geometric Graph Neural Networks for Cross-Scale Molecular Modeling
                </p>
                <p className="text-xs text-[#62685E] dark:text-[#A3B899]">
                  Grounded summary with direct BibTeX / APA export and workspace pin.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-3 rounded-lg border border-[#E4DCCB] dark:border-[#233327] bg-[#F2EBDD]/50 dark:bg-[#18231B]">
                  <p className="text-[10px] font-mono uppercase text-[#62685E] dark:text-[#A3B899]">Identity Sync</p>
                  <p className="text-xs font-medium text-[#202920] dark:text-[#EDEAE2] mt-0.5">ORCID &amp; GitHub Linked</p>
                </div>
                <div className="p-3 rounded-lg border border-[#E4DCCB] dark:border-[#233327] bg-[#F2EBDD]/50 dark:bg-[#18231B]">
                  <p className="text-[10px] font-mono uppercase text-[#62685E] dark:text-[#A3B899]">RAG Copilot</p>
                  <p className="text-xs font-medium text-[#202920] dark:text-[#EDEAE2] mt-0.5">4 Scholarly Auditor Modes</p>
                </div>
              </div>
            </div>
          )}

          {activeTab === "graph" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-[11px] font-mono text-[#62685E] dark:text-[#A3B899]">
                <span>CONSTELLATION CITATION GRAPH</span>
                <span className="text-[#3E6248] dark:text-[#4ADE80]">RELATIONAL TRACE</span>
              </div>
              <div className="rounded-lg border border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#131C15] p-3">
                <div className="flex items-center gap-2 text-xs font-medium text-[#202920] dark:text-[#EDEAE2] mb-2">
                  <GitBranch size={14} className="text-[#3E6248] dark:text-[#4ADE80]" />
                  <span>Connected Literature &amp; Co-Author Lineage</span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-[11px] font-mono">
                  <div className="p-2 rounded bg-[#F2EBDD]/70 dark:bg-[#18231B] text-[#202920] dark:text-[#EDEAE2]">
                    Primary DOI
                  </div>
                  <div className="p-2 rounded bg-[#DCE6D7]/70 dark:bg-[#1F2E23] text-[#3E6248] dark:text-[#4ADE80]">
                    2-Hop Citations
                  </div>
                  <div className="p-2 rounded bg-[#F2EBDD]/70 dark:bg-[#18231B] text-[#202920] dark:text-[#EDEAE2]">
                    BibTeX / IEEE
                  </div>
                </div>
              </div>
              <p className="text-xs text-[#62685E] dark:text-[#A3B899]">
                Inspect ancestor works, co-citation clusters, and export verified references in one click.
              </p>
            </div>
          )}

          {activeTab === "grants" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-[11px] font-mono text-[#62685E] dark:text-[#A3B899]">
                <span>OPPORTUNITY PIPELINE</span>
                <span className="text-[#3E6248] dark:text-[#4ADE80]">NSF · NIH · ERC</span>
              </div>
              <div className="space-y-2">
                {[
                  { title: "NSF SaTC Interdisciplinary Track", stage: "Preparing", badge: "Deadline Tracked" },
                  { title: "NIH R01 Translational Biomarkers", stage: "Reviewing", badge: "Saved to Workspace" },
                ].map((item) => (
                  <div
                    key={item.title}
                    className="flex items-center justify-between p-3 rounded-lg border border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#131C15]"
                  >
                    <div>
                      <p className="text-xs font-semibold text-[#202920] dark:text-[#EDEAE2]">{item.title}</p>
                      <p className="text-[11px] font-mono text-[#62685E] dark:text-[#A3B899]">{item.badge}</p>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-[#DCE6D7] dark:bg-[#1F2E23] text-[#3E6248] dark:text-[#4ADE80]">
                      {item.stage}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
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

  if (
    pathname.startsWith("/forgot-password") ||
    pathname.startsWith("/verify-otp") ||
    pathname.startsWith("/reset-password")
  ) {
    return <RecoveryTrustShowcase pathname={pathname} />;
  }

  if (pathname.startsWith("/sign-up")) {
    return <CommunityNetworkShowcase />;
  }

  return <ProductPreviewShowcase />;
}
