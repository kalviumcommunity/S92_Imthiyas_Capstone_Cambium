"use client";

import React, { useState, useEffect, useCallback, useRef, useMemo, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Quote, Calendar, FileEdit, ArrowUpRight, ShieldCheck } from "lucide-react";
import CitationExportModal, { CitationItem } from "@/components/CitationExportModal";
import { GrantEligibilityCheckerModal, GrantOpportunitySummary } from "@/components/opportunities/GrantEligibilityCheckerModal";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { fetchScholarlyWorks } from "@/lib/scholarly-api";
import { InvertedIndex, SearchableDocument } from "@/lib/search/inverted-index";
import {
  API_BASE,
  getMyBookmarks,
  removeBookmarkByOpportunity,
  toggleBookmark,
  createSavedSearch,
} from "@/lib/api";
import { m } from "framer-motion";
import { panelVariants } from "@/lib/motion/variants";
import { useToast } from "@/components/ui/toast";
import { useAuthStore } from "@/lib/store/useAuthStore";
import { getUserScopedStorageKey } from "@/lib/auth-redirect";
import {
  useCurrentTime,
  computeDaysUntil,
  formatRelativeDaysLabel,
} from "@/lib/hooks/use-current-time";

// ─── Utility ──────────────────────────────────────────────────────────────────

function cn(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(" ");
}

// ─── Icons ────────────────────────────────────────────────────────────────────

function IconSearch() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="7" cy="7" r="4.5" />
      <path d="M10.5 10.5 14 14" />
    </svg>
  );
}

function IconBookmark({ filled }: { filled: boolean }) {
  return (
    <svg width="13" height="13" viewBox="0 0 14 16" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 2a1 1 0 011-1h8a1 1 0 011 1v12l-5-3-5 3V2z" />
    </svg>
  );
}

function IconChevron({ dir = "down", size = 11 }: { dir?: "up" | "down"; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {dir === "down" ? <path d="M2 4l4 4 4-4" /> : <path d="M2 8l4-4 4 4" />}
    </svg>
  );
}

function IconBell() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 2a5 5 0 00-5 5v2.5L2 11h12l-1-1.5V7a5 5 0 00-5-5z" />
      <path d="M6.5 13a1.5 1.5 0 003 0" />
    </svg>
  );
}

function IconFilter() {
  return (
    <svg width="13" height="13" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
      <path d="M1 3h12M3.5 7h7M6 11h2" />
    </svg>
  );
}

function IconX({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
      <path d="M1 1l12 12M13 1L1 13" />
    </svg>
  );
}

function IconExternal() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 2H2a1 1 0 00-1 1v7a1 1 0 001 1h7a1 1 0 001-1V7" />
      <path d="M8 1h3v3M11 1L5.5 6.5" />
    </svg>
  );
}

function IconShare() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="11" cy="2.5" r="1.5" />
      <circle cx="11" cy="11.5" r="1.5" />
      <circle cx="3" cy="7" r="1.5" />
      <path d="M9.5 3.3l-5 2.8M9.5 10.7l-5-2.8" />
    </svg>
  );
}

function IconCheck() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M1.5 6l3.5 3.5 5.5-5.5" />
    </svg>
  );
}

function IconDot({ className = "" }: { className?: string }) {
  return <span className={cn("inline-block w-1.5 h-1.5 rounded-full shrink-0", className)} />;
}

// ─── Types ────────────────────────────────────────────────────────────────────

type TabId = "for-you" | "all" | "grants" | "fellowships" | "scholarships" | "conferences" | "cfp" | "competitions" | "programs";
type OpportunityKind = "Fellowship" | "Grant" | "Conference" | "Scholarship" | "Call for Papers" | "Competition" | "Research Program";
type TrackStatus = "Saved" | "Considering" | "Preparing" | "Draft" | "Submitted" | "Accepted" | "Rejected" | "Withdrawn";
type AppStatus = "In progress" | "Saved" | "Draft";

interface TimelineItem { date: string; label: string; }
interface Opportunity {
  id: string;
  title: string;
  org: string;
  kind: OpportunityKind;
  deadline: string;
  daysLeft: number;
  funding?: string;
  eligibility?: string;
  location?: string;
  areas: string[];
  matchScore?: number;
  matchReason?: string;
  matchPoints?: string[];
  overview?: string;
  requirements?: string[];
  timeline?: TimelineItem[];
  applicationProcess?: string[];
  officialSource?: string;
  relatedIds?: string[];
}

interface DeadlineItem { date: string; title: string; daysLeft: number; }
interface AppItem { id: string; title: string; status: AppStatus; }
interface SavedSearch { label: string; updated: string; newCount: number; }

// ─── Data ─────────────────────────────────────────────────────────────────────

const STRONG_MATCHES: Opportunity[] = [
  {
    id: "sm1",
    title: "Early Career Research Fellowship",
    org: "Global Health Research Foundation",
    kind: "Fellowship",
    deadline: "Sep 18, 2026",
    daysLeft: 36,
    funding: "Up to $45,000",
    eligibility: "PhD Researchers",
    location: "Remote eligible",
    areas: ["Medical Imaging", "Clinical AI"],
    matchScore: 94,
    matchReason: "Strong alignment with your work in medical imaging and low-resource clinical environments.",
    matchPoints: [
      "Your research interests include Medical Imaging.",
      "Your current project focuses on low-resource clinical AI.",
      "You're eligible as a PhD researcher.",
    ],
    overview: "The Global Health Research Foundation's Early Career Fellowship supports PhD researchers working at the intersection of global health and emerging technologies. Fellows receive funding to pursue independent research projects addressing critical health challenges in low-resource settings, with mentorship from a network of senior researchers.",
    requirements: [
      "Currently enrolled in a PhD program in a relevant field",
      "Research focus on global health, medical imaging, or clinical AI",
      "Less than 3 years into PhD program at time of application",
      "Strong academic record with at least one first-author publication or preprint",
      "Institutional letter of support from PhD supervisor",
    ],
    timeline: [
      { date: "Aug 1, 2026", label: "Applications open" },
      { date: "Sep 18, 2026", label: "Application deadline" },
      { date: "Oct – Nov 2026", label: "Review period" },
      { date: "Dec 2026", label: "Decisions announced" },
      { date: "Jan 2027", label: "Fellowship begins" },
    ],
    applicationProcess: [
      "Create an account on the GHRF portal at ghrf.org",
      "Complete the research proposal (2,000 words maximum)",
      "Upload your CV and full publication list",
      "Request two letters of recommendation via the portal",
      "Submit institutional sign-off form from your supervisor",
      "Complete and submit the full application form",
    ],
    officialSource: "ghrf.org/early-career-fellowship",
    relatedIds: ["sm2", "ex2"],
  },
  {
    id: "sm2",
    title: "AI for Healthcare Research Grant",
    org: "International Research Council",
    kind: "Grant",
    deadline: "Oct 02, 2026",
    daysLeft: 50,
    funding: "Up to $75,000",
    eligibility: "PhD & Postdoc",
    location: "International",
    areas: ["Computer Vision", "Medical AI"],
    matchScore: 91,
    matchReason: "Matches Computer Vision and Medical AI in your research profile.",
    matchPoints: [
      "Your expertise includes Computer Vision.",
      "Aligns with your Medical AI research direction.",
      "Funding level suits your current project scope.",
    ],
    overview: "The IRC's AI for Healthcare Research Grant funds frontier research applying artificial intelligence to improve health outcomes globally. Priority is given to projects demonstrating clinical utility, responsible AI principles, and potential for deployment in resource-constrained settings.",
    requirements: [
      "PhD student or postdoctoral researcher at an accredited institution",
      "Primary research focus on AI applications in healthcare",
      "Institutional affiliation with an IRC-registered research institution",
      "Project must show clear pathway to clinical or public health impact",
    ],
    timeline: [
      { date: "Aug 15, 2026", label: "Applications open" },
      { date: "Oct 2, 2026", label: "Application deadline" },
      { date: "Nov 2026", label: "Shortlist announced" },
      { date: "Jan 2027", label: "Grant awarded" },
    ],
    applicationProcess: [
      "Register at irc-grants.org and complete your researcher profile",
      "Submit a project summary (500 words) for initial screening",
      "If invited, submit full proposal including budget justification",
      "Participate in a 30-minute panel review interview",
    ],
    officialSource: "irc-grants.org/ai-healthcare",
    relatedIds: ["sm1", "ex1"],
  },
  {
    id: "sm3",
    title: "MICCAI 2026",
    org: "International Conference on Medical Image Computing",
    kind: "Conference",
    deadline: "Oct 04, 2026",
    daysLeft: 52,
    location: "Singapore",
    areas: ["Medical Imaging", "Computer Vision", "Deep Learning"],
    matchScore: 89,
    matchReason: "Strong fit for your current medical imaging project.",
    matchPoints: [
      "Your current project aligns with MICCAI research themes.",
      "Paper submission deadline fits your writing timeline.",
      "Researchers in your lab have presented at MICCAI before.",
    ],
    overview: "MICCAI 2026 is the leading international conference on medical image computing and computer-assisted intervention. The conference brings together clinicians, biomedical scientists, and engineers to present and discuss their latest research on medical image computing, computer-assisted intervention, robotics, and medical imaging informatics.",
    requirements: [
      "Original, unpublished research (8 pages maximum, LNCS format)",
      "Research must be in scope: medical image computing, analysis, or intervention",
      "All authors must be registered for the conference if paper is accepted",
      "Supplementary material (up to 4 pages) is optional",
    ],
    timeline: [
      { date: "Aug 1, 2026", label: "Submission portal opens" },
      { date: "Oct 4, 2026", label: "Paper submission deadline" },
      { date: "Nov 2026", label: "Reviews returned" },
      { date: "Dec 2026", label: "Rebuttal period" },
      { date: "Jan 2027", label: "Acceptance decisions" },
      { date: "Apr 2027", label: "Conference, Singapore" },
    ],
    applicationProcess: [
      "Prepare your paper following the LNCS formatting guidelines",
      "Create a CMT account at cmt3.research.microsoft.com",
      "Submit paper, supplementary materials, and author list via CMT",
      "Complete ethics and responsible AI declarations during submission",
    ],
    officialSource: "miccai2026.org/submissions",
    relatedIds: ["ex6", "ex8"],
  },
  {
    id: "sm4",
    title: "NIH K99/R00 Pathway to Independence Award",
    org: "National Institutes of Health",
    kind: "Fellowship",
    deadline: "Oct 12, 2026",
    daysLeft: 60,
    funding: "$90,000 / year (mentored phase)",
    eligibility: "Postdoctoral Researchers",
    location: "United States",
    areas: ["Biomedical Research", "Medical Imaging", "Machine Learning"],
    matchScore: 82,
    matchReason: "Aligns with your biomedical AI trajectory and career stage.",
    matchPoints: [
      "Your medical imaging research aligns with NIH priority areas.",
      "This award supports transitioning from postdoc to independent researcher.",
      "Computer vision and AI methods are a priority for this funding mechanism.",
    ],
    overview: "The NIH K99/R00 Pathway to Independence Award provides up to 5 years of support in two phases: a mentored phase (K99) of 1-2 years at a current institution, followed by an independent phase (R00) of up to 3 years at a new institution. Designed to help outstanding postdoctoral researchers secure a tenure-track faculty position.",
    requirements: [
      "No more than 4 years of postdoctoral research experience at time of application",
      "US citizenship, permanent residency, or non-citizen national status",
      "Strong publication record in biomedical or health-related research",
      "Commitment from mentor and institution to support career transition",
    ],
    timeline: [
      { date: "Oct 12, 2026", label: "Application deadline" },
      { date: "Nov – Feb", label: "Study section review" },
      { date: "Mar 2027", label: "Council review" },
      { date: "Jul 2027", label: "Earliest funding start date" },
    ],
    applicationProcess: [
      "Discuss the K99/R00 with your mentor and institutional grants office",
      "Prepare your career development plan and research strategy",
      "Complete application via NIH eRA Commons",
      "Obtain institutional sign-off and biosketches from all key personnel",
    ],
    officialSource: "grants.nih.gov/grants/guide/pa-files/PA-23-189.html",
    relatedIds: ["sm1", "ex1"],
  },
];

