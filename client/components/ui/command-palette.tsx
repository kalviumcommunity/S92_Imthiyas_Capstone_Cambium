"use client";

import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  FileText,
  Compass,
  Sparkles,
  User,
  ExternalLink,
  ArrowRight,
  BookOpen,
  Layers,
  Settings,
  FolderGit2,
  Calendar,
  X,
  History,
  Command,
  Bot,
  RefreshCw,
} from "lucide-react";
import { InvertedIndex, SearchableDocument } from "@/lib/search/inverted-index";
import { queryRagEngine, RagResponse } from "@/lib/ai/rag-engine";
import { apiFetch, resolveApiV1Base } from "@/lib/http-client";
import { useAuthStore } from "@/lib/store/useAuthStore";
import { useBrowserStorageValue, writeBrowserStorageValue } from "@/lib/hooks/use-browser-storage";
import { useAccessibleModal } from "@/components/ui/useAccessibleModal";

export type PaletteCategory =
  | "all"
  | "pages"
  | "papers"
  | "opportunities"
  | "researchers"
  | "actions"
  | "ai";

export interface PaletteItem {
  id: string;
  category: "pages" | "papers" | "opportunities" | "researchers" | "actions" | "ai";
  title: string;
  subtitle: string;
  href?: string;
  badge?: string;
  action?: () => void;
  keywords?: string[];
}

