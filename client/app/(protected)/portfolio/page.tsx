"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Share2,
  ExternalLink,
  Check,
  Copy,
  Download,
  Mail,
  Users,
  BookOpen,
  ArrowRight,
  Calendar,
  ShieldCheck,
  Pencil,
  Compass,
} from "lucide-react";
import { EvidenceBasedContributions } from "@/components/portfolio/EvidenceBasedContributions";
import { UserAvatar, getInitials } from "@/components/ui/user-avatar";
import type { ContributionSummaryResponse } from "@/lib/api";
import { useAccessibleModal } from "@/components/ui/useAccessibleModal";
import { useAuthStore } from "@/lib/store/useAuthStore";

function SectionHeading({
  children,
  action,
}: {
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between mb-4">
      <h2 className="text-[11px] font-bold tracking-[0.14em] uppercase text-[#62685E] font-mono dark:text-[#A3B899]">
        {children}
      </h2>
      {action}
    </div>
  );
}

function downloadPortfolioBlob(filename: string, content: string, mimeType: string) {
  if (typeof window === "undefined") return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function ShareModal({
  onClose,
  summaryState,
}: {
  onClose: () => void;
  summaryState: ContributionSummaryResponse | null;
}) {
  const user = useAuthStore((s) => s.user);
  const scholarName = user?.fullName || user?.name || user?.username || "Scholar Profile";
  const scholarAffiliation = user?.institution || "Independent Researcher";
  const scholarOrcid = user?.orcid || user?.orcidId || "";
  const modalRef = useAccessibleModal<HTMLDivElement>(true, onClose);
  const [copied, setCopied] = useState(false);
  const [downloaded, setDownloaded] = useState(false);

  function handleCopy() {
    setCopied(true);
    navigator.clipboard?.writeText(window.location.href);
    setTimeout(() => setCopied(false), 2000);
  }

  function handleDownloadDossier() {
    downloadPortfolioBlob(
      "cambium_research_dossier.json",
      JSON.stringify(
        {
          scholar: scholarName,
          affiliation: scholarAffiliation,
          orcid: scholarOrcid || null,
          exportedAt: new Date().toISOString(),
          summary: summaryState,
        },
        null,
        2,
      ),
      "application/json",
    );
    setDownloaded(true);
    setTimeout(() => setDownloaded(false), 2400);
  }

  return (
    <div
      ref={modalRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#202920]/40 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl border border-[#E4DCCB] p-7 w-full max-w-[440px] shadow-2xl dark:bg-[#151F17] dark:border-[#28382C]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-2">
          <h2 id="share-title" className="font-serif text-xl font-normal text-[#202920] dark:text-[#EDEAE2]">
            Share Research Portfolio
          </h2>
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#3E6248] bg-[#DCE6D7] border border-[#66866A]/30 px-2.5 py-0.5 rounded-full font-mono dark:bg-[#1F2E23] dark:text-[#4ADE80]">
            Portfolio
          </span>
        </div>
        <p className="text-xs text-[#62685E] mb-5 leading-relaxed font-sans dark:text-[#A3B899]">
          Share your academic identity and attributable research activity with collaborators and funding bodies.
        </p>

        <div className="bg-[#FAF7F0] border border-[#E4DCCB] rounded-xl p-4 mb-4 dark:bg-[#18231B] dark:border-[#28382C]">
          <div className="font-serif text-base font-semibold text-[#202920] leading-tight dark:text-[#EDEAE2]">
            {scholarName}
          </div>
          <div className="text-xs text-[#62685E] mt-0.5 font-sans dark:text-[#A3B899]">
            {user?.role || "Researcher"}
          </div>
          <div className="text-[11px] text-[#62685E] mt-0.5 font-sans dark:text-[#A3B899]">
            {scholarAffiliation}
          </div>
        </div>

        <div className="space-y-2.5 mb-5">
          <button
            type="button"
            onClick={handleCopy}
            className={`w-full flex items-center justify-between px-4 py-2.5 text-xs font-semibold rounded-xl border transition-all cursor-pointer ${
              copied
                ? "bg-[#DCE6D7] border-[#66866A] text-[#3E6248]"
                : "border-[#E4DCCB] text-[#202920] hover:bg-[#FAF7F0] dark:border-[#28382C] dark:text-[#EDEAE2]"
            }`}
          >
            <span>{copied ? "Link copied to clipboard!" : "Copy portfolio link"}</span>
            {copied ? (
              <Check size={14} className="text-[#3E6248] dark:text-[#4ADE80]" />
            ) : (
              <Copy size={14} className="text-[#62685E] dark:text-[#A3B899]" />
            )}
          </button>
          <button
            type="button"
            onClick={handleDownloadDossier}
            className="w-full flex items-center justify-between px-4 py-2.5 text-xs font-semibold border border-[#E4DCCB] rounded-xl text-[#202920] hover:bg-[#FAF7F0] transition-all cursor-pointer dark:border-[#28382C] dark:text-[#EDEAE2]"
          >
            <span>{downloaded ? "Research Dossier Exported ✓" : "Download Research Dossier (JSON)"}</span>
            {downloaded ? (
              <Check size={14} className="text-[#3E6248] dark:text-[#4ADE80]" />
            ) : (
              <Download size={14} className="text-[#62685E] dark:text-[#A3B899]" />
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full text-center text-xs font-medium text-[#62685E] hover:text-[#202920] transition-colors cursor-pointer py-1 dark:text-[#A3B899]"
        >
          Close
        </button>
      </div>
    </div>
  );
}

export default function ResearchPortfolioPage() {
  const user = useAuthStore((s) => s.user);
  const portfolioName = user?.fullName || user?.name || user?.username || "Scholar Profile";
  const portfolioOrcid = user?.orcid || user?.orcidId || "";
  const portfolioInstitution = user?.institution || "";
  const portfolioHeadline = user?.headline || "";
  const portfolioBio = user?.bio || "";
  const portfolioLab = user?.researchLab || "";
  const portfolioDepartment = user?.department || "";
  const portfolioLocation = [user?.city, user?.country].filter(Boolean).join(", ");
  const portfolioSkills = Array.isArray(user?.skills) ? user.skills : [];
  const portfolioGoals = Array.isArray(user?.researchGoals) ? user.researchGoals : [];
  const portfolioLinks = user?.links && typeof user.links === "object" ? user.links : {};

  const portfolioTopics = useMemo(() => {
    const raw = user?.researchInterests || user?.interests || [];
    return raw
      .map((item) => (typeof item === "string" ? item : item?.name))
      .filter((item): item is string => Boolean(item && item.trim()));
  }, [user?.researchInterests, user?.interests]);

  const [shareOpen, setShareOpen] = useState(false);
  const [summaryState, setSummaryState] = useState<ContributionSummaryResponse | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const safeAuthorBibtex = portfolioName.replace(/[{}]/g, "");

  function handlePortfolioExport(option: string) {
    if (option === "Export Research CV (PDF)") {
      window.print();
      setExportNotice("Opened print dialog for Research CV PDF.");
    } else if (option === "Export Contribution Summary (CSV)") {
      const byType = summaryState?.byType || {};
      const rows = [
        "Category,Count",
        ...Object.entries(byType).map(([k, v]) => `"${k}",${v}`),
      ].join("\n");
      downloadPortfolioBlob("cambium_contributions_summary.csv", rows, "text/csv;charset=utf-8");
      setExportNotice("Exported contribution summary CSV.");
    } else if (option === "Download BibTeX Profile Entry") {
      const keyBase = safeAuthorBibtex.replace(/[^a-zA-Z0-9]/g, "") || "scholar";
      const bib = `@misc{${keyBase}Portfolio,\n  title={Research Portfolio: ${safeAuthorBibtex}},\n  author={${safeAuthorBibtex}},\n  year={${new Date().getFullYear()}}\n}`;
      downloadPortfolioBlob("cambium_profile.bib", bib, "application/x-bibtex");
      setExportNotice("Downloaded BibTeX profile entry (.bib).");
    } else {
      downloadPortfolioBlob(
        "cambium_portfolio_export.json",
        JSON.stringify(
          {
            scholar: portfolioName,
            institution: portfolioInstitution || null,
            orcid: portfolioOrcid || null,
            summary: summaryState,
            exportedAt: new Date().toISOString(),
          },
          null,
          2,
        ),
        "application/json",
      );
      setExportNotice("Exported portfolio data JSON.");
    }
    setTimeout(() => setExportNotice(null), 3000);
  }

  const completenessFields = [
    portfolioName && portfolioName !== "Scholar Profile" ? portfolioName : "",
    portfolioInstitution,
    portfolioOrcid,
    portfolioBio,
    portfolioTopics.length > 0 ? "ok" : "",
  ];
  const completenessPercent = Math.round(
    (completenessFields.filter(Boolean).length / completenessFields.length) * 100,
  );

  const distinctOutputs = summaryState?.metrics.distinctOutputs ?? 0;
  const totalMilestones = summaryState?.metrics.totalContributions ?? 0;
  const activeDays = summaryState?.metrics.activeDays ?? 0;
  const citationsValue =
    summaryState?.impact?.totalCitations !== undefined
      ? String(summaryState.impact.totalCitations)
      : "—";
  const hIndexValue =
    summaryState?.impact?.hIndex !== undefined ? String(summaryState.impact.hIndex) : "—";

  const outlinkEntries = Object.entries(portfolioLinks).filter(
    ([, val]) => typeof val === "string" && val.trim().length > 0,
  );

  return (
    <main
      className="flex-1 min-h-dvh overflow-y-auto bg-[#FAF7F0] dark:bg-[#0E140F] font-sans pb-24"
      tabIndex={-1}
    >
      <div className="max-w-[1180px] mx-auto px-6 sm:px-8 pt-6">
        {/* ── Top Breadcrumb Badge ── */}
        <div className="mb-4 flex items-center justify-between">
          <div className="inline-flex items-center gap-2 font-mono text-[11px] font-bold tracking-wider uppercase text-[#3E6248] dark:text-[#4ADE80]">
            <span className="w-2 h-2 rounded-full bg-[#66866A]" />
            Research Identity &amp; Portfolio
          </div>
          {portfolioOrcid ? (
            <a
              href={`https://orcid.org/${portfolioOrcid}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] font-mono text-[#3E6248] hover:underline hidden sm:inline-flex items-center gap-1.5 dark:text-[#4ADE80]"
              title="View ORCID registry profile"
            >
              <span className="w-3.5 h-3.5 rounded-sm bg-[#A6CE39] text-white flex items-center justify-center font-bold text-[8px]">
                iD
              </span>
              <span>ORCID: {portfolioOrcid}</span>
            </a>
          ) : (
            <Link
              href="/profile"
              className="text-[11px] font-mono text-[#62685E] hover:text-[#3E6248] hidden sm:inline-flex items-center gap-1.5 dark:text-[#A3B899] no-underline"
            >
              ORCID not linked
            </Link>
          )}
        </div>

        {/* ── Cover Banner & Profile Card ── */}
        <div className="bg-white border border-[#E4DCCB] rounded-3xl overflow-hidden shadow-2xs mb-8 dark:bg-[#151F17] dark:border-[#28382C]">
          <div className="h-40 sm:h-52 w-full relative overflow-hidden bg-gradient-to-r from-[#202920] via-[#2F4534] to-[#1E3827]">
            <svg
              className="absolute inset-0 w-full h-full opacity-20"
              viewBox="0 0 1000 300"
              fill="none"
              preserveAspectRatio="none"
            >
              <path d="M0,150 C300,50 600,250 1000,120 L1000,300 L0,300 Z" fill="#DCE6D7" />
              <path
                d="M0,80 C250,220 750,20 1000,180"
                stroke="#FAF7F0"
                strokeWidth="1.5"
                strokeDasharray="6 6"
              />
              <path d="M0,200 C350,120 650,280 1000,70" stroke="#66866A" strokeWidth="2" />
            </svg>
          </div>

          <div className="px-6 sm:px-8 pb-7 pt-2 relative">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-16 sm:-mt-20 mb-5">
              <div className="relative shrink-0">
                <UserAvatar
                  src={user?.photo || user?.avatarUrl}
                  name={portfolioName}
                  alt={portfolioName}
                  size="2xl"
                  className="ring-4 ring-white dark:ring-[#151F17] shadow-md text-3xl sm:text-4xl"
                />
              </div>

              <div className="flex items-center gap-2.5 flex-wrap">
                <Link
                  href="/profile"
                  className="px-5 py-2 rounded-full text-xs font-semibold bg-[#3E6248] hover:bg-[#202920] text-white border border-[#3E6248] transition-colors flex items-center gap-1.5 no-underline font-mono uppercase tracking-wider"
                >
                  <Pencil size={13} />
                  <span>Edit Profile</span>
                </Link>
                <Link
                  href="/messages"
                  className="px-4 py-2 rounded-full text-xs font-semibold border border-[#E4DCCB] text-[#202920] bg-white hover:bg-[#FAF7F0] transition-colors cursor-pointer flex items-center gap-1.5 no-underline dark:bg-[#151F17] dark:border-[#28382C] dark:text-[#EDEAE2]"
                >
                  <Mail size={13} className="text-[#3E6248] dark:text-[#4ADE80]" />
                  <span>Message</span>
                </Link>
                <Link
                  href="/workspace"
                  className="px-4 py-2 rounded-full text-xs font-semibold border border-[#E4DCCB] text-[#202920] bg-white hover:bg-[#FAF7F0] transition-colors cursor-pointer flex items-center gap-1.5 no-underline dark:bg-[#151F17] dark:border-[#28382C] dark:text-[#EDEAE2]"
                >
                  <Users size={13} className="text-[#3E6248] dark:text-[#4ADE80]" />
                  <span>Collaborate</span>
                </Link>
                <button
                  type="button"
                  onClick={() => setShareOpen(true)}
                  aria-label="Share research portfolio"
                  className="p-2 rounded-full text-[#62685E] hover:text-[#202920] hover:bg-[#FAF7F0] border border-[#E4DCCB] transition-colors cursor-pointer dark:border-[#28382C] dark:text-[#A3B899]"
                  title="Share Profile"
                >
                  <Share2 size={16} />
                </button>
              </div>
            </div>

            <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-3 flex-wrap">
                  <h1 className="font-serif text-3xl sm:text-4xl font-normal text-[#202920] leading-tight m-0 dark:text-[#EDEAE2]">
                    {portfolioName}
                  </h1>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#3E6248] bg-[#DCE6D7] border border-[#66866A]/30 px-2.5 py-0.5 rounded-full font-mono dark:bg-[#1F2E23] dark:text-[#4ADE80]">
                    <ShieldCheck size={13} />
                    {user?.role || "Researcher"}
                  </span>
                </div>

                <p className="text-sm sm:text-base text-[#202920] font-sans font-medium mt-1.5 leading-snug dark:text-[#EDEAE2]">
                  {portfolioHeadline || portfolioInstitution || "Add your headline and institution in your profile"}
                </p>

                <p className="text-xs text-[#62685E] mt-1 font-sans dark:text-[#A3B899]">
                  {portfolioLocation ? `${portfolioLocation} · ` : ""}
                  {portfolioOrcid
                    ? `ORCID: ${portfolioOrcid}`
                    : "Link an ORCID iD in Profile to display your scholarly identifier."}
                </p>

                {portfolioBio && (
                  <p className="text-sm text-[#62685E] mt-3 leading-relaxed max-w-2xl dark:text-[#A3B899]">
                    {portfolioBio}
                  </p>
                )}

                {outlinkEntries.length > 0 && (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-3 text-xs">
                    {outlinkEntries.map(([label, rawHref]) => {
                      const href =
                        label.toUpperCase() === "ORCID" && !rawHref.startsWith("http")
                          ? `https://orcid.org/${rawHref}`
                          : rawHref;
                      return (
                        <a
                          key={label}
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-medium text-[#3E6248] hover:underline underline-offset-2 transition-colors inline-flex items-center gap-1 dark:text-[#4ADE80]"
                        >
                          <span>{label}</span>
                          <ExternalLink size={10} className="text-[#3E6248]/70" />
                        </a>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="p-4 rounded-2xl bg-[#FAF7F0] border border-[#E4DCCB] md:w-72 shrink-0 dark:bg-[#18231B] dark:border-[#28382C]">
                <div className="text-[10px] font-mono uppercase tracking-wider text-[#62685E] font-bold mb-2 dark:text-[#A3B899]">
                  Primary Affiliation
                </div>
                {portfolioInstitution ? (
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-[#3E6248]/10 text-[#3E6248] flex items-center justify-center font-bold font-mono text-xs border border-[#3E6248]/20 dark:text-[#4ADE80]">
                      {getInitials(portfolioInstitution, "IN")}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#202920] truncate dark:text-[#EDEAE2]">
                        {portfolioInstitution}
                      </div>
                      <div className="text-[11px] text-[#62685E] truncate dark:text-[#A3B899]">
                        {portfolioDepartment || portfolioLab || "Department not specified"}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <p className="text-xs text-[#62685E] dark:text-[#A3B899]">
                      No affiliation added yet.
                    </p>
                    <Link
                      href="/profile"
                      className="text-xs font-semibold text-[#3E6248] hover:underline no-underline dark:text-[#4ADE80]"
                    >
                      Set affiliation →
                    </Link>
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mt-6 pt-5 border-t border-[#E4DCCB] dark:border-[#28382C]">
              {[
                { label: "Distinct Works", value: String(distinctOutputs), sub: "Unique artifacts & DOIs" },
                { label: "Citations", value: citationsValue, sub: "Linked scholarly metrics" },
                { label: "h-Index", value: hIndexValue, sub: "Scholarly impact" },
                { label: "Total Milestones", value: String(totalMilestones), sub: "Attributable events" },
                { label: "Active Days", value: String(activeDays), sub: "Recorded activity" },
              ].map((m) => (
                <div
                  key={m.label}
                  className="p-3 rounded-xl bg-[#FAF7F0]/60 border border-[#E4DCCB]/60 text-center dark:bg-[#18231B] dark:border-[#28382C]"
                >
                  <div className="font-serif text-xl sm:text-2xl font-normal text-[#202920] m-0 dark:text-[#EDEAE2]">
                    {m.value}
                  </div>
                  <div className="text-[11px] font-semibold text-[#3E6248] font-sans mt-0.5 dark:text-[#4ADE80]">
                    {m.label}
                  </div>
                  <div className="text-[10px] text-[#62685E] font-sans truncate dark:text-[#A3B899]">
                    {m.sub}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ── Contribution Heatmap ── */}
        <section className="mb-8">
          <EvidenceBasedContributions scholarId={user?.id} onSummaryLoaded={setSummaryState} />
        </section>

        {/* ── Two-Column Main Details Layout ── */}
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-8 items-start">
          <div className="space-y-8">
            <section>
              <SectionHeading
                action={
                  <Link
                    href="/profile"
                    className="text-xs text-[#3E6248] hover:underline font-semibold font-sans no-underline flex items-center gap-1 dark:text-[#4ADE80]"
                  >
                    Manage topics <ArrowRight size={12} />
                  </Link>
                }
              >
                Research Focus &amp; Topics
              </SectionHeading>
              {portfolioTopics.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {portfolioTopics.map((topic, idx) => (
                    <span
                      key={topic}
                      className={`px-3.5 py-1.5 rounded-full text-xs ${
                        idx === 0
                          ? "bg-[#3E6248] text-white border border-[#3E6248] font-semibold"
                          : "bg-white text-[#62685E] border border-[#E4DCCB] dark:bg-[#151F17] dark:border-[#28382C] dark:text-[#A3B899]"
                      }`}
                    >
                      {topic}
                    </span>
                  ))}
                </div>
              ) : (
                <div className="bg-white border border-[#E4DCCB] rounded-2xl p-6 text-center dark:bg-[#151F17] dark:border-[#28382C]">
                  <Compass size={22} className="mx-auto text-[#62685E] mb-2 dark:text-[#A3B899]" />
                  <p className="text-sm text-[#202920] font-medium mb-1 dark:text-[#EDEAE2]">
                    No research topics added yet
                  </p>
                  <p className="text-xs text-[#62685E] mb-3 dark:text-[#A3B899]">
                    Add your research interests to personalize discovery and showcase your focus areas.
                  </p>
                  <Link
                    href="/profile"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3E6248] hover:underline no-underline dark:text-[#4ADE80]"
                  >
                    Set up profile →
                  </Link>
                </div>
              )}
            </section>

            <section className="bg-white border border-[#E4DCCB] rounded-2xl p-6 shadow-2xs dark:bg-[#151F17] dark:border-[#28382C]">
              <SectionHeading
                action={
                  <Link
                    href="/workspace"
                    className="text-xs text-[#3E6248] hover:underline font-semibold font-sans no-underline dark:text-[#4ADE80]"
                  >
                    Open workspace →
                  </Link>
                }
              >
                Research Statement &amp; Goals
              </SectionHeading>
              {user?.researchDescription || portfolioGoals.length > 0 ? (
                <div className="space-y-4">
                  {user?.researchDescription && (
                    <p className="text-sm text-[#62685E] leading-relaxed dark:text-[#A3B899]">
                      {user.researchDescription}
                    </p>
                  )}
                  {portfolioGoals.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {portfolioGoals.map((goal) => (
                        <span
                          key={goal}
                          className="text-xs px-2.5 py-1 bg-[#FAF7F0] text-[#202920] rounded-lg border border-[#E4DCCB] font-medium dark:bg-[#18231B] dark:border-[#28382C] dark:text-[#EDEAE2]"
                        >
                          {goal}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-center py-4">
                  <BookOpen size={22} className="mx-auto text-[#62685E] mb-2 dark:text-[#A3B899]" />
                  <p className="text-xs text-[#62685E] mb-2 dark:text-[#A3B899]">
                    No research statement or active goals saved yet.
                  </p>
                  <Link
                    href="/profile"
                    className="text-xs font-semibold text-[#3E6248] hover:underline no-underline dark:text-[#4ADE80]"
                  >
                    Add research overview →
                  </Link>
                </div>
              )}
            </section>

            <section className="bg-white border border-[#E4DCCB] rounded-2xl p-6 shadow-2xs dark:bg-[#151F17] dark:border-[#28382C]">
              <SectionHeading
                action={
                  <Link
                    href="/os"
                    className="text-xs font-semibold text-[#3E6248] hover:underline font-mono uppercase dark:text-[#4ADE80] no-underline"
                  >
                    Open Personal OS →
                  </Link>
                }
              >
                Upcoming Scholarly Milestones
              </SectionHeading>
              <div className="text-center py-4">
                <Calendar size={22} className="mx-auto text-[#62685E] mb-2 dark:text-[#A3B899]" />
                <p className="text-xs text-[#62685E] dark:text-[#A3B899]">
                  No upcoming milestones recorded. Track grant deadlines and lab tasks inside Personal OS.
                </p>
              </div>
            </section>
          </div>

          <div className="space-y-6">
            <section className="bg-white border border-[#E4DCCB] rounded-2xl p-5 shadow-2xs dark:bg-[#151F17] dark:border-[#28382C]">
              <h3 className="text-[11px] font-bold tracking-[0.14em] uppercase text-[#62685E] font-mono mb-4 dark:text-[#A3B899]">
                Research Ledger Summary
              </h3>
              <div className="space-y-2.5">
                {[
                  { label: "Publications", count: summaryState?.byType?.MANUSCRIPT_PUBLISHED ?? 0 },
                  { label: "Preprints", count: summaryState?.byType?.PREPRINT_RELEASE ?? 0 },
                  { label: "Research datasets", count: summaryState?.byType?.DATASET_RELEASE ?? 0 },
                  { label: "Software releases", count: summaryState?.byType?.SOFTWARE_RELEASE ?? 0 },
                  { label: "Confirmed peer reviews", count: summaryState?.byType?.PEER_REVIEW_CONFIRMED ?? 0 },
                  { label: "Experiments & milestones", count: summaryState?.byType?.EXPERIMENT_MILESTONE ?? 0 },
                ].map((item) => (
                  <div key={item.label} className="flex items-center justify-between text-xs">
                    <span className="text-[#62685E] dark:text-[#A3B899]">{item.label}</span>
                    <span className="font-mono font-bold text-[#202920] dark:text-[#EDEAE2]">
                      {item.count}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            <section className="bg-white border border-[#E4DCCB] rounded-2xl p-5 shadow-2xs dark:bg-[#151F17] dark:border-[#28382C]">
              <h3 className="text-[11px] font-bold tracking-[0.14em] uppercase text-[#62685E] font-mono mb-3 dark:text-[#A3B899]">
                Skills &amp; Methods
              </h3>
              {portfolioSkills.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {portfolioSkills.map((skill) => (
                    <span
                      key={skill}
                      className="text-xs px-2.5 py-1 bg-[#FAF7F0] text-[#202920] rounded-lg border border-[#E4DCCB] font-medium dark:bg-[#18231B] dark:border-[#28382C] dark:text-[#EDEAE2]"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#62685E] dark:text-[#A3B899]">
                  No skills listed yet.{" "}
                  <Link href="/profile" className="text-[#3E6248] hover:underline dark:text-[#4ADE80]">
                    Add skills
                  </Link>
                </p>
              )}
            </section>

            <section className="bg-white border border-[#E4DCCB] rounded-2xl p-5 shadow-2xs dark:bg-[#151F17] dark:border-[#28382C]">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-[11px] font-bold tracking-[0.14em] uppercase text-[#62685E] font-mono m-0 dark:text-[#A3B899]">
                  Profile completeness
                </h3>
                <span className="text-xs font-bold font-mono text-[#3E6248] dark:text-[#4ADE80]">
                  {completenessPercent}%
                </span>
              </div>
              <div className="w-full h-1.5 bg-[#FAF7F0] border border-[#E4DCCB] rounded-full overflow-hidden mb-3 dark:bg-[#18231B] dark:border-[#28382C]">
                <div
                  className="h-full bg-[#3E6248] rounded-full transition-all duration-500"
                  style={{ width: `${completenessPercent}%` }}
                />
              </div>
              <p className="text-xs text-[#62685E] leading-relaxed mb-3 dark:text-[#A3B899]">
                Based on your display name, affiliation, ORCID iD, bio, and research topics.
              </p>
              <Link
                href="/profile"
                className="block text-xs font-semibold text-[#3E6248] hover:underline underline-offset-2 transition-colors no-underline dark:text-[#4ADE80]"
              >
                Complete your profile →
              </Link>
            </section>

            <section className="bg-white border border-[#E4DCCB] rounded-2xl p-5 shadow-2xs dark:bg-[#151F17] dark:border-[#28382C]">
              <h3 className="text-[11px] font-bold tracking-[0.14em] uppercase text-[#62685E] font-mono mb-3 dark:text-[#A3B899]">
                Export &amp; Dossier
              </h3>
              <div className="space-y-2">
                {[
                  "Export Research CV (PDF)",
                  "Export Contribution Summary (CSV)",
                  "Download BibTeX Profile Entry",
                  "Download Portfolio JSON",
                ].map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => handlePortfolioExport(option)}
                    className="w-full text-left text-xs font-medium text-[#62685E] hover:text-[#3E6248] transition-colors cursor-pointer py-1 bg-transparent border-0 dark:text-[#A3B899]"
                  >
                    {option} →
                  </button>
                ))}
              </div>
              {exportNotice && (
                <p role="status" className="mt-3 text-[11px] font-mono text-[#3E6248] dark:text-[#4ADE80]">
                  {exportNotice}
                </p>
              )}
            </section>
          </div>
        </div>
      </div>

      {shareOpen && <ShareModal onClose={() => setShareOpen(false)} summaryState={summaryState} />}
    </main>
  );
}