const EXPLORE_OPPS: Opportunity[] = [
  { id: "ex1", title: "NIH Computational Imaging Grant", org: "National Institutes of Health", kind: "Grant", deadline: "Nov 15, 2026", daysLeft: 94, funding: "Up to $250,000", eligibility: "Faculty & Senior Researchers", areas: ["Computational Imaging", "Biomedical AI"], matchScore: 78 },
  { id: "ex2", title: "European AI Research Fellowship", org: "European Research Council", kind: "Fellowship", deadline: "Oct 21, 2026", daysLeft: 69, funding: "€60,000 / year", eligibility: "Postdoc", location: "EU / Remote", areas: ["Artificial Intelligence", "Machine Learning"], matchScore: 74 },
  { id: "ex3", title: "Women in AI Research Fellowship", org: "AI Equity Foundation", kind: "Fellowship", deadline: "Oct 31, 2026", daysLeft: 79, funding: "Up to $30,000", eligibility: "Women in AI & ML", areas: ["Artificial Intelligence", "Research Equity"], matchScore: 71 },
  { id: "ex4", title: "Open Science Innovation Challenge", org: "UNESCO & Gates Foundation", kind: "Competition", deadline: "Oct 21, 2026", daysLeft: 69, funding: "Up to $100,000", areas: ["Open Science", "Global Health"], matchScore: 68 },
  { id: "ex5", title: "Global Health Data Research Grant", org: "Wellcome Trust", kind: "Grant", deadline: "Dec 01, 2026", daysLeft: 110, funding: "Up to $180,000", eligibility: "PhD & Postdoc", location: "Remote eligible", areas: ["Global Health", "Data Science", "Medical AI"], matchScore: 65 },
  { id: "ex6", title: "NeurIPS Workshop CFP", org: "Neural Information Processing Systems", kind: "Call for Papers", deadline: "Sep 22, 2026", daysLeft: 40, location: "Vancouver, Canada", areas: ["Deep Learning", "Machine Learning"], matchScore: 63 },
  { id: "ex7", title: "Federated Learning Research Program", org: "Linux Foundation AI", kind: "Research Program", deadline: "Nov 30, 2026", daysLeft: 109, funding: "Stipend + resources", location: "Remote", areas: ["Federated Learning", "Privacy-Preserving AI"], matchScore: 60 },
  { id: "ex8", title: "CVPR 2027 Paper Submission", org: "Computer Vision Foundation", kind: "Call for Papers", deadline: "Nov 08, 2026", daysLeft: 87, location: "Nashville, US", areas: ["Computer Vision", "Image Recognition"], matchScore: 58 },
  // Scholarships
  { id: "sc1", title: "Schmidt Science Doctoral Scholarship", org: "Schmidt Sciences & Rhodes Trust", kind: "Scholarship", deadline: "Nov 25, 2026", daysLeft: 104, funding: "$110,000 / year", eligibility: "Final Year PhD", location: "Global / Oxford", areas: ["Interdisciplinary AI", "Computational Biology"], matchScore: 88 },
  { id: "sc2", title: "Google PhD Fellowship in Scientific AI", org: "Google Research", kind: "Scholarship", deadline: "Dec 12, 2026", daysLeft: 121, funding: "$60,000 + Google Mentor", eligibility: "PhD Students", location: "Global", areas: ["Machine Learning", "Climate Informatics"], matchScore: 84 },
  // Conferences
  { id: "cf1", title: "ICLR 2027 Learning Representations", org: "International Conference on Learning Representations", kind: "Conference", deadline: "Sep 28, 2026", daysLeft: 46, location: "Vienna, Austria", areas: ["Deep Learning", "Representation Learning"], matchScore: 86 },
  { id: "cf2", title: "ECCV 2026 European Conference on Computer Vision", org: "European Computer Vision Association", kind: "Conference", deadline: "Oct 15, 2026", daysLeft: 63, location: "Milan, Italy", areas: ["Computer Vision", "Medical Imaging"], matchScore: 80 },
  // Calls for Papers
  { id: "cfp1", title: "Nature Digital Medicine Special Issue: Foundation Models in Triage", org: "Nature Portfolio", kind: "Call for Papers", deadline: "Nov 05, 2026", daysLeft: 84, location: "Peer-reviewed Journal", areas: ["Clinical AI", "Medical Imaging"], matchScore: 90 },
  { id: "cfp2", title: "Lancet Digital Health: Federated Learning in Primary Care", org: "The Lancet", kind: "Call for Papers", deadline: "Dec 10, 2026", daysLeft: 119, location: "Open Access Journal", areas: ["Federated Learning", "Global Health"], matchScore: 82 },
  // Competitions
  { id: "cp1", title: "RSNA Pulmonary Lesion Segmentation Grand Challenge", org: "Radiological Society of North America & Kaggle", kind: "Competition", deadline: "Oct 30, 2026", daysLeft: 78, funding: "$150,000 Prize Pool", areas: ["Medical Imaging", "Semantic Segmentation"], matchScore: 92 },
  { id: "cp2", title: "Climate Change AI Innovation Challenge", org: "Climate Change AI Collective", kind: "Competition", deadline: "Nov 18, 2026", daysLeft: 97, funding: "$100,000 + Compute Grants", areas: ["Climate AI", "Ecological Modeling"], matchScore: 85 },
  // Research Programs
  { id: "rp1", title: "Max Planck Resident Scholar Programme in Intelligent Systems", org: "Max Planck Institute (MPI-IS)", kind: "Research Program", deadline: "Dec 05, 2026", daysLeft: 114, funding: "Full salary + Relocation", location: "Tübingen, Germany", areas: ["Machine Learning", "Autonomous Systems"], matchScore: 87 },
  { id: "rp2", title: "CERN OpenLab Computational Fellowship Program", org: "CERN European Organization for Nuclear Research", kind: "Research Program", deadline: "Jan 15, 2027", daysLeft: 155, funding: "CHF 5,500 / month", location: "Geneva, Switzerland", areas: ["High Performance ML", "Scientific Data"], matchScore: 79 },
];

const ALL_OPPS = [...STRONG_MATCHES, ...EXPLORE_OPPS];

const DEADLINES: DeadlineItem[] = [
  { date: "SEP 18", title: "Early Career Research Fellowship", daysLeft: 36 },
  { date: "SEP 22", title: "NeurIPS Workshop CFP", daysLeft: 40 },
  { date: "OCT 02", title: "AI for Healthcare Research Grant", daysLeft: 50 },
  { date: "OCT 04", title: "MICCAI 2026", daysLeft: 52 },
  { date: "OCT 21", title: "Open Science Innovation Challenge", daysLeft: 69 },
];

const APP_ITEMS: AppItem[] = [
  { id: "sm1", title: "Early Career Research Fellowship", status: "In progress" },
  { id: "sm2", title: "AI for Healthcare Grant", status: "Saved" },
  { id: "sm3", title: "MICCAI 2026", status: "Draft" },
];

const SIGNALS = [
  "Medical AI funding activity has increased this quarter.",
  "3 new fellowships matching your profile appeared this week.",
  "Two conferences relevant to your project have opened submissions.",
  "Your current project aligns with 7 open opportunities.",
];

const SAVED_SEARCHES: SavedSearch[] = [
  { label: "Medical AI fellowships", updated: "2 days ago", newCount: 3 },
  { label: "Computer Vision grants", updated: "5 days ago", newCount: 1 },
  { label: "PhD research funding", updated: "1 week ago", newCount: 0 },
  { label: "Healthcare conferences", updated: "3 days ago", newCount: 2 },
];

const TABS: { id: TabId; label: string }[] = [
  { id: "for-you", label: "For You" },
  { id: "all", label: "All Opportunities" },
  { id: "grants", label: "Grants" },
  { id: "fellowships", label: "Fellowships" },
  { id: "scholarships", label: "Scholarships" },
  { id: "conferences", label: "Conferences" },
  { id: "cfp", label: "Calls for Papers" },
  { id: "competitions", label: "Competitions" },
  { id: "programs", label: "Research Programs" },
];

const SORT_OPTIONS = ["Best Match", "Deadline Soon", "Recently Added", "Highest Funding", "Alphabetical"];

const TRACK_STATUSES: TrackStatus[] = ["Saved", "Considering", "Preparing", "Draft", "Submitted", "Accepted", "Rejected", "Withdrawn"];

const FILTER_SECTIONS = [
  {
    label: "Opportunity Type",
    options: ["Fellowship", "Grant", "Conference", "Scholarship", "Call for Papers", "Competition", "Research Program"],
  },
  {
    label: "Research Area",
    options: ["Medical Imaging", "Computer Vision", "Machine Learning", "Deep Learning", "Federated Learning", "Global Health", "Biomedical AI", "Open Science"],
  },
  {
    label: "Academic Level",
    options: ["Undergraduate", "Masters", "PhD", "Postdoc", "Early Career Faculty", "Senior Researcher"],
  },
  {
    label: "Funding Range",
    options: ["Under $10,000", "$10k – $50k", "$50k – $100k", "$100k – $250k", "Over $250k", "Non-monetary"],
  },
  {
    label: "Location",
    options: ["Remote / Virtual", "United States", "European Union", "Asia-Pacific", "International"],
  },
  {
    label: "Application Status",
    options: ["Not started", "Saved", "In progress", "Submitted"],
  },
];

// ─── Urgency helpers ──────────────────────────────────────────────────────────