const ITEMS: PaletteItem[] = [
  // PAGES
  {
    id: "p-workspace",
    category: "pages",
    title: "Scholar Workspace",
    subtitle: "Active research notebooks, synthesis canvas, and graph notes",
    href: "/workspace",
    badge: "PAGE",
    keywords: ["editor", "notes", "canvas", "write", "draft"],
  },
  {
    id: "p-discover",
    category: "pages",
    title: "Discover Literature",
    subtitle: "Search 250M+ open publications, preprints, and topics",
    href: "/discover",
    badge: "PAGE",
    keywords: ["search", "papers", "literature", "preprints", "arxiv"],
  },
  {
    id: "p-opportunities",
    category: "pages",
    title: "Opportunities & Grants Directory",
    subtitle: "Track live research fellowships, funding calls, and lab openings",
    href: "/opportunities",
    badge: "PAGE",
    keywords: ["grants", "funding", "fellowships", "nsf", "horizon"],
  },
  {
    id: "p-intelligence",
    category: "pages",
    title: "Research Intelligence & Graph",
    subtitle: "Field topology, laboratory clusters, and funding flows",
    href: "/intelligence",
    badge: "PAGE",
    keywords: ["topology", "network", "clusters", "insights"],
  },
  {
    id: "p-portfolio",
    category: "pages",
    title: "Scholar Research Portfolio",
    subtitle: "Publications, activity calendar, and metrics",
    href: "/portfolio",
    badge: "PAGE",
    keywords: ["cv", "publications", "profile", "github", "contributions"],
  },
  {
    id: "p-os",
    category: "pages",
    title: "Personal Research OS",
    subtitle: "System telemetry, task workflows, and active sprint pipelines",
    href: "/os",
    badge: "PAGE",
    keywords: ["tasks", "streak", "system", "logs", "metrics"],
  },
  {
    id: "p-changelog",
    category: "pages",
    title: "Changelog & Release Catalog",
    subtitle: "Explore v1.4.0 updates and upcoming platform milestones",
    href: "/changelog",
    badge: "PAGE",
    keywords: ["updates", "versions", "notes", "roadmap"],
  },
  {
    id: "p-settings",
    category: "pages",
    title: "Platform Settings & Security",
    subtitle: "API tokens, institutional SSO, and workspace preferences",
    href: "/settings",
    badge: "PAGE",
    keywords: ["profile", "sso", "security", "preferences", "account"],
  },
  {
    id: "p-about",
    category: "pages",
    title: "About Cambium",
    subtitle: "Institutional philosophy, team, and architecture note from builder",
    href: "/about",
    badge: "PAGE",
    keywords: ["builder", "shaik", "mission", "company"],
  },
  {
    id: "p-careers",
    category: "pages",
    title: "Careers & Open Inquiries",
    subtitle: "Explore 6 active research tracks and collaborative roles",
    href: "/careers",
    badge: "PAGE",
    keywords: ["jobs", "openings", "hire", "contribute"],
  },
  {
    id: "p-contact",
    category: "pages",
    title: "Contact & Institutional Inquiries",
    subtitle: "Direct channels for labs, universities, and researchers",
    href: "/contact",
    badge: "PAGE",
    keywords: ["help", "email", "reach", "support"],
  },
  {
    id: "p-institution-sso",
    category: "pages",
    title: "Institutional SSO & ROR Directory",
    subtitle: "Federated SAML 2.0 / InCommon login and ROR university registry",
    href: "/institution-sso",
    badge: "B2B SSO",
    keywords: ["sso", "saml", "shibboleth", "ror", "institution", "login"],
  },
  {
    id: "p-compliance",
    category: "pages",
    title: "IRB & Ethical Compliance Workspace",
    subtitle: "Ethics and IRB protocol tracking, and consent form comparisons",
    href: "/compliance",
    badge: "IRB",
    keywords: ["compliance", "irb", "ethics", "icf", "consent"],
  },
  {
    id: "p-grants",
    category: "pages",
    title: "Grant Management & Post-Award Portal",
    subtitle: "NIH/NSF financial burn rate, publication ROI, and CFP form builder",
    href: "/grants",
    badge: "GRANTS",
    keywords: ["grants", "funding", "post-award", "nih", "nsf", "cfp", "builder"],
  },
  {
    id: "p-peer-review",
    category: "pages",
    title: "Double-Blind Peer Review & COPE Misconduct",
    subtitle: "Blind manuscript auditing, 14 CRediT roles, and dispute workflows",
    href: "/peer-review",
    badge: "REVIEW",
    keywords: ["peer review", "double-blind", "credit", "cope", "misconduct", "referee"],
  },
  {
    id: "p-graph",
    category: "pages",
    title: "Citation Knowledge Graph",
    subtitle: "Explore citation networks and related research topics",
    href: "/graph",
    badge: "GRAPH",
    keywords: ["graph", "constellation", "citations", "bridges", "structural holes", "network"],
  },
  {
    id: "p-agent-reader",
    category: "pages",
    title: "Split-Pane Paper Reader",
    subtitle: "Split-screen PDF reader with line-level citation lookup",
    href: "/agent-reader",
    badge: "AI RAG",
    keywords: ["reader", "agent", "rag", "pdf", "synthesis", "manuscript", "proofs"],
  },
  {
    id: "p-audit",
    category: "pages",
    title: "Audit Log & Permissions",
    subtitle: "Inspect workspace event logs and user access permissions",
    href: "/audit",
    badge: "SECURITY",
    keywords: ["audit", "roles", "security", "sha256", "logs"],
  },
  {
    id: "p-data-management",
    category: "pages",
    title: "Data Management & Repository Sync",
    subtitle: "Sync datasets with Zenodo, Dryad, and institutional repositories",
    href: "/data-management",
    badge: "FAIR DATA",
    keywords: ["fair", "data", "coar", "zenodo", "dryad", "ontologies", "rdm"],
  },
  {
    id: "p-lab",
    category: "pages",
    title: "University Lab & Organization Hub",
    subtitle: "Multi-tenant lab workspace, H100 compute allocation, and roster",
    href: "/lab",
    badge: "LAB OS",
    keywords: ["lab", "organization", "department", "compute", "hpc", "slurm", "team"],
  },
  {
    id: "p-403",
    category: "pages",
    title: "403 Access Restricted",
    subtitle: "View access restriction explanation and request access",
    href: "/403",
    badge: "STATUS",
    keywords: ["403", "forbidden", "unauthorized", "access denied"],
  },
  {
    id: "p-429",
    category: "pages",
    title: "429 Rate Limit Reached",
    subtitle: "View rate limit cooldown timer and plan allowances",
    href: "/429",
    badge: "STATUS",
    keywords: ["429", "rate limit", "quota", "cooldown", "tokens"],
  },

  // PAPERS & PREPRINTS
  {
    id: "pap-1",
    category: "papers",
    title: "Attention Is All You Need",
    subtitle: "Vaswani et al. · NIPS 2017 · 142k citations · Transformer architecture",
    href: "/reader",
    badge: "PAPER",
    keywords: ["transformer", "llm", "deep learning", "nlp"],
  },
  {
    id: "pap-2",
    category: "papers",
    title: "Living Mycelium Architectural Scaffolds for Carbon Capture",
    subtitle: "Rostova et al. · Nature Materials 2026 · 1.4k citations",
    href: "/reader",
    badge: "PAPER",
    keywords: ["bio", "materials", "mycelium", "climate", "carbon"],
  },
  {
    id: "pap-3",
    category: "papers",
    title: "AlphaFold 3: Accurate Structure Prediction of Biomolecular Complexes",
    subtitle: "Abramson et al. · Nature 2024 · 22k citations · Protein folding",
    href: "/reader",
    badge: "PAPER",
    keywords: ["alphafold", "protein", "dna", "biology"],
  },
  {
    id: "pap-4",
    category: "papers",
    title: "Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks",
    subtitle: "Lewis et al. · NeurIPS 2020 · 18k citations · Hybrid vector search",
    href: "/reader",
    badge: "PAPER",
    keywords: ["rag", "retrieval", "vector", "search"],
  },

  // OPPORTUNITIES & GRANTS
  {
    id: "opp-1",
    category: "opportunities",
    title: "Horizon Europe: Quantum Materials & Scalable Coherence",
    subtitle: "€4,200,000 · Deadline: Nov 15, 2026 · European Research Council",
    href: "/opportunities",
    badge: "GRANT",
    keywords: ["europe", "erc", "quantum", "physics"],
  },
  {
    id: "opp-2",
    category: "opportunities",
    title: "NSF Bio-Inspired Computing & Neuromorphic Arrays",
    subtitle: "$2,850,000 · Deadline: Dec 01, 2026 · National Science Foundation",
    href: "/opportunities",
    badge: "GRANT",
    keywords: ["nsf", "usa", "neuromorphic", "biology"],
  },
  {
    id: "opp-3",
    category: "opportunities",
    title: "Wellcome Trust Discovery Award: Microbial Genetic Networks",
    subtitle: "£1,750,000 · Deadline: Jan 20, 2027 · Wellcome Trust UK",
    href: "/opportunities",
    badge: "GRANT",
    keywords: ["wellcome", "uk", "genetics", "microbial"],
  },

  // RESEARCHERS
  {
    id: "res-1",
    category: "researchers",
    title: "Dr. Elena Rostova",
    subtitle: "Lead Scientist, Living Architecture Lab · ETH Zürich",
    href: "/portfolio",
    badge: "SCHOLAR",
    keywords: ["eth", "zurich", "materials", "bio"],
  },
  {
    id: "res-2",
    category: "researchers",
    title: "Shaik Mohamed Imthiyas",
    subtitle: "Builder & Lead Architect of Cambium · Research OS Infrastructure",
    href: "/about",
    badge: "BUILDER",
    keywords: ["founder", "architect", "engineer", "cambium"],
  },
  {
    id: "res-3",
    category: "researchers",
    title: "Marcus Thorne, PhD",
    subtitle: "Principal Investigator · Harvard Quantum Informatics Initiative",
    href: "/portfolio",
    badge: "SCHOLAR",
    keywords: ["harvard", "quantum", "thorne"],
  },

  // ACTIONS
  {
    id: "act-1",
    category: "actions",
    title: "New Research Note",
    subtitle: "Open a fresh notebook scratchpad in Workspace",
    href: "/workspace",
    badge: "ACTION",
    keywords: ["create", "new", "scratchpad", "draft"],
  },
  {
    id: "act-2",
    category: "actions",
    title: "Export Citation Graph as BibTeX",
    subtitle: "Download all workspace references in standardized format",
    badge: "ACTION",
    keywords: ["export", "bibtex", "cite", "download"],
  },
  {
    id: "act-3",
    category: "actions",
    title: "System Status & Telemetry",
    subtitle: "Verify live cluster uptime and response latency",
    href: "/status",
    badge: "ACTION",
    keywords: ["uptime", "health", "telemetry", "status"],
  },
  {
    id: "act-4",
    category: "actions",
    title: "Institutional SAML 2.0 Single Sign-On",
    subtitle: "Authenticate via university identity provider (InCommon / eduGAIN)",
    href: "/institution-sso",
    badge: "SSO",
    keywords: ["saml", "sso", "shibboleth", "incommon", "edugain", "university"],
  },
  {
    id: "act-5",
    category: "actions",
    title: "Workspace Audit Log",
    subtitle: "Inspect security event logs and workspace history",
    href: "/audit",
    badge: "LEDGER",
    keywords: ["audit", "sha256", "cryptographic", "governance", "ledger"],
  },
  {
    id: "act-6",
    category: "actions",
    title: "Upload Research Material",
    subtitle: "Upload PDF, DOCX, or BibTeX files to workspace",
    href: "/workspace/upload",
    badge: "UPLOAD",
    keywords: ["upload", "pdf", "file", "artifact", "proposal"],
  },
];

const DEFAULT_RECENT_SEARCHES = [
  "Attention Is All You Need",
  "Horizon Europe Quantum",
  "Living Architecture Lab",
];

function parseRecentSearches(value: string | null): string[] {
  if (!value) return DEFAULT_RECENT_SEARCHES;

  try {
    const parsed: unknown = JSON.parse(value);
    if (Array.isArray(parsed)) {
      return parsed.filter((term): term is string => typeof term === "string");
    }
  } catch (error) {
    console.warn("[CommandPalette] Unable to read recent searches:", error);
  }

  return DEFAULT_RECENT_SEARCHES;
}

export function CommandPalette() {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<PaletteCategory>("all");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [recentSearchesOverride, setRecentSearchesOverride] = useState<string[] | null>(null);
  const storedRecentSearches = useBrowserStorageValue("local", "cambium_recent_searches");
  const recentSearches = recentSearchesOverride ?? parseRecentSearches(storedRecentSearches);

  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const openPalette = useCallback(() => {
    setSelectedIndex(0);
    setIsOpen(true);
  }, []);

  const closePalette = useCallback(() => {
    setIsOpen(false);
    setQuery("");
    setActiveCategory("all");
  }, []);

  const dialogRef = useAccessibleModal(isOpen, closePalette);

  // Global hotkey: Cmd+K / Ctrl+K and custom event
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (isOpen) {
          closePalette();
        } else {
          openPalette();
        }
      }
    };

    const handleCustomOpen = openPalette;

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("open-command-palette", handleCustomOpen);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("open-command-palette", handleCustomOpen);
    };
  }, [closePalette, isOpen, openPalette]);

  // Focus input when modal opens
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => {
        inputRef.current?.focus();
      }, 50);
    }
  }, [isOpen]);

  // Instantiate DSA Inverted Index
  const invertedIndex = useMemo(() => {
    const idx = new InvertedIndex<PaletteItem & SearchableDocument>({
      title: 5.0,
      tags: 3.5,
      subtitle: 2.0,
      category: 2.0,
      description: 1.0,
    });
    const docs = ITEMS.map((item) => ({
      ...item,
      tags: item.keywords || [],
      description: item.subtitle,
    }));
    idx.addDocuments(docs);
    return idx;
  }, []);

  // RAG Query State
  const [ragResult, setRagResult] = useState<RagResponse | null>(null);
  const [isRagLoading, setIsRagLoading] = useState(false);

  // Live Backend Global Search (GET /api/v1/search?q=...)
  const currentUser = useAuthStore((s) => s.user);
  const [liveResults, setLiveResults] = useState<PaletteItem[]>([]);
  const [isSearchingLive, setIsSearchingLive] = useState(false);

  useEffect(() => {
    const cleanQ = query.replace(/^(\?|ai:)/i, "").trim();
    if (!isOpen || !currentUser?.id || cleanQ.length < 2) {
      setLiveResults([]);
      setIsSearchingLive(false);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setIsSearchingLive(true);
      try {
        const res = await apiFetch(
          `${resolveApiV1Base()}/search?q=${encodeURIComponent(cleanQ)}&limit=10`
        );
        if (!res.ok || cancelled) {
          setLiveResults([]);
          return;
        }
        const json = await res.json();
        const buckets: Array<{ key: string; items: any[]; cat: PaletteItem["category"]; href: (r: any) => string }> = [
          { key: "projects", items: json?.projects || json?.data?.projects || [], cat: "pages", href: () => "/workspace" },
          { key: "opportunities", items: json?.opportunities || json?.data?.opportunities || [], cat: "opportunities", href: () => "/opportunities" },
          { key: "artifacts", items: json?.artifacts || json?.data?.artifacts || [], cat: "papers", href: () => "/workspace/upload" },
          { key: "documents", items: json?.documents || json?.data?.documents || [], cat: "papers", href: () => "/workspace" },
          { key: "messages", items: json?.messages || json?.data?.messages || [], cat: "actions", href: () => "/messages" },
        ];
        const mapped: PaletteItem[] = [];
        for (const b of buckets) {
          if (!Array.isArray(b.items)) continue;
          for (const row of b.items.slice(0, 5)) {
            mapped.push({
              id: `live-${b.key}-${row.id || Math.random().toString(36).slice(2)}`,
              category: b.cat,
              title: row.title || row.originalName || row.content?.slice(0, 60) || "Result",
              subtitle: row.description || row.organization || row.roomId || `Live ${b.key} match`,
              href: b.href(row),
              badge: "Live",
            });
          }
        }
        if (!cancelled) setLiveResults(mapped);
      } catch {
        if (!cancelled) setLiveResults([]);
      } finally {
        if (!cancelled) setIsSearchingLive(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, isOpen, currentUser?.id]);

  // Check if current query is targeted at RAG
  const isDirectRagQuery = query.startsWith("?") || query.toLowerCase().startsWith("ai:") || activeCategory === "ai";

  const handleTriggerRag = async (ragQuery?: string) => {
    const q = (ragQuery || query).replace(/^(\?|ai:)/i, "").trim();
    if (!q) return;
    setIsRagLoading(true);
    try {
      const res = await queryRagEngine({ query: q, persona: "General Assistant", topK: 3 });
      setRagResult(res);
    } finally {
      setIsRagLoading(false);
    }
  };

  // Filter items using Inverted Index with BM25 Scoring
  const { filteredItems, matchScores } = useMemo(() => {
    const cleanQ = query.replace(/^(\?|ai:)/i, "").trim();
    if (!cleanQ) {
      const list = activeCategory === "all" || activeCategory === "ai"
        ? ITEMS
        : ITEMS.filter((item) => item.category === activeCategory);
      return { filteredItems: list, matchScores: new Map<string, number>() };
    }

    const searchResults = invertedIndex.search(cleanQ, { limit: 40 });
    const scoreMap = new Map<string, number>();
    for (const r of searchResults) {
      scoreMap.set(r.item.id, r.score);
    }

    let list = searchResults.map((r) => r.item);
    if (activeCategory !== "all" && activeCategory !== "ai") {
      list = list.filter((item) => item.category === activeCategory);
    }

    return { filteredItems: list, matchScores: scoreMap };
  }, [query, activeCategory, invertedIndex]);

  const liveAnnouncement = useMemo(() => {
    if (!isOpen) return "";
    const selectedItem = filteredItems[selectedIndex];
    return selectedItem
      ? `${selectedItem.title}, ${selectedItem.subtitle}. Category ${selectedItem.category}. Press enter to select.`
      : `Found ${filteredItems.length} items. Use up and down arrow keys to navigate.`;
  }, [filteredItems, isOpen, selectedIndex]);

  // Keyboard navigation within the modal
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      closePalette();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) =>
        filteredItems.length > 0 ? (prev + 1) % filteredItems.length : 0
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) =>
        filteredItems.length > 0
          ? (prev - 1 + filteredItems.length) % filteredItems.length
          : 0
      );
    } else if (e.key === "Enter") {
      e.preventDefault();
      const current = filteredItems[selectedIndex];
      if (current) {
        handleExecute(current);
      }
    } else if (e.key === "Tab") {
      e.preventDefault();
      const categories: PaletteCategory[] = [
        "all",
        "pages",
        "papers",
        "opportunities",
        "researchers",
        "actions",
        "ai",
      ];
      const curIdx = categories.indexOf(activeCategory);
      const nextIdx = e.shiftKey
        ? (curIdx - 1 + categories.length) % categories.length
        : (curIdx + 1) % categories.length;
      setActiveCategory(categories[nextIdx]);
      setSelectedIndex(0);
    }
  };

  const saveRecentSearch = (text: string) => {
    if (!text.trim()) return;
    const updated = [text.trim(), ...recentSearches.filter((s) => s !== text.trim())].slice(0, 5);
    setRecentSearchesOverride(updated);
    try {
      writeBrowserStorageValue("local", "cambium_recent_searches", JSON.stringify(updated));
    } catch (error) {
      console.error("[CommandPalette] Unable to persist recent searches:", error);
    }
  };

  const handleExecute = (item: PaletteItem) => {
    if (query.trim()) {
      saveRecentSearch(query.trim());
    }
    closePalette();

    if (item.action) {
      item.action();
    } else if (item.href) {
      router.push(item.href);
    }
  };

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case "pages":
        return <Layers size={15} className="text-[#3E6248]" />;
      case "papers":
        return <BookOpen size={15} className="text-[#204033]" />;
      case "opportunities":
        return <Sparkles size={15} className="text-amber-700" />;
      case "researchers":
        return <User size={15} className="text-[#3E6248]" />;
      default:
        return <Command size={15} className="text-[#62685E]" />;
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[150] flex items-start justify-center pt-16 sm:pt-24 px-4 bg-[#17201D]/55 backdrop-blur-md animate-in fade-in duration-150"
      onClick={closePalette}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Command Palette"
        className="w-[calc(100%-2rem)] sm:w-full max-w-2xl bg-[#FAF7F0] dark:bg-[#131C15] border border-[#E4DCCB] dark:border-[#233327] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[82dvh] animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        {/* ARIA Live Region for Blind Scholars & Screen Readers */}
        <div aria-live="polite" aria-atomic="true" role="status" className="sr-only">
          {liveAnnouncement}
        </div>

        {/* Top Input Bar */}
        <div className="flex items-center gap-3 px-5 py-4 border-b border-[#E4DCCB] bg-white">
          <Search size={18} className="text-[#3E6248] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-label="Search papers, grants, researchers, pages, and commands"
            aria-expanded={isOpen}
            aria-autocomplete="list"
            aria-controls="command-palette-results"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Search papers, grants, researchers, pages, or commands..."
            className="flex-1 text-[15px] font-sans font-medium text-[#202920] placeholder:text-[#85877B] bg-transparent outline-none border-none"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setQuery("")}
              className="p-1 rounded-md text-[#85877B] hover:text-[#202920] transition-colors"
            >
              <X size={14} />
            </button>
          )}
          <span className="font-mono text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-[#FAF7F0] border border-[#E4DCCB] text-[#62685E] shrink-0">
            Esc
          </span>
        </div>

        {/* Dedicated Category Pills */}
        <div className="flex items-center gap-1.5 px-5 py-2.5 bg-[#FAF7F0] border-b border-[#E4DCCB] overflow-x-auto text-xs font-sans">
          {[
            { id: "all", label: "All Items" },
            { id: "pages", label: "Pages" },
            { id: "papers", label: "Papers" },
            { id: "opportunities", label: "Grants" },
            { id: "researchers", label: "Scholars" },
            { id: "actions", label: "Actions" },
            { id: "ai", label: "✨ Ask AI Assistant" },
          ].map((cat) => (
            <button
              key={cat.id}
              onClick={() => {
                setActiveCategory(cat.id as PaletteCategory);
                setSelectedIndex(0);
                if (cat.id === "ai" && query.trim()) {
                  handleTriggerRag(query);
                }
              }}
              className={`px-3 py-1 rounded-full font-medium transition-all cursor-pointer whitespace-nowrap text-[11px] ${
                activeCategory === cat.id
                  ? "bg-[#3E6248] text-white shadow-2xs font-semibold"
                  : "bg-white text-[#62685E] hover:text-[#202920] border border-[#E4DCCB]"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Results Scroll Area */}
        <div
          id="command-palette-results"
          ref={listRef}
          role="listbox"
          aria-label="Command search results"
          className="flex-1 overflow-y-auto p-2 divide-y divide-transparent space-y-1"
        >
          {/* Live API Search Results */}
          {currentUser?.id && query.trim().length >= 2 && (isSearchingLive || liveResults.length > 0) && (
            <div className="p-2 mb-2 bg-white rounded-xl border border-[#E4DCCB] space-y-1">
              <div className="px-2 py-1 text-[10px] font-mono uppercase tracking-wider text-[#3E6248] font-bold flex items-center justify-between">
                <span>Live Workspace Search</span>
                {isSearchingLive && <span>Searching...</span>}
              </div>
              {liveResults.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.href) router.push(item.href);
                    closePalette();
                  }}
                  className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-[#FAF7F0] flex items-center justify-between gap-2 cursor-pointer border-0 bg-transparent"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#202920] truncate">{item.title}</div>
                    <div className="text-[11px] text-[#62685E] truncate">{item.subtitle}</div>
                  </div>
                  <span className="shrink-0 text-[10px] font-mono px-2 py-0.5 rounded bg-[#DCE6D7] text-[#3E6248]">
                    {item.badge || "Match"}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Direct RAG AI Synthesis Box when in AI mode or query contains '?' or 'ai:' */}
          {isDirectRagQuery && (
            <div className="p-3.5 mb-2 bg-white rounded-xl border border-[#3E6248]/30 shadow-xs">
              <div className="flex items-center justify-between mb-2 pb-2 border-b border-[#E4DCCB]">
                <div className="flex items-center gap-2">
                  <Bot size={16} className="text-[#3E6248]" />
                  <span className="font-serif text-sm font-semibold text-[#202920]">
                    Cambium Scholarly RAG Copilot
                  </span>
                </div>
                <button
                  onClick={() => handleTriggerRag(query)}
                  disabled={isRagLoading || !query.trim()}
                  className="px-2.5 py-1 rounded bg-[#3E6248] text-white text-[11px] font-sans font-medium flex items-center gap-1.5 hover:bg-[#204033] disabled:opacity-40 transition-colors cursor-pointer"
                >
                  {isRagLoading ? (
                    <>
                      <RefreshCw size={12} className="animate-spin" />
                      <span>Synthesizing...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles size={12} />
                      <span>Synthesize Answer</span>
                    </>
                  )}
                </button>
              </div>

              {ragResult ? (
                <div className="space-y-2">
                  <div className="text-xs text-[#202920] font-sans whitespace-pre-wrap leading-relaxed max-h-48 overflow-y-auto p-2 bg-[#FAF7F0] rounded-lg border border-[#E4DCCB]">
                    {ragResult.answer}
                  </div>
                  {ragResult.citations.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {ragResult.citations.map((c, idx) => (
                        <span
                          key={idx}
                          className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[#3E6248] font-mono text-[10px]"
                          title={c.snippet}
                        >
                          [{c.section}, p.{c.page}]
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs text-[#62685E] font-sans m-0">
                  Ask any question about research grants, preprints, IRB compliance, or FAIR data. Press &ldquo;Synthesize Answer&rdquo; to retrieve grounded line citations.
                </p>
              )}
            </div>
          )}

          {/* If query is empty, show recent searches strip */}
          {!query && recentSearches.length > 0 && activeCategory === "all" && (
            <div className="px-3 py-2 mb-2">
              <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-[#85877B] mb-2 font-semibold">
                <History size={12} />
                <span>Recent Inquiries</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {recentSearches.map((term, idx) => (
                  <button
                    key={idx}
                    onClick={() => {
                      setQuery(term);
                      setSelectedIndex(0);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white border border-[#E4DCCB] text-xs font-sans text-[#202920] hover:border-[#3E6248] transition-colors"
                  >
                    {term}
                  </button>
                ))}
              </div>
            </div>
          )}

          {filteredItems.map((item, index) => {
            const isSelected = index === selectedIndex;
            const bm25Score = matchScores.get(item.id);
            return (
              <div
                key={item.id}
                role="option"
                aria-selected={isSelected}
                onClick={() => handleExecute(item)}
                onMouseEnter={() => setSelectedIndex(index)}
                className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl cursor-pointer transition-all ${
                  isSelected
                    ? "bg-white border-l-4 border-[#3E6248] shadow-xs text-[#202920]"
                    : "hover:bg-white/60 text-[#202920]/80"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-8 h-8 rounded-lg bg-[#FAF7F0] border border-[#E4DCCB] flex items-center justify-center shrink-0">
                    {getCategoryIcon(item.category)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-serif text-[15px] font-medium text-[#202920] truncate">
                        {item.title}
                      </span>
                      {item.badge && (
                        <span
                          className={`font-mono text-[9px] uppercase tracking-wider px-1.5 py-0.2 rounded font-bold ${
                            item.badge === "GRANT"
                              ? "bg-amber-100 text-amber-900 border border-amber-300"
                              : item.badge === "PAPER"
                              ? "bg-[#DCE6D7] text-[#293E30] border border-[#66866A]/30"
                              : "bg-[#F3EFE6] text-[#62685E] border border-[#E4DCCB]"
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                      {bm25Score !== undefined && query.trim() && (
                        <span className="font-mono text-[9px] text-[#3E6248] bg-emerald-50 px-1 rounded">
                          BM25: {bm25Score.toFixed(1)}
                        </span>
                      )}
                    </div>
                    <p className="font-sans text-xs text-[#62685E] truncate mt-0.5">
                      {item.subtitle}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`text-xs font-mono text-[#3E6248] transition-opacity flex items-center gap-1 ${
                      isSelected ? "opacity-100" : "opacity-0"
                    }`}
                  >
                    <span>Open</span>
                    <ArrowRight size={12} />
                  </span>
                </div>
              </div>
            );
          })}

          {filteredItems.length === 0 && (
            <div className="text-center py-10 px-6">
              <Compass size={24} className="mx-auto text-[#85877B] mb-2" />
              <p className="font-serif text-base text-[#202920]">
                No matching research artifacts found
              </p>
              <p className="font-serif text-xs text-[#62685E] mt-1 max-w-sm mx-auto">
                No local nodes matched &ldquo;{query}&rdquo;.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
                <button
                  onClick={() => {
                    setActiveCategory("ai");
                    handleTriggerRag(query);
                  }}
                  className="bg-[#3E6248] text-white px-4 py-1.5 rounded-full font-sans text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#204033] transition-colors cursor-pointer"
                >
                  <Sparkles size={12} />
                  <span>Ask Cambium RAG AI</span>
                </button>
                <button
                  onClick={() => {
                    closePalette();
                    router.push(`/discover?q=${encodeURIComponent(query)}`);
                  }}
                  className="bg-white border border-[#E4DCCB] text-[#202920] px-4 py-1.5 rounded-full font-sans text-xs font-semibold inline-flex items-center gap-1.5 hover:border-[#3E6248] transition-colors cursor-pointer"
                >
                  <span>Launch in Discover</span>
                  <ArrowRight size={12} />
                </button>
                <button
                  onClick={() => {
                    closePalette();
                    router.push(`/opportunities?q=${encodeURIComponent(query)}`);
                  }}
                  className="bg-white border border-[#E4DCCB] text-[#202920] px-4 py-1.5 rounded-full font-sans text-xs font-semibold inline-flex items-center gap-1.5 hover:border-[#3E6248] transition-colors cursor-pointer"
                >
                  <span>Search Grants</span>
                  <ArrowRight size={12} />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer Keybinding Hints */}
        <div className="flex items-center justify-between px-5 py-2.5 bg-white border-t border-[#E4DCCB] text-[11px] font-mono text-[#85877B]">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded bg-[#FAF7F0] border border-[#E4DCCB] font-semibold text-[#202920]">
                ↑↓
              </kbd>{" "}
              Navigate
            </span>
            <span className="flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded bg-[#FAF7F0] border border-[#E4DCCB] font-semibold text-[#202920]">
                ↵
              </kbd>{" "}
              Select
            </span>
            <span className="flex items-center gap-1 hidden sm:inline-flex">
              <kbd className="px-1.5 py-0.5 rounded bg-[#FAF7F0] border border-[#E4DCCB] font-semibold text-[#202920]">
                Tab
              </kbd>{" "}
              Cycle Category
            </span>
          </div>

          <span className="text-[#3E6248] font-semibold">Cambium Core Search</span>
        </div>
      </div>
    </div>
  );
}