function urgencyLevel(d: number): "urgent" | "soon" | "normal" {
  if (d < 14) return "urgent";
  if (d < 35) return "soon";
  return "normal";
}

function deadlineTextClass(d: number) {
  const u = urgencyLevel(d);
  return u === "urgent" ? "text-urgent" : u === "soon" ? "text-amber" : "text-ink2";
}

function deadlineDimClass(d: number) {
  const u = urgencyLevel(d);
  return u === "urgent" ? "text-urgent" : u === "soon" ? "text-amber" : "text-faint";
}

function deadlineBgClass(d: number) {
  const u = urgencyLevel(d);
  return u === "urgent" ? "bg-urgent-bg text-urgent" : u === "soon" ? "bg-amber-bg text-amber" : "bg-soft text-faint";
}

function OpportunityCard({
  opp, saved, onSave, onToast, onView, onCheckEligibility,
}: {
  opp: Opportunity; saved: boolean;
  onSave: (id: string) => void; onToast: (msg: string) => void; onView: (id: string) => void;
  onCheckEligibility?: (opp: Opportunity) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const u = urgencyLevel(opp.daysLeft);

  const handleSave = () => {
    onSave(opp.id);
    if (!saved) onToast("Saved to your opportunities.");
  };

  if (dismissed) return null;

  return (
    <article className="bg-surface border border-border rounded-md p-5 transition-shadow duration-150 hover:shadow-[0_2px_16px_rgba(30,30,28,0.08)]">
      {/* Kind + match score */}
      <div className="flex items-start justify-between gap-3 mb-3">
        <span className="text-[11px] font-medium text-muted uppercase tracking-widest pt-0.5">{opp.kind}</span>
        {opp.matchScore && (
          <div className="flex items-center gap-1.5 bg-accent-light px-2.5 py-1 rounded shrink-0">
            <span className="text-xs font-bold text-accent">{opp.matchScore}%</span>
            <span className="text-[10px] font-medium text-accent uppercase tracking-wide">match</span>
          </div>
        )}
      </div>

      {/* Title + org */}
      <h3 className="text-[17px] font-semibold text-ink leading-snug mb-0.5">{opp.title}</h3>
      <p className="text-sm text-muted mb-4">{opp.org}</p>

      {/* Metadata */}
      <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1.5 mb-3 text-sm">
        <div className="flex items-baseline gap-2">
          <span className={cn("font-medium", deadlineTextClass(opp.daysLeft))}>{opp.deadline}</span>
          <span className={cn(
            "text-[11px] font-semibold px-1.5 py-0.5 rounded",
            u === "urgent" ? "bg-urgent-bg text-urgent" : u === "soon" ? "bg-amber-bg text-amber" : "bg-soft text-faint"
          )}>
            {formatRelativeDaysLabel(opp.daysLeft, "long")}
          </span>
        </div>
        {opp.funding && <span className="text-ink2">{opp.funding}</span>}
        {opp.eligibility && <span className="text-muted">{opp.eligibility}</span>}
        {opp.location && <span className="text-faint text-xs">{opp.location}</span>}
      </div>

      {/* Match reason */}
      {opp.matchReason && (
        <p className="text-[13px] text-muted italic border-l-2 border-accent-light pl-3 mb-3 leading-relaxed">
          {opp.matchReason}
        </p>
      )}

      {/* Research areas */}
      <div className="flex flex-wrap gap-x-3 gap-y-1 mb-4">
        {opp.areas.map((area) => (
          <span key={area} className="text-xs text-faint">{area}</span>
        ))}
      </div>

      {/* Why this matches */}
      {opp.matchPoints && (
        <div className="mb-4">
          <button
            onClick={() => setExpanded(!expanded)}
            className="flex items-center gap-1.5 text-xs font-medium text-accent hover:text-accent2 transition-colors cursor-pointer"
            aria-expanded={expanded}
          >
            <IconChevron dir={expanded ? "up" : "down"} />
            Why this matches
          </button>
          {expanded && (
            <ul className="mt-2.5 space-y-1.5 pl-3 border-l-2 border-accent-light animate-fade-in">
              {opp.matchPoints.map((point) => (
                <li key={point} className="text-xs text-muted leading-relaxed">{point}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Actions */}
      <div className="flex items-center gap-2 pt-3.5 border-t border-soft">
        <button
          onClick={() => onView(opp.id)}
          className="text-sm font-medium text-surface bg-ink2 hover:bg-ink px-4 py-2 rounded transition-colors cursor-pointer"
        >
          {opp.kind === "Conference" || opp.kind === "Call for Papers" ? "View details" : "View opportunity"}
        </button>
        <button
          onClick={handleSave}
          className={cn(
            "flex items-center gap-1.5 text-sm font-medium px-3 py-2 rounded transition-colors cursor-pointer",
            saved ? "text-accent bg-accent-light" : "text-muted hover:text-ink hover:bg-soft"
          )}
        >
          <IconBookmark filled={saved} />
          {saved ? "Saved" : "Save"}
        </button>
        {onCheckEligibility && (
          <button
            onClick={() => onCheckEligibility(opp)}
            className="flex items-center gap-1 text-xs font-semibold text-[#3E6248] hover:text-[#293E30] px-2.5 py-2 rounded border border-[#3E6248]/20 bg-[#FAF7F0] hover:bg-[#DCE6D7]/40 transition-colors cursor-pointer"
            title="Check eligibility requirements"
          >
            <ShieldCheck size={13} />
            <span>Eligibility</span>
          </button>
        )}
        <button
          onClick={() => onToast(`Searching opportunities similar to ${opp.title}...`)}
          className="text-xs text-faint hover:text-muted transition-colors ml-1 cursor-pointer"
        >
          Find similar
        </button>
        <button
          onClick={() => { setDismissed(true); onToast("Opportunity dismissed."); }}
          className="ml-auto text-xs text-faint hover:text-muted transition-colors cursor-pointer"
        >
          Dismiss
        </button>
      </div>
    </article>
  );
}

// ─── Compact Row ──────────────────────────────────────────────────────────────

function CompactRow({
  opp, saved, onSave, onToast, onView,
}: {
  opp: Opportunity; saved: boolean;
  onSave: (id: string) => void; onToast: (msg: string) => void; onView: (id: string) => void;
}) {
  const handleSave = () => {
    onSave(opp.id);
    if (!saved) onToast("Saved to your opportunities.");
  };

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onView(opp.id)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onView(opp.id);
        }
      }}
      className="flex items-center gap-4 py-3 border-b border-soft group hover:bg-surface rounded-sm -mx-2 px-2 transition-colors cursor-pointer"
    >
      <div className="flex-1 min-w-0">
        <div className="flex items-baseline gap-2.5 mb-0.5">
          <h4 className="text-sm font-medium text-ink truncate group-hover:text-accent transition-colors">{opp.title}</h4>
          {opp.matchScore && (
            <span className="text-[11px] font-semibold text-accent shrink-0 opacity-70">{opp.matchScore}%</span>
          )}
        </div>
        <div className="flex items-center gap-1.5 text-xs text-faint">
          <span className="truncate max-w-[200px]">{opp.org}</span>
          <span>·</span>
          <span className="uppercase tracking-wide text-[10px]">{opp.kind}</span>
          {opp.areas[0] && (
            <>
              <span className="hidden md:inline">·</span>
              <span className="hidden md:inline">{opp.areas[0]}</span>
            </>
          )}
        </div>
      </div>

      <div className="text-right shrink-0 hidden lg:block min-w-[90px]">
        <p className={cn("text-xs font-medium", deadlineTextClass(opp.daysLeft))}>{opp.deadline}</p>
        <p className={cn("text-[11px]", deadlineDimClass(opp.daysLeft))}>{formatRelativeDaysLabel(opp.daysLeft, "short")}</p>
      </div>

      <button
        onClick={(e) => { e.stopPropagation(); handleSave(); }}
        className={cn(
          "flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded transition-all shrink-0 cursor-pointer",
          saved
            ? "text-accent bg-accent-light"
            : "text-faint hover:text-muted hover:bg-soft opacity-0 group-hover:opacity-100"
        )}
        aria-label={saved ? `Remove bookmark for ${opp.title}` : `Save bookmark for ${opp.title}`}
      >
        <IconBookmark filled={saved} />
        {saved ? "Saved" : "Save"}
      </button>
    </div>
  );
}

// ─── Opportunity Detail Panel ─────────────────────────────────────────────────

function DetailPanel({
  opp, saved, tracked, onSave, onTrack, onToast, onClose, onSelectRelated, onCite, onCheckEligibility,
}: {
  opp: Opportunity; saved: boolean; tracked: TrackStatus | null;
  onSave: (id: string) => void; onTrack: (id: string, status: TrackStatus) => void;
  onToast: (msg: string) => void; onClose: () => void;
  onSelectRelated: (id: string) => void;
  onCite?: (opp: Opportunity) => void;
  onCheckEligibility?: (opp: Opportunity) => void;
}) {
  const router = useRouter();
  const [showTrackMenu, setShowTrackMenu] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const handleSave = () => {
    onSave(opp.id);
    if (!saved) onToast("Saved to your opportunities.");
  };

  const handleTrack = (status: TrackStatus) => {
    onTrack(opp.id, status);
    setShowTrackMenu(false);
    onToast(`Status updated: ${status}`);
  };

  const handleDownloadIcs = () => {
    const startDate = new Date();
    const deadlineDate = new Date(Date.now() + (opp.daysLeft || 30) * 24 * 60 * 60 * 1000);
    const sourcePortal = opp.officialSource
      ? (opp.officialSource.startsWith("http") ? opp.officialSource : `https://${opp.officialSource}`)
      : "https://cambium-research.vercel.app/opportunities";

    const icsContent = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Cambium Research//Opportunity Calendar//EN",
      "BEGIN:VEVENT",
      `SUMMARY:${opp.title} (${opp.org || "Grant Funder"})`,
      `DESCRIPTION:Opportunity: ${opp.title} | Funder: ${opp.org} | Funding: ${opp.funding || "Announced Award"} | Eligibility: ${opp.eligibility || "Open"} | Portal: ${sourcePortal}`,
      `DTSTART:${startDate.toISOString().replace(/[-:]/g, "").split(".")[0]}Z`,
      `DTEND:${deadlineDate.toISOString().replace(/[-:]/g, "").split(".")[0]}Z`,
      `URL:${sourcePortal}`,
      "STATUS:CONFIRMED",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");

    const blob = new Blob([icsContent], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${opp.title.slice(0, 25).replace(/[^a-zA-Z0-9]/g, "_")}_Deadline.ics`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onToast("Downloaded .ICS calendar deadline reminder ✓");
  };

  const handleDraftProposal = () => {
    const url = `/workspace?createDraft=1&title=${encodeURIComponent(opp.title)}&funder=${encodeURIComponent(opp.org)}&budget=${encodeURIComponent(opp.funding || "$500,000")}`;
    router.push(url);
  };

  const related = ALL_OPPS.filter((o) => opp.relatedIds?.includes(o.id));

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-ink/20 z-30 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Panel */}
      <div
        className="fixed top-0 right-0 bottom-0 w-full sm:w-[560px] bg-surface border-l border-border z-40 flex flex-col shadow-2xl overflow-hidden"
        role="dialog"
        aria-modal="true"
        aria-label={opp.title}
        style={{ animation: "slideInRight 260ms cubic-bezier(0.22,1,0.36,1)" }}
      >
        {/* Panel header */}
        <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-4 border-b border-border shrink-0 bg-surface">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1.5">
              <span className="text-[11px] font-medium text-muted uppercase tracking-widest">{opp.kind}</span>
              {opp.matchScore && (
                <span className="flex items-center gap-1 bg-accent-light px-2 py-0.5 rounded text-xs font-bold text-accent">
                  {opp.matchScore}% match
                </span>
              )}
            </div>
            <h2 className="text-[20px] font-semibold text-ink leading-snug">{opp.title}</h2>
            <p className="text-sm text-muted mt-0.5">{opp.org}</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-faint hover:text-ink hover:bg-soft rounded transition-colors mt-0.5 shrink-0 cursor-pointer"
            aria-label="Close panel"
          >
            <IconX size={16} />
          </button>
        </div>

        {/* Panel body */}
        <div className="flex-1 overflow-y-auto scrollbar-hide">
          <div className="px-6 py-5 space-y-7">

            {/* Key info grid */}
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-bg rounded-md p-3 border border-soft">
                <p className="text-[10px] font-semibold text-faint uppercase tracking-widest mb-1">Deadline</p>
                <p className={cn("text-sm font-semibold", deadlineTextClass(opp.daysLeft))}>{opp.deadline}</p>
                <span className={cn("text-[11px] font-medium px-1.5 py-0.5 rounded mt-1 inline-block", deadlineBgClass(opp.daysLeft))}>
                  {formatRelativeDaysLabel(opp.daysLeft, "long")}
                </span>
              </div>
              {opp.funding && (
                <div className="bg-bg rounded-md p-3 border border-soft">
                  <p className="text-[10px] font-semibold text-faint uppercase tracking-widest mb-1">Funding</p>
                  <p className="text-sm font-semibold text-ink">{opp.funding}</p>
                </div>
              )}
              {opp.eligibility && (
                <div className="bg-bg rounded-md p-3 border border-soft">
                  <p className="text-[10px] font-semibold text-faint uppercase tracking-widest mb-1">Eligibility</p>
                  <p className="text-sm text-ink">{opp.eligibility}</p>
                </div>
              )}
              {opp.location && (
                <div className="bg-bg rounded-md p-3 border border-soft">
                  <p className="text-[10px] font-semibold text-faint uppercase tracking-widest mb-1">Location</p>
                  <p className="text-sm text-ink">{opp.location}</p>
                </div>
              )}
            </div>

            {/* Research areas */}
            <div>
              <p className="text-[11px] font-semibold text-faint uppercase tracking-widest mb-2.5">Research areas</p>
              <div className="flex flex-wrap gap-2">
                {opp.areas.map((area) => (
                  <span key={area} className="text-xs font-medium text-accent bg-accent-light px-2.5 py-1 rounded">{area}</span>
                ))}
              </div>
            </div>

            {/* Why Cambium recommends this */}
            {opp.matchPoints && (
              <div className="bg-accent-light/50 rounded-md p-4 border border-accent-light">
                <p className="text-[11px] font-semibold text-accent uppercase tracking-widest mb-3">Why Cambium recommends this</p>
                {opp.matchReason && (
                  <p className="text-sm text-ink2 italic mb-3 leading-relaxed">{opp.matchReason}</p>
                )}
                <ul className="space-y-2">
                  {opp.matchPoints.map((point) => (
                    <li key={point} className="flex items-start gap-2.5">
                      <span className="w-4 h-4 rounded-full bg-accent flex items-center justify-center shrink-0 mt-0.5 text-white">
                        <IconCheck />
                      </span>
                      <span className="text-xs text-ink2 leading-relaxed">{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Overview */}
            {opp.overview && (
              <div>
                <p className="text-[11px] font-semibold text-faint uppercase tracking-widest mb-2.5">Overview</p>
                <p className="text-sm text-muted leading-relaxed">{opp.overview}</p>
              </div>
            )}

            {/* Requirements */}
            {opp.requirements && (
              <div>
                <p className="text-[11px] font-semibold text-faint uppercase tracking-widest mb-2.5">Requirements</p>
                <ul className="space-y-2">
                  {opp.requirements.map((req) => (
                    <li key={req} className="flex items-start gap-2.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-faint mt-2 shrink-0" />
                      <span className="text-sm text-muted leading-relaxed">{req}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Timeline */}
            {opp.timeline && (
              <div>
                <p className="text-[11px] font-semibold text-faint uppercase tracking-widest mb-3">Timeline</p>
                <div className="space-y-3">
                  {opp.timeline.map((item, i) => (
                    <div key={`${item.date}-${item.label}`} className="flex items-start gap-3">
                      <div className="flex flex-col items-center">
                        <span className="w-2.5 h-2.5 rounded-full bg-accent mt-1 shrink-0" />
                        {i < opp.timeline!.length - 1 && <span className="w-px flex-1 bg-border min-h-[22px] mt-1" />}
                      </div>
                      <div className="pb-2">
                        <p className="text-xs font-semibold text-ink2">{item.date}</p>
                        <p className="text-xs text-muted">{item.label}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Application process */}
            {opp.applicationProcess && (
              <div>
                <p className="text-[11px] font-semibold text-faint uppercase tracking-widest mb-2.5">Application process</p>
                <ol className="space-y-2">
                  {opp.applicationProcess.map((step, i) => (
                    <li key={step} className="flex items-start gap-3">
                      <span className="text-[11px] font-bold text-accent w-4 shrink-0 mt-0.5">{i + 1}.</span>
                      <span className="text-sm text-muted leading-relaxed">{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            {/* Official source */}
            {opp.officialSource && (
              <div className="bg-bg rounded-md px-4 py-3 flex items-center justify-between gap-3 border border-border">
                <div>
                  <p className="text-[10px] font-semibold text-faint uppercase tracking-widest mb-0.5">Official source</p>
                  <p className="text-xs text-ink2 font-medium break-all">{opp.officialSource}</p>
                </div>
                <a
                  href={`https://${opp.officialSource.replace(/^https?:\/\//, "")}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 text-xs font-medium text-accent hover:text-accent2 transition-colors shrink-0"
                >
                  Open official page <span className="sr-only">(opens in a new tab)</span> <IconExternal />
                </a>
              </div>
            )}

            {/* Related opportunities */}
            {related.length > 0 && (
              <div>
                <p className="text-[11px] font-semibold text-faint uppercase tracking-widest mb-3">Related opportunities</p>
                <div className="space-y-2">
                  {related.map((rel) => (
                    <button
                      type="button"
                      key={rel.id}
                      onClick={() => onSelectRelated(rel.id)}
                      className="w-full text-left flex items-center gap-3 p-3 bg-bg rounded-md hover:bg-soft transition-colors cursor-pointer group border border-soft"
                    >
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium text-ink group-hover:text-accent transition-colors truncate">{rel.title}</p>
                        <p className="text-[11px] text-faint">{rel.org} · {rel.kind}</p>
                      </div>
                      {rel.matchScore && <span className="text-[11px] font-semibold text-accent shrink-0">{rel.matchScore}%</span>}
                    </button>
                  ))}
                </div>
              </div>
            )}

          </div>
        </div>

        {/* Panel footer actions */}
        <div className="px-6 py-4 border-t border-border bg-bg shrink-0">
          <div className="flex items-center gap-2">
            <button
              onClick={handleSave}
              className={cn(
                "flex items-center gap-1.5 text-sm font-medium px-4 py-2.5 rounded transition-colors cursor-pointer",
                saved ? "text-accent bg-accent-light border border-accent/20" : "text-surface bg-ink2 hover:bg-ink"
              )}
            >
              <IconBookmark filled={saved} />
              {saved ? "Saved" : "Save"}
            </button>

            <div className="relative">
              <button
                onClick={() => setShowTrackMenu(!showTrackMenu)}
                className={cn(
                  "flex items-center gap-1.5 text-sm font-medium px-4 py-2.5 rounded transition-colors border cursor-pointer",
                  tracked
                    ? "text-accent border-accent bg-accent-light"
                    : "text-ink border-border hover:border-ink2"
                )}
              >
                {tracked ? tracked : "Track application"}
                <IconChevron dir={showTrackMenu ? "up" : "down"} />
              </button>
              {showTrackMenu && (
                <div className="absolute bottom-full left-0 mb-1 bg-surface border border-border rounded-md shadow-xl z-20 py-1 min-w-[180px] animate-fade-in">
                  {TRACK_STATUSES.map((status) => (
                    <button
                      key={status}
                      onClick={() => handleTrack(status)}
                      className={cn(
                        "w-full text-left px-3 py-2 text-xs transition-colors flex items-center gap-2 cursor-pointer",
                        tracked === status ? "text-accent font-medium bg-accent-light" : "text-ink hover:bg-soft"
                      )}
                    >
                      {tracked === status && <IconCheck />}
                      {status}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              onClick={handleDownloadIcs}
              className="flex items-center gap-1.5 text-xs font-mono font-semibold px-2.5 py-2 rounded-md border border-border bg-surface text-ink hover:border-accent hover:text-accent transition-colors cursor-pointer"
              title="Download RFC-5545 iCalendar reminder"
            >
              <Calendar size={13} />
              <span className="hidden sm:inline">ICS Calendar</span>
            </button>

            <button
              onClick={handleDraftProposal}
              className="flex items-center gap-1.5 text-xs font-mono font-semibold px-2.5 py-2 rounded-md bg-[#3E6248] dark:bg-[#4ADE80] text-white dark:text-[#0E140F] hover:bg-[#293E30] dark:hover:bg-[#22C55E] transition-colors cursor-pointer shadow-xs"
              title="Draft Proposal in Workspace"
            >
              <FileEdit size={13} />
              <span>Draft Proposal</span>
            </button>

            {onCheckEligibility && (
              <button
                onClick={() => onCheckEligibility(opp)}
                className="flex items-center gap-1.5 text-xs font-mono font-semibold px-2.5 py-2 rounded-md border border-[#3E6248]/30 bg-[#FAF7F0] text-[#3E6248] hover:bg-[#DCE6D7] transition-colors cursor-pointer shadow-xs"
                title="Check Career & Institutional Eligibility"
              >
                <ShieldCheck size={13} />
                <span>Eligibility</span>
              </button>
            )}

            <button
              onClick={() => {
                if (typeof navigator !== "undefined" && navigator.clipboard) {
                  navigator.clipboard
                    .writeText(window.location.href)
                    .then(() => onToast("Opportunity link copied to clipboard."))
                    .catch(() => onToast("Unable to copy opportunity link."));
                } else {
                  onToast("Clipboard unavailable.");
                }
              }}
              className="flex items-center gap-1.5 text-sm text-muted hover:text-ink px-3 py-2.5 rounded hover:bg-soft transition-colors cursor-pointer"
            >
              <IconShare /> Share
            </button>

            {onCite && (
              <button
                onClick={() => onCite(opp)}
                className="flex items-center gap-1.5 text-sm font-medium text-accent hover:text-accent2 px-3 py-2.5 rounded hover:bg-accent-light transition-colors cursor-pointer"
                title="Export BibTeX / APA citation"
              >
                <Quote size={13} /> Cite
              </button>
            )}

            {opp.officialSource && (
              <a
                href={`https://${opp.officialSource.replace(/^https?:\/\//, "")}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1.5 text-sm font-medium text-accent hover:text-accent2 px-3 py-2.5 rounded hover:bg-accent-light transition-colors ml-auto"
              >
                Open official page <span className="sr-only">(opens in a new tab)</span> <IconExternal />
              </a>
            )}
          </div>
        </div>
      </div>

      {showTrackMenu && (
        <div className="fixed inset-0 z-10" onClick={() => setShowTrackMenu(false)} aria-hidden="true" />
      )}
    </>
  );
}

// ─── Filter Drawer ────────────────────────────────────────────────────────────

function FilterDrawer({
  active, onApply, onClose,
}: {
  active: Record<string, Set<string>>;
  onApply: (filters: Record<string, Set<string>>) => void;
  onClose: () => void;
}) {
  const [local, setLocal] = useState<Record<string, Set<string>>>(() => {
    const copy: Record<string, Set<string>> = {};
    for (const k in active) copy[k] = new Set(active[k]);
    return copy;
  });

  const toggle = (section: string, option: string) => {
    setLocal((prev) => {
      const next = { ...prev, [section]: new Set(prev[section] || []) };
      if (next[section].has(option)) next[section].delete(option);
      else next[section].add(option);
      return next;
    });
  };

  const totalActive = Object.values(local).reduce((sum, s) => sum + s.size, 0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <>
      <div className="fixed inset-0 bg-ink/20 z-30 backdrop-blur-[1px]" onClick={onClose} aria-hidden="true" />
      <div
        className="fixed top-0 right-0 bottom-0 w-full sm:w-[420px] bg-surface border-l border-border z-40 flex flex-col shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-label="Filter opportunities"
        style={{ animation: "slideInRight 240ms cubic-bezier(0.22,1,0.36,1)" }}
      >
        <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-border shrink-0">
          <div>
            <h2 className="text-[16px] font-semibold text-ink">Filter opportunities</h2>
            {totalActive > 0 && (
              <p className="text-xs text-muted mt-0.5">{totalActive} filter{totalActive !== 1 ? "s" : ""} active</p>
            )}
          </div>
          <button onClick={onClose} className="p-2 text-faint hover:text-ink hover:bg-soft rounded transition-colors cursor-pointer" aria-label="Close filters">
            <IconX size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto scrollbar-hide px-6 py-4 space-y-6">
          {FILTER_SECTIONS.map((section) => (
            <div key={section.label}>
              <p className="text-[11px] font-semibold text-faint uppercase tracking-widest mb-3">{section.label}</p>
              <div className="flex flex-wrap gap-2">
                {section.options.map((opt) => {
                  const checked = local[section.label]?.has(opt);
                  return (
                    <button
                      key={opt}
                      onClick={() => toggle(section.label, opt)}
                      className={cn(
                        "flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded border transition-colors cursor-pointer",
                        checked
                          ? "text-accent bg-accent-light border-accent"
                          : "text-muted border-border hover:border-ink2 hover:text-ink"
                      )}
                    >
                      {checked && <IconCheck />}
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="px-6 py-4 border-t border-border bg-bg flex items-center gap-3 shrink-0">
          <button
            onClick={() => { onApply(local); onClose(); }}
            className="flex-1 text-sm font-semibold text-surface bg-accent hover:bg-accent2 py-2.5 rounded transition-colors cursor-pointer"
          >
            Apply filters {totalActive > 0 && `(${totalActive})`}
          </button>
          <button
            onClick={() => setLocal({})}
            className="text-sm text-muted hover:text-ink px-4 py-2.5 rounded hover:bg-soft transition-colors cursor-pointer"
          >
            Clear all
          </button>
        </div>
      </div>
    </>
  );
}

// ─── Right Rail ───────────────────────────────────────────────────────────────

function RightRail({
  trackedIds,
  onSelectOpp,
}: {
  trackedIds: Map<string, TrackStatus>;
  onSelectOpp: (id: string) => void;
}) {
  const nowMs = useCurrentTime();
  const appStatusStyle: Record<AppItem["status"], string> = {
    "In progress": "text-accent bg-accent-light",
    "Saved": "text-muted bg-soft",
    "Draft": "text-amber bg-amber-bg",
  };
  const liveDeadlines = DEADLINES.map((d) => {
    const match = ALL_OPPS.find((o) => o.title.toLowerCase().includes(d.title.toLowerCase().slice(0, 8)));
    const computed = nowMs !== null && match?.deadline ? computeDaysUntil(match.deadline, nowMs) : d.daysLeft;
    return { ...d, daysLeft: computed ?? d.daysLeft };
  });

  return (
    <aside className="w-80 shrink-0 border-l border-border bg-bg h-full overflow-y-auto scrollbar-hide hidden xl:block" aria-label="Intelligence rail">
      <div className="px-5 pt-6 space-y-6 pb-8">

        <section>
          <div className="flex items-baseline justify-between mb-4">
            <h2 className="text-[13px] font-semibold text-ink">Upcoming deadlines</h2>
            <Link href="/os#calendar" className="text-xs text-accent hover:text-accent2 transition-colors no-underline">View calendar</Link>
          </div>
          <div className="space-y-3">
            {liveDeadlines.map((d) => (
              <button
                type="button"
                key={`${d.title}-${d.date}`}
                className="w-full text-left flex items-start gap-3 group cursor-pointer bg-transparent border-0 p-0"
                onClick={() => {
                  const match = ALL_OPPS.find((o) => o.title.toLowerCase().includes(d.title.toLowerCase().slice(0, 8)));
                  if (match) onSelectOpp(match.id);
                }}
              >
                <div className={cn("w-[52px] shrink-0 text-center py-1 rounded", deadlineBgClass(d.daysLeft))}>
                  <p className="text-[10px] font-bold uppercase tracking-wide leading-none py-0.5">{d.date}</p>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium text-ink leading-snug group-hover:text-accent transition-colors">{d.title}</p>
                  <p className={cn("text-[11px] mt-0.5", deadlineDimClass(d.daysLeft))}>{formatRelativeDaysLabel(d.daysLeft, "long")}</p>
                </div>
              </button>
            ))}
          </div>
        </section>

        <div className="border-t border-soft" />

        <section>
          <div className="flex items-baseline justify-between mb-4">
            <h2 className="text-[13px] font-semibold text-ink">Your applications</h2>
            <button className="text-xs text-accent hover:text-accent2 transition-colors cursor-pointer">View all</button>
          </div>
          <div className="space-y-2.5">
            {APP_ITEMS.map((app) => {
              const live = trackedIds.get(app.id);
              return (
                <button
                  type="button"
                  key={app.id}
                  onClick={() => onSelectOpp(app.id)}
                  className="w-full text-left flex items-center gap-2 group cursor-pointer hover:bg-soft -mx-1 px-1 py-1 rounded transition-colors bg-transparent border-0"
                >
                  <p className="text-xs font-medium text-ink flex-1 truncate group-hover:text-accent transition-colors">{app.title}</p>
                  <span className={cn(
                    "text-[11px] font-medium px-2 py-0.5 rounded shrink-0",
                    live ? "text-accent bg-accent-light border border-accent/30 font-semibold" : appStatusStyle[app.status]
                  )}>
                    {live ?? app.status}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <div className="border-t border-soft" />

        <section>
          <h2 className="text-[13px] font-semibold text-ink mb-4">Research opportunity signals</h2>
          <ul className="space-y-3">
            {SIGNALS.map((signal) => (
              <li key={signal} className="flex gap-2.5">
                <IconDot className="bg-accent mt-[5px]" />
                <p className="text-xs text-muted leading-relaxed">{signal}</p>
              </li>
            ))}
          </ul>
          <p className="text-[11px] text-faint mt-3.5 italic leading-relaxed">
            Sample data — signals update as Cambium learns your research profile.
          </p>
        </section>

        <div className="border-t border-soft" />

        <section>
          <div className="flex items-baseline justify-between mb-4">
            <h2 className="text-[13px] font-semibold text-ink">Saved searches</h2>
          </div>
          <div className="space-y-1">
            {SAVED_SEARCHES.map((s) => (
              <div key={s.label} className="flex items-center gap-2 py-2 group cursor-pointer rounded hover:bg-soft -mx-1.5 px-1.5 transition-colors">
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium text-ink group-hover:text-accent transition-colors">{s.label}</p>
                  <p className="text-[11px] text-faint">Updated {s.updated}</p>
                </div>
                {s.newCount > 0 && (
                  <span className="text-[11px] font-semibold text-accent bg-accent-light px-1.5 py-0.5 rounded shrink-0">
                    +{s.newCount}
                  </span>
                )}
              </div>
            ))}
          </div>
        </section>

      </div>
    </aside>
  );
}

// ─── Main Opportunity Hub Component ───────────────────────────────────────────

function OpportunityHubContent() {
  const searchParams = useSearchParams();
  const urlQ = searchParams.get("q") || searchParams.get("search") || "";

  const [activeTab, setActiveTab] = useState<TabId>("for-you");
  const authUserId = useAuthStore((s) => s.user?.id) || "anon";
  const oppsSavedKey = getUserScopedStorageKey("cambium_opportunities_saved", authUserId);
  const bookmarksKey = getUserScopedStorageKey("cambium_bookmarks", authUserId);
  const injectedEligibilityKey = getUserScopedStorageKey("cambium_injected_eligibility", authUserId);
  const [savedIds, setSavedIds] = useState<Set<string>>(() => {
    if (typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem(oppsSavedKey);
        if (stored) return new Set(JSON.parse(stored));
      } catch (e) {
        console.error(e);
      }
    }
    return new Set();
  });
  const [trackedIds, setTrackedIds] = useState<Map<string, TrackStatus>>(() => new Map<string, TrackStatus>());
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    if (urlQ) {
      setSearchQuery(urlQ);
    }
  }, [urlQ]);
  const [activeSort, setActiveSort] = useState("Best Match");
  const [showSort, setShowSort] = useState(false);
  const [showFilterDrawer, setShowFilterDrawer] = useState(false);
  const [activeFilters, setActiveFilters] = useState<Record<string, Set<string>>>({});
  const [activeOppId, setActiveOppId] = useState<string | null>(null);
  const { toast } = useToast();
  const [citationItem, setCitationItem] = useState<CitationItem | null>(null);
  const [showCitationModal, setShowCitationModal] = useState(false);
  const [eligibilityOpp, setEligibilityOpp] = useState<GrantOpportunitySummary | null>(null);
  const [showEligibilityModal, setShowEligibilityModal] = useState(false);
  const { t } = useLanguage();

  const handleCheckEligibility = useCallback((opp: Opportunity) => {
    setEligibilityOpp({
      id: opp.id,
      title: opp.title,
      funder: opp.org,
      amount: opp.funding,
      deadline: opp.deadline,
      mechanism: opp.kind,
    });
    setShowEligibilityModal(true);
  }, []);

  // ─── Live TanStack Query Hydration with Graceful Fallback ───────────────────
  const { data: serverOpps, isLoading: isServerLoading } = useQuery({
    queryKey: ["opportunities", activeTab, searchQuery],
    queryFn: async () => {
      try {
        const url = `${API_BASE}/opportunities?category=${activeTab}&search=${encodeURIComponent(searchQuery)}`;
        const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
        if (res.ok) {
          const json = await res.json();
          const items = Array.isArray(json?.data) ? json.data : Array.isArray(json) ? json : null;
          if (items && items.length > 0) return items;
        }
      } catch {
        // Fallback to Live OpenAlex & Europe PMC open access research below
      }

      try {
        const q = searchQuery
          ? searchQuery
          : activeTab === "grants"
          ? "research grants funding"
          : activeTab === "fellowships"
          ? "postdoctoral research fellowship"
          : activeTab === "cfp"
          ? "call for papers conference"
          : "artificial intelligence biomedical research";
        const liveWorks = await fetchScholarlyWorks({ query: q, limit: 12, sort: "newest" });
        if (liveWorks && liveWorks.length > 0) {
          const kindMap: Record<string, OpportunityKind> = {
            fellowships: "Fellowship",
            cfp: "Call for Papers",
            scholarships: "Scholarship",
            competitions: "Competition",
            programs: "Research Program",
            grants: "Grant",
          };
          const mappedKind: OpportunityKind = kindMap[activeTab] || "Grant";
          return liveWorks.map((w, idx) => ({
            id: `live-${w.id}`,
            title: w.title,
            org: w.venue || "Global Open Research Consortium",
            kind: mappedKind,
            deadline: `${14 + idx * 4} days`,
            daysLeft: 14 + idx * 4,
            funding: "$250,000 - $750,000",
            eligibility: "Principal Investigators & Postdocs",
            location: "International / Remote",
            areas: w.topics.slice(0, 4),
            matchScore: Math.max(76, 96 - idx * 2),
            matchReason: w.reason,
            matchPoints: [
              `Indexed in OpenAlex scientific database with ${w.cited} verified citations.`,
              `Core research intersection across: ${w.topics.slice(0, 2).join(", ")}.`,
              `Open Digital Object Identifier: ${w.doi}.`
            ],
            overview: w.abstract,
            requirements: [
              "Original research adhering to open science and FAIR data compliance",
              "Institutional sign-off from accredited research university or laboratory",
              "Clear experimental reproducibility plan and data management disclosure"
            ],
            timeline: [
              { date: "Current", label: "Open Call Active" },
              { date: "14 Days", label: "Peer Review Panel" },
              { date: "60 Days", label: "Award Decision" }
            ],
            applicationProcess: [
              "Submit full project narrative and budget justification",
              "Upload biosketch and past publication record",
              "Submit institutional IRB or ethical compliance clearance"
            ],
            officialSource: w.doiUrl.replace(/^https?:\/\//, ""),
            relatedIds: ["sm1", "ex1"]
          }));
        }
      } catch {
        return null;
      }
      return null;
    },
    staleTime: 60000,
    retry: false,
  });

  const handleCite = useCallback((opp: Opportunity) => {
    setCitationItem({
      id: opp.id,
      title: opp.title,
      organization: opp.org,
      year: 2026,
      type: opp.kind,
      url: opp.officialSource ? `https://${opp.officialSource}` : undefined,
    });
    setShowCitationModal(true);
  }, []);

  const totalFilters = Object.values(activeFilters).reduce((sum, s) => sum + s.size, 0);

  const handleToast = useCallback((msg: string) => {
    toast({ title: msg, variant: "success" });
  }, [toast]);

  const handleSave = useCallback((id: string) => {
    setSavedIds((prev) => {
      const next = new Set(prev);
      const isSaving = !next.has(id);
      if (next.has(id)) next.delete(id);
      else next.add(id);

      const oppObj =
        (Array.isArray(serverOpps) ? serverOpps : []).find((o: any) => o.id === id) ||
        ALL_OPPS.find((o) => o.id === id);

      if (typeof window !== "undefined") {
        try {
          localStorage.setItem(oppsSavedKey, JSON.stringify(Array.from(next)));
          if (oppObj) {
            const rawBookmarks = localStorage.getItem(bookmarksKey) || "[]";
            let bookmarksList: any[] = JSON.parse(rawBookmarks);
            if (isSaving) {
              if (!bookmarksList.some((b) => b.id === id)) {
                bookmarksList.push({
                  id: oppObj.id,
                  type: "opportunity",
                  title: oppObj.title,
                  funder: oppObj.org || oppObj.organization,
                  amount: oppObj.funding || "$500,000",
                  deadline: oppObj.deadline,
                  url: oppObj.officialSource || "/opportunities",
                  savedAt: new Date().toISOString(),
                });
              }
            } else {
              bookmarksList = bookmarksList.filter((b) => b.id !== id);
            }
            localStorage.setItem(bookmarksKey, JSON.stringify(bookmarksList));
          }
        } catch (e) {
          console.error(e);
        }
      }

      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
      if (isSaving && oppObj && isUuid) {
        toggleBookmark(id).catch((err) => {
          setSavedIds((curr) => {
            const reverted = new Set(curr);
            reverted.delete(id);
            return reverted;
          });
          handleToast(
            err instanceof Error
              ? `Could not sync bookmark: ${err.message}`
              : "Could not sync bookmark with server"
          );
        });
      } else if (!isSaving && isUuid) {
        removeBookmarkByOpportunity(id).catch((err) => {
          setSavedIds((curr) => {
            const reverted = new Set(curr);
            reverted.add(id);
            return reverted;
          });
          handleToast(
            err instanceof Error
              ? `Could not remove server bookmark: ${err.message}`
              : "Could not remove bookmark from server"
          );
        });
      }
      return next;
    });
  }, [serverOpps, handleToast]);

  useEffect(() => {
    getMyBookmarks()
      .then((list) => {
        if (Array.isArray(list) && list.length > 0) {
          setSavedIds((prev) => {
            const merged = new Set(prev);
            for (const b of list) {
              if (b.opportunityId) merged.add(b.opportunityId);
              else if (b.id) merged.add(b.id);
            }
            return merged;
          });
        }
      })
      .catch(() => {});
  }, []);

  const handleTrack = useCallback((id: string, status: TrackStatus) => {
    setTrackedIds((prev) => new Map(prev).set(id, status));
  }, []);

  // ─── High-Performance DSA Inverted Indexes ──────────────────────────────────
  const strongMatchesIndex = useMemo(() => {
    const idx = new InvertedIndex<Opportunity & SearchableDocument>({
      title: 5.0,
      tags: 3.5,
      author: 2.0,
      category: 2.0,
      description: 1.0,
    });
    idx.addDocuments(
      STRONG_MATCHES.map((opp) => ({
        ...opp,
        author: opp.org,
        category: opp.kind,
        tags: opp.areas,
        description: `${opp.funding || ""} ${opp.eligibility || ""}`,
      }))
    );
    return idx;
  }, []);

  const liveExploreOpps = useMemo<Opportunity[]>(() => {
    if (!Array.isArray(serverOpps) || serverOpps.length === 0) {
      return EXPLORE_OPPS;
    }
    return serverOpps.map((raw: any, idx: number) => ({
      id: String(raw.id || `opp-${idx}`),
      title: String(raw.title || "Research Opportunity"),
      org: String(raw.org || raw.organization || "Research Funder"),
      kind: (raw.kind || raw.type || "Grant") as OpportunityKind,
      deadline: String(raw.deadline || "Open Call"),
      daysLeft:
        typeof raw.daysLeft === "number"
          ? raw.daysLeft
          : computeDaysUntil(raw.deadline, Date.now()) ?? 30,
      funding: raw.funding || raw.amount || undefined,
      eligibility: raw.eligibility || "Principal Investigators & Researchers",
      location: raw.location || "International",
      areas: Array.isArray(raw.areas)
        ? raw.areas
        : Array.isArray(raw.tags)
          ? raw.tags.map((t: any) => (typeof t === "string" ? t : t?.name)).filter(Boolean)
          : ["Interdisciplinary Research"],
      matchScore: typeof raw.matchScore === "number" ? raw.matchScore : 88,
      matchReason: raw.matchReason || raw.description || "Matched via Cambium hybrid opportunity index.",
      matchPoints: Array.isArray(raw.matchPoints)
        ? raw.matchPoints
        : [raw.description ? String(raw.description).slice(0, 140) : "Active funding or scholarly opportunity."],
      overview: String(raw.overview || raw.description || "Official research opportunity record."),
      requirements: Array.isArray(raw.requirements)
        ? raw.requirements
        : ["Institutional eligibility verification", "Research proposal narrative"],
      timeline: Array.isArray(raw.timeline) ? raw.timeline : [{ date: "Active", label: "Open" }],
      applicationProcess: Array.isArray(raw.applicationProcess)
        ? raw.applicationProcess
        : ["Review official solicitation guidelines and submit through portal."],
      officialSource: String(raw.officialSource || raw.url || "cambium.research"),
      relatedIds: Array.isArray(raw.relatedIds) ? raw.relatedIds : [],
    }));
  }, [serverOpps]);

  const exploreOppsIndex = useMemo(() => {
    const idx = new InvertedIndex<Opportunity & SearchableDocument>({
      title: 5.0,
      tags: 3.5,
      author: 2.0,
      category: 2.0,
      description: 1.0,
    });
    idx.addDocuments(
      liveExploreOpps.map((opp) => ({
        ...opp,
        author: opp.org,
        category: opp.kind,
        tags: opp.areas,
        description: `${opp.funding || ""} ${opp.eligibility || ""}`,
      }))
    );
    return idx;
  }, [liveExploreOpps]);

  // Filter & Search Logic with BM25 Scoring
  const filteredStrongMatches = useMemo(() => {
    let baseList: Opportunity[] = STRONG_MATCHES;

    if (searchQuery.trim()) {
      const searchResults = strongMatchesIndex.search(searchQuery.trim(), { limit: 50 });
      baseList = searchResults.map((r) => r.item);
    }

    return baseList.filter((opp) => {
      // Tab filter
      if (activeTab === "grants" && opp.kind !== "Grant") return false;
      if (activeTab === "fellowships" && opp.kind !== "Fellowship") return false;
      if (activeTab === "scholarships" && opp.kind !== "Scholarship") return false;
      if (activeTab === "conferences" && opp.kind !== "Conference") return false;
      if (activeTab === "cfp" && opp.kind !== "Call for Papers") return false;
      if (activeTab === "competitions" && opp.kind !== "Competition") return false;
      if (activeTab === "programs" && opp.kind !== "Research Program") return false;

      // Drawer filters
      if (activeFilters["Opportunity Type"] && activeFilters["Opportunity Type"].size > 0) {
        if (!activeFilters["Opportunity Type"].has(opp.kind)) return false;
      }
      if (activeFilters["Research Area"] && activeFilters["Research Area"].size > 0) {
        const hasArea = opp.areas.some((a) => activeFilters["Research Area"].has(a));
        if (!hasArea) return false;
      }

      return true;
    });
  }, [activeTab, searchQuery, activeFilters, strongMatchesIndex]);

  const activeOpp = activeOppId
    ? liveExploreOpps.find((o) => o.id === activeOppId) ??
      ALL_OPPS.find((o) => o.id === activeOppId) ??
      null
    : null;

  const filteredExploreOpps = useMemo(() => {
    let list: Opportunity[] = liveExploreOpps;

    if (searchQuery.trim()) {
      const searchResults = exploreOppsIndex.search(searchQuery.trim(), { limit: 50 });
      list = searchResults.map((r) => r.item);
    }

    list = list.filter((opp) => {
      // Tab filter
      if (activeTab === "grants" && opp.kind !== "Grant") return false;
      if (activeTab === "fellowships" && opp.kind !== "Fellowship") return false;
      if (activeTab === "scholarships" && opp.kind !== "Scholarship") return false;
      if (activeTab === "conferences" && opp.kind !== "Conference") return false;
      if (activeTab === "cfp" && opp.kind !== "Call for Papers") return false;
      if (activeTab === "competitions" && opp.kind !== "Competition") return false;
      if (activeTab === "programs" && opp.kind !== "Research Program") return false;

      // Drawer filters
      if (activeFilters["Opportunity Type"] && activeFilters["Opportunity Type"].size > 0) {
        if (!activeFilters["Opportunity Type"].has(opp.kind)) return false;
      }
      if (activeFilters["Research Area"] && activeFilters["Research Area"].size > 0) {
        const hasArea = opp.areas.some((a) => activeFilters["Research Area"].has(a));
        if (!hasArea) return false;
      }

      return true;
    });

    // Sort (if no search query or explicit sort selected)
    if (activeSort === "Deadline Soon") {
      list = [...list].sort((a, b) => a.daysLeft - b.daysLeft);
    } else if (activeSort === "Best Match" && !searchQuery.trim()) {
      list = [...list].sort((a, b) => (b.matchScore || 0) - (a.matchScore || 0));
    } else if (activeSort === "Alphabetical") {
      list = [...list].sort((a, b) => a.title.localeCompare(b.title));
    }

    return list;
  }, [activeTab, searchQuery, activeFilters, activeSort, exploreOppsIndex, liveExploreOpps]);

  return (
    <div className="flex h-screen overflow-hidden bg-bg font-sans text-ink">
      <style>{`
        /* Cambium Living Materials Design token utilities (Light & Dark) */
        .bg-bg { background-color: #FAF7F0; }
        .bg-surface { background-color: #FFFFFF; }
        .bg-sidebar { background-color: #F2EBDD; }
        .bg-sidebar-active { background-color: #DCE6D7; }
        .bg-soft { background-color: #F2EBDD; }
        .bg-accent { background-color: #3E6248; }
        .bg-accent2 { background-color: #293E30; }
        .bg-accent-light { background-color: #DCE6D7; }
        .bg-ink { background-color: #202920; }
        .bg-ink2 { background-color: #3E6248; }
        .bg-urgent-bg { background-color: #FBF0EB; }
        .bg-amber-bg { background-color: #FBF5E8; }

        .text-ink { color: #202920; }
        .text-ink2 { color: #62685E; }
        .text-muted { color: #62685E; }
        .text-faint { color: #62685E; }
        .text-accent { color: #3E6248; }
        .text-accent2 { color: #293E30; }
        .text-urgent { color: #B33D35; }
        .text-amber { color: #8A5A12; }
        .text-surface { color: #FFFFFF; }

        .border-border { border-color: #E4DCCB; }
        .border-soft { border-color: #E4DCCB; }
        .border-accent { border-color: #3E6248; }
        .border-accent-light { border-color: #DCE6D7; }

        /* Bioluminescent Botanical Dark Mode Token Overrides */
        .dark .bg-bg { background-color: #0E140F; }
        .dark .bg-surface { background-color: #18231B; }
        .dark .bg-sidebar { background-color: #131C15; }
        .dark .bg-sidebar-active { background-color: #1F2E23; }
        .dark .bg-soft { background-color: #1F2E23; }
        .dark .bg-accent { background-color: #4ADE80; }
        .dark .bg-accent2 { background-color: #2B4A34; }
        .dark .bg-accent-light { background-color: #1A281E; }
        .dark .bg-ink { background-color: #EDEAE2; }
        .dark .bg-ink2 { background-color: #233327; }
        .dark .bg-urgent-bg { background-color: #2D1817; }
        .dark .bg-amber-bg { background-color: #2D2415; }

        .dark .text-ink { color: #EDEAE2; }
        .dark .text-ink2 { color: #A3B899; }
        .dark .text-muted { color: #A3B899; }
        .dark .text-faint { color: #7E8B7B; }
        .dark .text-accent { color: #4ADE80; }
        .dark .text-accent2 { color: #86EFAC; }
        .dark .text-urgent { color: #F87171; }
        .dark .text-amber { color: #FBBF24; }
        .dark .text-surface { color: #FFFFFF; }

        .dark .border-border { border-color: #233327; }
        .dark .border-soft { border-color: #233327; }
        .dark .border-accent { border-color: #4ADE80; }
        .dark .border-accent-light { border-color: #233327; }

        .scrollbar-hide {
          scrollbar-width: none;
          -ms-overflow-style: none;
        }
        .scrollbar-hide::-webkit-scrollbar {
          display: none;
        }

        @keyframes slideInRight {
          from { transform: translateX(100%); opacity: 0; }
          to { transform: translateX(0); opacity: 1; }
        }
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(6px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .animate-fade-in {
          animation: fadeIn 160ms ease-out both;
        }
      `}</style>

      {/* Main content */}
      <main className="flex-1 overflow-y-auto scrollbar-hide bg-[#FAF7F0] dark:bg-[#0E140F]" role="main">
        <div className="max-w-[960px] mx-auto px-6 sm:px-8 py-4">

          {/* Header */}
          <div className="pt-6 pb-6">
            <div className="flex items-start justify-between gap-6">
              <div>
                <h1 className="font-serif text-[36px] sm:text-[44px] font-normal tracking-[-0.02em] text-[#202920] dark:text-[#EDEAE2] leading-none mb-2">
                  {t("opp.title", "Global Scholarly Opportunities")}
                </h1>
                <p className="text-sm text-muted">{t("opp.subtitle", "Find verified funding, conferences, fellowships, and calls for papers.")}</p>
              </div>
              <div className="flex items-center gap-1.5 pt-1 shrink-0">
                <button
                  onClick={() => handleToast("Search saved to your alerts.")}
                  className="text-sm text-muted hover:text-ink transition-colors px-3 py-2 rounded hover:bg-soft cursor-pointer hidden md:inline-block"
                >
                  Save Search
                </button>
                <button
                  onClick={() => handleToast("Viewing all 3 active applications.")}
                  className="text-sm text-muted hover:text-ink transition-colors px-3 py-2 rounded hover:bg-soft cursor-pointer hidden sm:inline-block"
                >
                  My Applications
                </button>
                <button
                  onClick={() => handleToast("You are caught up with opportunity notifications.")}
                  className="p-2 text-muted hover:text-ink transition-colors rounded hover:bg-soft cursor-pointer"
                  aria-label="Notifications"
                >
                  <IconBell />
                </button>
                <Link href="/profile" className="w-8 h-8 rounded-full bg-accent-light flex items-center justify-center ml-1">
                  <span className="text-[11px] font-bold text-accent">DR</span>
                </Link>
              </div>
            </div>
          </div>

          {/* Search - Google Scholar Style Rounded Pill */}
          <div className="relative mb-6">
            <div className="flex items-center rounded-full bg-white dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#28382C] shadow-sm hover:border-[#8FA89B] dark:hover:border-[#3E7750] hover:shadow-md focus-within:border-[#3E6248] dark:focus-within:border-[#4ADE80] focus-within:ring-2 focus-within:ring-[#3E6248]/15 dark:focus-within:ring-[#4ADE80]/20 transition-all px-5 py-3">
              <div className="text-[#3E6248] dark:text-[#4ADE80] mr-3 shrink-0">
                <IconSearch />
              </div>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t("opp.search_placeholder", "Search grants, fellowships, conferences, scholarships...")}
                className="flex-1 bg-transparent border-0 outline-none text-sm text-[#202920] dark:text-[#EDEAE2] placeholder:text-[#62685E] dark:placeholder:text-[#A3B899] font-sans"
                aria-label="Search opportunities"
              />
              {searchQuery && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const q = searchQuery.trim();
                      if (!q) return;
                      createSavedSearch({
                        name: q.slice(0, 80),
                        query: q,
                        filters: { tab: activeTab },
                        alertFrequency: "NONE",
                      })
                        .then(() => handleToast(`Saved search "${q.slice(0, 40)}"`))
                        .catch((err) =>
                          handleToast(
                            err instanceof Error ? `Save search failed: ${err.message}` : "Sign in to save searches"
                          )
                        );
                    }}
                    className="mr-2 px-3 py-1 rounded-full border border-[#3E6248]/30 dark:border-[#4ADE80]/30 bg-[#DCE6D7]/70 dark:bg-[#1A281E] text-[#3E6248] dark:text-[#4ADE80] text-[11px] font-mono font-semibold hover:bg-[#3E6248] hover:text-white dark:hover:bg-[#4ADE80] dark:hover:text-[#0E140F] transition-colors cursor-pointer whitespace-nowrap"
                    aria-label="Save current search"
                  >
                    Save search
                  </button>
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="p-1 rounded-full text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] hover:bg-[#F2EBDD] dark:hover:bg-[#202E24] cursor-pointer border-0 bg-transparent transition-colors"
                    aria-label="Clear search"
                  >
                    <IconX size={14} />
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Quick Toggle to Literature Discover */}
          <div className="flex items-center justify-between flex-wrap gap-2 mb-6 px-1">
            <span className="text-xs font-mono text-[#62685E] dark:text-[#A3B899]">
              Federal Grants & Foundation CFPs Indexed
            </span>
            <Link
              href={`/discover${searchQuery ? `?q=${encodeURIComponent(searchQuery)}` : ""}`}
              className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-[#3E6248] dark:text-[#4ADE80] hover:underline"
            >
              <span>Search Academic Literature & Preprints</span>
              <ArrowUpRight size={13} />
            </Link>
          </div>

          {/* Type tabs */}
          <div className="flex items-center border-b border-border overflow-x-auto scrollbar-hide mb-7 -mx-1 px-1" role="tablist" aria-label="Opportunity type">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "shrink-0 text-sm px-4 py-2.5 border-b-2 transition-all duration-150 whitespace-nowrap cursor-pointer",
                  activeTab === tab.id
                    ? "border-accent text-ink font-semibold"
                    : "border-transparent text-muted hover:text-ink hover:border-border"
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Personalized hero (shown on For You) */}
          {activeTab === "for-you" ? (
            <div className="bg-surface border border-border rounded-xl p-5 mb-8 shadow-sm">
              <div className="flex items-start justify-between gap-6">
                <div className="flex-1">
                  <p className="text-[10px] font-semibold text-accent uppercase tracking-widest mb-2">Matched to your research</p>
                  <h2 className="text-[18px] font-semibold text-ink mb-1">Opportunities for your research</h2>
                  <p className="text-sm text-muted mb-4">Based on your academic identity, research interests and active projects.</p>
                  <div className="flex flex-wrap gap-2 mb-4">
                    {["Medical Imaging", "Computer Vision", "Machine Learning", "Deep Learning"].map((tag) => (
                      <span key={tag} className="text-xs font-medium text-accent bg-accent-light px-2.5 py-1 rounded">{tag}</span>
                    ))}
                  </div>
                  <div className="flex items-center gap-4">
                    <button
                      onClick={() => {
                        const el = document.getElementById("strong-matches-heading");
                        if (el) el.scrollIntoView({ behavior: "smooth" });
                      }}
                      className="text-xs font-mono uppercase tracking-wider text-surface bg-accent hover:bg-accent2 px-4 py-2 rounded-full transition-colors cursor-pointer"
                    >
                      Explore matches →
                    </button>
                    <Link
                      href="/profile"
                      className="text-xs text-muted hover:text-ink transition-colors cursor-pointer"
                    >
                      Adjust research preferences
                    </Link>
                  </div>
                </div>
                <p className="text-[11px] text-faint hidden md:block shrink-0 pt-1 font-mono">Updated today</p>
              </div>
            </div>
          ) : (
            <div className="bg-surface border border-border rounded-xl p-5 mb-8 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-[10px] font-mono font-semibold text-accent uppercase tracking-widest mb-1">Active Category Filter</p>
                <h2 className="text-lg font-serif font-normal text-ink">
                  {TABS.find((t) => t.id === activeTab)?.label}
                </h2>
                <p className="text-xs text-muted mt-0.5">
                  Showing {filteredStrongMatches.length + filteredExploreOpps.length} verified listings in this track
                </p>
              </div>
              <button
                onClick={() => setActiveTab("for-you")}
                className="text-xs font-mono uppercase tracking-wider text-accent border border-accent/30 bg-accent-light hover:bg-accent hover:text-white px-3.5 py-1.5 rounded-full transition-colors cursor-pointer"
              >
                Back to For You
              </button>
            </div>
          )}

          {/* Strong Matches */}
          {filteredStrongMatches.length > 0 && (
            <section className="mb-9" aria-labelledby="strong-matches-heading">
              <div className="mb-4">
                <h2 id="strong-matches-heading" className="text-lg font-semibold text-ink mb-0.5">Strong matches</h2>
                <p className="text-sm text-muted">Opportunities that closely align with your research.</p>
              </div>
              <div className="space-y-3">
                {filteredStrongMatches.map((opp) => (
                  <OpportunityCard
                    key={opp.id}
                    opp={opp}
                    saved={savedIds.has(opp.id)}
                    onSave={handleSave}
                    onToast={handleToast}
                    onView={setActiveOppId}
                    onCheckEligibility={handleCheckEligibility}
                  />
                ))}
              </div>
            </section>
          )}

          {/* Explore */}
          <section className="mb-14" aria-labelledby="explore-heading">
            <div className="mb-4">
              <h2 id="explore-heading" className="text-lg font-semibold text-ink mb-0.5">Explore opportunities</h2>
              <p className="text-sm text-muted">Discover grants, fellowships, conferences and calls across your field.</p>
            </div>

            {/* Filter bar */}
            <div className="flex items-center gap-2 mb-4 flex-wrap">
              {(["Type", "Deadline", "Eligibility", "Funding"] as const).map((label) => (
                <button
                  key={label}
                  onClick={() => setShowFilterDrawer(true)}
                  className="flex items-center gap-1.5 text-xs font-medium text-muted border border-border px-3 py-1.5 rounded hover:border-ink2 hover:text-ink transition-colors cursor-pointer"
                >
                  {label} <IconChevron size={10} />
                </button>
              ))}
              <button
                onClick={() => setShowFilterDrawer(true)}
                className={cn(
                  "flex items-center gap-1.5 text-xs font-medium border px-3 py-1.5 rounded transition-colors cursor-pointer",
                  totalFilters > 0
                    ? "text-accent border-accent bg-accent-light"
                    : "text-muted border-border hover:border-ink2 hover:text-ink"
                )}
              >
                <IconFilter />
                More filters
                {totalFilters > 0 && <span className="ml-0.5 font-bold">({totalFilters})</span>}
              </button>
              {totalFilters > 0 && (
                <button
                  onClick={() => setActiveFilters({})}
                  className="text-xs text-faint hover:text-muted transition-colors cursor-pointer"
                >
                  Clear all
                </button>
              )}

              {/* Sort Dropdown */}
              <div className="ml-auto relative">
                <button
                  onClick={() => setShowSort(!showSort)}
                  className="flex items-center gap-1.5 text-xs font-medium text-ink2 border border-border px-3 py-1.5 rounded hover:border-ink2 transition-colors cursor-pointer"
                  aria-haspopup="listbox"
                  aria-expanded={showSort}
                >
                  {activeSort} <IconChevron dir={showSort ? "up" : "down"} size={10} />
                </button>
                {showSort && (
                  <m.div
                    variants={panelVariants}
                    initial="hidden"
                    animate="visible"
                    className="absolute right-0 top-full mt-1 bg-surface border border-border rounded-md shadow-lg z-20 py-1 min-w-[164px]"
                    role="listbox"
                  >
                    {SORT_OPTIONS.map((opt) => (
                      <button
                        key={opt}
                        role="option"
                        aria-selected={activeSort === opt}
                        onClick={() => { setActiveSort(opt); setShowSort(false); }}
                        className={cn(
                          "w-full text-left px-3 py-2 text-xs transition-colors cursor-pointer",
                          activeSort === opt ? "text-accent font-medium bg-accent-light" : "text-ink hover:bg-soft"
                        )}
                      >
                        {opt}
                      </button>
                    ))}
                  </m.div>
                )}
              </div>
            </div>

            <p aria-live="polite" className="text-xs text-faint mb-3">{filteredExploreOpps.length} opportunities available</p>

            {filteredExploreOpps.length > 0 ? (
              <div className="divide-y divide-soft">
                {filteredExploreOpps.map((opp) => (
                  <CompactRow
                    key={opp.id}
                    opp={opp}
                    saved={savedIds.has(opp.id)}
                    onSave={handleSave}
                    onToast={handleToast}
                    onView={setActiveOppId}
                  />
                ))}
              </div>
            ) : (
              <m.div
                variants={panelVariants}
                initial="hidden"
                animate="visible"
                className="bg-surface border border-border rounded-md p-8 text-center my-4"
              >
                <p className="text-sm font-medium text-ink mb-1">No opportunities match your criteria</p>
                <p className="text-xs text-muted mb-4">Try relaxing your search terms or clearing active filters.</p>
                <button
                  onClick={() => { setSearchQuery(""); setActiveFilters({}); setActiveTab("for-you"); }}
                  className="text-xs font-semibold text-accent bg-accent-light px-3 py-1.5 rounded hover:bg-accent-light/80 transition-all active:scale-95 cursor-pointer"
                >
                  Reset all filters
                </button>
              </m.div>
            )}
          </section>

        </div>
      </main>

      {/* Right Intelligence Rail */}
      <RightRail
        trackedIds={trackedIds}
        onSelectOpp={setActiveOppId}
      />

      {/* Sort backdrop */}
      {showSort && (
        <div className="fixed inset-0 z-10" onClick={() => setShowSort(false)} aria-hidden="true" />
      )}

      {/* Filter drawer */}
      {showFilterDrawer && (
        <FilterDrawer
          active={activeFilters}
          onApply={setActiveFilters}
          onClose={() => setShowFilterDrawer(false)}
        />
      )}

      {/* Opportunity detail slide-over panel */}
      {activeOpp && (
        <DetailPanel
          opp={activeOpp}
          saved={savedIds.has(activeOpp.id)}
          tracked={trackedIds.get(activeOpp.id) ?? null}
          onSave={handleSave}
          onTrack={handleTrack}
          onToast={handleToast}
          onClose={() => setActiveOppId(null)}
          onSelectRelated={setActiveOppId}
          onCite={handleCite}
          onCheckEligibility={handleCheckEligibility}
        />
      )}

      {/* Citation export modal */}
      <CitationExportModal
        isOpen={showCitationModal}
        onClose={() => setShowCitationModal(false)}
        item={citationItem}
      />

      {/* Grant eligibility checker modal */}
      <GrantEligibilityCheckerModal
        isOpen={showEligibilityModal}
        onClose={() => setShowEligibilityModal(false)}
        opportunity={eligibilityOpp}
        onInjectProposal={(attestation) => {
          localStorage.setItem(injectedEligibilityKey, attestation);
          handleToast("Eligibility attestation injected into active proposal draft ✓");
        }}
      />
    </div>
  );
}

export default function OpportunityHub() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FAF7F0] dark:bg-[#0E140F] flex items-center justify-center font-mono text-xs text-[#62685E] dark:text-[#A3B899]">
          Loading Research Opportunities & Grants...
        </div>
      }
    >
      <OpportunityHubContent />
    </Suspense>
  );
}
