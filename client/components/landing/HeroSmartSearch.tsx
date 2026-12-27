"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import Link from "next/link";
import {
  Search,
  ExternalLink,
  ArrowUpRight,
  Loader2,
  X,
  BookOpen,
  Sparkles,
} from "lucide-react";
import { fetchScholarlyWorks, type ScholarlyWork } from "@/lib/scholarly-api";
import { resolveApiV1Base } from "@/lib/http-client";

interface GrantMatch {
  id: string;
  title: string;
  organization: string;
  type: string;
  deadline?: string | null;
}

type ResultTab = "all" | "papers" | "grants";

const TRENDING_QUERIES = [
  "Quantum ML",
  "RNA Therapeutics",
  "NSF SaTC",
  "Spatial Biology",
];

const SCHOLARLY_SUGGESTIONS = [
  "Quantum ML for Molecular Simulation",
  "Quantum Error Correction in Surface Codes",
  "RNA Therapeutics & Lipid Nanoparticle Delivery",
  "CRISPR-Cas13 RNA Editing Specificity",
  "NSF SaTC Secure and Trustworthy Cyberspace",
  "NSF CAREER Grant Proposal Frameworks",
  "NIH R01 Translational Biomedical Consortia",
  "Spatial Biology & Tissue Microenvironments",
  "Neuromorphic Computing with Memristive Arrays",
  "Neuro-Symbolic Deductive Chemical Inference",
  "Equivariant Graph Neural Networks for Docking",
  "Climate Tipping Points & Physics-Informed Operators",
  "FAIR Data Management & COAR Notify Protocol",
  "Single-Cell Transcriptomics Cardiac Fibrosis",
  "Post-Quantum Lattice Cryptography",
  "Horizon Europe ERC Starting Grants",
];

export interface HeroSmartSearchProps {
  isAuthenticated: boolean;
}

export function HeroSmartSearch({ isAuthenticated }: HeroSmartSearchProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const searchSeqRef = useRef(0);
  const suggestSeqRef = useRef(0);

  const [query, setQuery] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [resultsOpen, setResultsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<ResultTab>("all");
  const [highlightIdx, setHighlightIdx] = useState<number>(-1);

  const [liveHints, setLiveHints] = useState<string[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [activeQueryLabel, setActiveQueryLabel] = useState("");
  const [papers, setPapers] = useState<ScholarlyWork[]>([]);
  const [grants, setGrants] = useState<GrantMatch[]>([]);

  // Local instant prefix + substring matches blended with live OpenAlex paper titles
  const suggestions = useMemo(() => {
    const clean = query.trim().toLowerCase();
    if (!clean) return TRENDING_QUERIES;

    const startsWith = SCHOLARLY_SUGGESTIONS.filter((s) =>
      s.toLowerCase().startsWith(clean),
    );
    const contains = SCHOLARLY_SUGGESTIONS.filter(
      (s) => !s.toLowerCase().startsWith(clean) && s.toLowerCase().includes(clean),
    );
    const merged = [...startsWith, ...contains, ...liveHints];
    const seen = new Set<string>();
    const unique: string[] = [];
    for (const item of merged) {
      const key = item.toLowerCase();
      if (!seen.has(key) && key !== clean) {
        seen.add(key);
        unique.push(item);
      }
      if (unique.length >= 6) break;
    }
    return unique;
  }, [query, liveHints]);

  // Inline ghost suffix when top suggestion starts cleanly with the exact typed prefix
  const ghostSuffix = useMemo(() => {
    if (!query || query.length < 2) return "";
    const lowerQ = query.toLowerCase();
    const match = suggestions.find((s) => s.toLowerCase().startsWith(lowerQ));
    if (!match || match.length <= query.length) return "";
    return match.slice(query.length);
  }, [query, suggestions]);

  // Debounced live title suggestions when typing >= 3 chars (never runs on empty)
  useEffect(() => {
    const clean = query.trim();
    if (clean.length < 3) {
      setLiveHints([]);
      return;
    }

    const seq = ++suggestSeqRef.current;
    const timer = setTimeout(async () => {
      try {
        const works = await fetchScholarlyWorks({ query: clean, limit: 3 });
        if (seq !== suggestSeqRef.current) return;
        setLiveHints(
          works
            .map((w) => w.title)
            .filter((t): t is string => Boolean(t && t.length < 95)),
        );
      } catch {
        if (seq === suggestSeqRef.current) setLiveHints([]);
      }
    }, 260);

    return () => clearTimeout(timer);
  }, [query]);

  // Pre-populate if user lands on /?q=... from search engines
  useEffect(() => {
    if (typeof window === "undefined") return;
    const urlQ = new URLSearchParams(window.location.search).get("q");
    if (urlQ && urlQ.trim()) {
      setQuery(urlQ.trim());
      void executeSearch(urlQ.trim());
    }
  }, []);

  // Dismiss popovers cleanly on outside click
  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
        setResultsOpen(false);
        setHighlightIdx(-1);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  const executeSearch = async (rawTerm: string) => {
    const clean = rawTerm.trim();
    if (!clean) {
      setDropdownOpen(true);
      inputRef.current?.focus();
      return;
    }

    const seq = ++searchSeqRef.current;
    setQuery(clean);
    setActiveQueryLabel(clean);
    setDropdownOpen(false);
    setResultsOpen(true);
    setActiveTab("all");
    setHighlightIdx(-1);
    setIsSearching(true);
    setSearchError(null);

    const fetchGrants = async (): Promise<GrantMatch[]> => {
      try {
        const res = await fetch(
          `${resolveApiV1Base()}/opportunities/hybrid?q=${encodeURIComponent(clean)}&limit=3`,
          { signal: AbortSignal.timeout(6500) },
        );
        if (!res.ok) return [];
        const json = await res.json();
        const rawItems = Array.isArray(json?.results) ? json.results : [];
        return rawItems
          .map((r: any) => r?.opportunity || r)
          .filter((opp: any) => opp?.title)
          .slice(0, 3)
          .map((opp: any, idx: number) => ({
            id: String(opp.id || `grant-${idx}`),
            title: String(opp.title),
            organization: String(opp.organization || "Research Funder"),
            type: String(opp.type || "OPPORTUNITY").toUpperCase(),
            deadline: opp.deadline
              ? new Date(opp.deadline).toLocaleDateString("en-US", {
                  month: "short",
                  year: "numeric",
                })
              : null,
          }));
      } catch {
        return [];
      }
    };

    const [papersOutcome, grantsOutcome] = await Promise.allSettled([
      fetchScholarlyWorks({ query: clean, limit: 4 }),
      fetchGrants(),
    ]);

    if (seq !== searchSeqRef.current) return;

    const resolvedPapers =
      papersOutcome.status === "fulfilled" ? papersOutcome.value.slice(0, 4) : [];
    const resolvedGrants =
      grantsOutcome.status === "fulfilled" ? grantsOutcome.value.slice(0, 3) : [];

    setPapers(resolvedPapers);
    setGrants(resolvedGrants);

    if (papersOutcome.status === "rejected" && resolvedGrants.length === 0) {
      setSearchError("Unable to reach OpenAlex right now. Please try again in a moment.");
    }
    setIsSearching(false);
  };

  const acceptGhostCompletion = () => {
    if (!ghostSuffix) return false;
    const completed = query + ghostSuffix;
    setQuery(completed);
    setHighlightIdx(-1);
    return true;
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Tab" && ghostSuffix) {
      e.preventDefault();
      acceptGhostCompletion();
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (suggestions.length === 0) return;
      setDropdownOpen(true);
      setResultsOpen(false);
      setHighlightIdx((prev) => (prev < suggestions.length - 1 ? prev + 1 : 0));
      return;
    }

    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (suggestions.length === 0) return;
      setDropdownOpen(true);
      setResultsOpen(false);
      setHighlightIdx((prev) => (prev > 0 ? prev - 1 : suggestions.length - 1));
      return;
    }

    if (e.key === "Enter") {
      e.preventDefault();
      if (dropdownOpen && highlightIdx >= 0 && suggestions[highlightIdx]) {
        void executeSearch(suggestions[highlightIdx]);
      } else {
        void executeSearch(query);
      }
      return;
    }

    if (e.key === "Escape") {
      setDropdownOpen(false);
      setResultsOpen(false);
      setHighlightIdx(-1);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void executeSearch(query);
  };

  const discoverPath = `/discover?q=${encodeURIComponent(activeQueryLabel || query.trim())}`;
  const gatedDiscoverHref = isAuthenticated
    ? discoverPath
    : `/sign-in?redirect=${encodeURIComponent(discoverPath)}`;
  const signUpRedirectHref = `/sign-up?redirect=${encodeURIComponent(discoverPath)}`;

  const showPapers = activeTab === "all" || activeTab === "papers";
  const showGrants = activeTab === "all" || activeTab === "grants";

  return (
    <div ref={containerRef} className="w-full relative z-[60]">
      <form onSubmit={handleSubmit} className="w-full space-y-2.5">
        <div className="relative flex items-center w-full">
          <Search className="w-4 h-4 absolute left-3.5 text-[#85877B] dark:text-[#7E8B7B] z-10 pointer-events-none" />

          {/* Ghost-text inline completion mirror */}
          {ghostSuffix && (
            <div
              aria-hidden="true"
              className="absolute inset-0 pl-10 pr-28 py-3 text-xs sm:text-sm font-sans pointer-events-none flex items-center overflow-hidden whitespace-pre"
            >
              <span className="text-transparent select-none">{query}</span>
              <span className="text-[#85877B]/75 dark:text-[#7E8B7B]/75">{ghostSuffix}</span>
            </div>
          )}

          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded={dropdownOpen}
            aria-controls="hero-search-suggestions"
            aria-activedescendant={
              highlightIdx >= 0 ? `hero-suggestion-${highlightIdx}` : undefined
            }
            aria-label="Search papers, grants, or research topics"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setDropdownOpen(true);
              setResultsOpen(false);
              setHighlightIdx(-1);
            }}
            onFocus={() => {
              if (!resultsOpen) setDropdownOpen(true);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Search 250M+ papers, grants, or topics..."
            className="w-full pl-10 pr-28 py-3 rounded-xl border border-[#E4DCCB] dark:border-[#233327] bg-white/80 dark:bg-[#131C15]/90 text-xs sm:text-sm font-sans text-[#202920] dark:text-[#EDEAE2] placeholder-[#85877B] dark:placeholder-[#7E8B7B] focus:outline-none focus:ring-2 focus:ring-[#3E6248]/30 dark:focus:ring-[#4ADE80]/30 focus:border-[#3E6248] dark:focus:border-[#4ADE80] transition-all shadow-xs relative z-[1]"
          />

          <div className="absolute right-1.5 z-10 flex items-center gap-1.5">
            {ghostSuffix && (
              <button
                type="button"
                onClick={acceptGhostCompletion}
                title="Accept suggestion (Tab)"
                className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded border border-[#E4DCCB] dark:border-[#233327] bg-[#F2EBDD] dark:bg-[#18231B] text-[10px] font-mono text-[#62685E] dark:text-[#A3B899] cursor-pointer"
              >
                Tab
              </button>
            )}
            <button
              type="submit"
              disabled={isSearching}
              className="px-3.5 py-1.5 rounded-lg bg-[#3E6248] hover:bg-[#293E30] dark:bg-[#4ADE80] dark:hover:bg-[#22C55E] text-white dark:text-[#0E140F] text-xs font-mono font-semibold transition-all cursor-pointer shadow-2xs border-0 disabled:opacity-60"
            >
              {isSearching ? "…" : "Search"}
            </button>
          </div>
        </div>

        {/* Trending chips — run inline search preview instead of blind redirect */}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-[#62685E] dark:text-[#A3B899]">
          <span>Trending:</span>
          {TRENDING_QUERIES.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => void executeSearch(tag)}
              className="px-2 py-0.5 rounded-md bg-[#F2EBDD] dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327] hover:border-[#3E6248] dark:hover:border-[#4ADE80] text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] transition-colors cursor-pointer"
            >
              {tag}
            </button>
          ))}
        </div>
      </form>

      {/* Keyboard-Navigable Typeahead Suggestions Dropdown */}
      {dropdownOpen && !resultsOpen && suggestions.length > 0 && (
        <div
          id="hero-search-suggestions"
          role="listbox"
          aria-label="Research query suggestions"
          className="absolute left-0 right-0 mt-2 rounded-xl border border-[#E4DCCB] dark:border-[#233327] bg-[#FAF7F0] dark:bg-[#131C15] shadow-xl overflow-hidden z-[60]"
        >
          <div className="px-3 py-1.5 border-b border-[#E4DCCB]/70 dark:border-[#233327] flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-[#85877B] dark:text-[#7E8B7B]">
            <span>{query.trim() ? "Suggested Research Queries" : "Popular Searches"}</span>
            <span>↑↓ Navigate · Tab Complete · Enter Preview</span>
          </div>
          <div className="py-1 max-h-[240px] overflow-y-auto">
            {suggestions.map((item, idx) => {
              const active = idx === highlightIdx;
              return (
                <button
                  key={item}
                  id={`hero-suggestion-${idx}`}
                  role="option"
                  aria-selected={active}
                  type="button"
                  onMouseEnter={() => setHighlightIdx(idx)}
                  onClick={() => void executeSearch(item)}
                  className={`w-full text-left px-3.5 py-2 text-xs sm:text-[13px] font-sans flex items-center justify-between gap-2 transition-colors cursor-pointer border-0 ${
                    active
                      ? "bg-[#DCE6D7]/70 dark:bg-[#1F2E23] text-[#202920] dark:text-[#EDEAE2]"
                      : "bg-transparent text-[#202920]/85 dark:text-[#EDEAE2]/85 hover:bg-[#F2EBDD]/70 dark:hover:bg-[#18231B]"
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0 truncate">
                    <Sparkles className="w-3.5 h-3.5 text-[#3E6248] dark:text-[#4ADE80] shrink-0" />
                    <span className="truncate">{item}</span>
                  </span>
                  <span className="text-[10px] font-mono text-[#85877B] shrink-0">Preview</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Anchored Floating Inline Results Panel (Never dumps visitor directly inside app without login) */}
      {resultsOpen && (
        <div
          role="region"
          aria-label={`Search preview for ${activeQueryLabel}`}
          className="absolute left-0 right-0 mt-2 rounded-2xl border border-[#E4DCCB] dark:border-[#233327] bg-[#FAF7F0] dark:bg-[#131C15] shadow-2xl overflow-hidden z-[60]"
        >
          {/* Header & Tabs */}
          <div className="px-3.5 py-2.5 bg-[#F2EBDD]/70 dark:bg-[#18231B] border-b border-[#E4DCCB] dark:border-[#233327] flex flex-wrap items-center justify-between gap-2">
            <div role="tablist" aria-label="Filter preview results" className="flex items-center gap-1">
              {(
                [
                  { id: "all", label: `All (${papers.length + grants.length})` },
                  { id: "papers", label: `Papers (${papers.length})` },
                  { id: "grants", label: `Grants (${grants.length})` },
                ] as { id: ResultTab; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-mono cursor-pointer border-0 ${
                    activeTab === tab.id
                      ? "bg-[#3E6248] dark:bg-[#4ADE80] text-white dark:text-[#0E140F] font-semibold"
                      : "bg-transparent text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setResultsOpen(false)}
              aria-label="Close search results"
              className="p-1 rounded-lg text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] hover:bg-[#E4DCCB]/50 dark:hover:bg-[#233327] transition-colors bg-transparent border-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Results Body */}
          <div className="p-3 space-y-2 max-h-[300px] overflow-y-auto">
            {isSearching ? (
              <div className="py-8 flex flex-col items-center justify-center gap-2 text-xs font-mono text-[#62685E] dark:text-[#A3B899]">
                <Loader2 className="w-5 h-5 animate-spin text-[#3E6248] dark:text-[#4ADE80]" />
                <span>Searching OpenAlex works &amp; grant opportunities…</span>
              </div>
            ) : (
              <>
                {searchError && (
                  <div className="p-2.5 rounded-lg bg-[#FBF1F0] dark:bg-[#2B1B1A] border border-[#B33D35]/30 text-[11.5px] text-[#B33D35] dark:text-[#F87171]">
                    {searchError}
                  </div>
                )}

                {showPapers &&
                  papers.map((paper) => (
                    <a
                      key={paper.id}
                      href={paper.doiUrl || "https://openalex.org"}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block p-2.5 rounded-xl border border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#0E140F] hover:border-[#3E6248] dark:hover:border-[#4ADE80] transition-colors no-underline group"
                    >
                      <span className="sr-only"> (opens in a new tab)</span>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                            <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-[#DCE6D7] dark:bg-[#1F2E23] text-[#3E6248] dark:text-[#4ADE80] font-semibold">
                              Paper · {paper.year}
                            </span>
                            <span className="text-[10.5px] font-mono text-[#62685E] dark:text-[#A3B899] truncate">
                              {paper.venue}
                            </span>
                          </div>
                          <div className="font-sans text-[12.5px] font-semibold text-[#202920] dark:text-[#EDEAE2] group-hover:text-[#3E6248] dark:group-hover:text-[#4ADE80] line-clamp-1">
                            {paper.title}
                          </div>
                          <div className="text-[11px] font-sans text-[#62685E] dark:text-[#A3B899] truncate">
                            {paper.authors.slice(0, 3).join(", ")} · {paper.citedByCount.toLocaleString()} citations
                          </div>
                        </div>
                        <ExternalLink className="w-3.5 h-3.5 text-[#85877B] group-hover:text-[#3E6248] dark:group-hover:text-[#4ADE80] shrink-0 mt-1" />
                      </div>
                    </a>
                  ))}

                {showGrants &&
                  grants.map((grant) => (
                    <Link
                      key={grant.id}
                      href={gatedDiscoverHref}
                      className="block p-2.5 rounded-xl border border-[#E4DCCB] dark:border-[#233327] bg-[#F2EBDD]/60 dark:bg-[#18231B] hover:border-[#3E6248] dark:hover:border-[#4ADE80] transition-colors no-underline group"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                            <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-[#3E6248]/15 dark:bg-[#4ADE80]/15 text-[#3E6248] dark:text-[#4ADE80] font-semibold">
                              {grant.type}
                            </span>
                            <span className="text-[10.5px] font-mono text-[#62685E] dark:text-[#A3B899] truncate">
                              {grant.organization}
                              {grant.deadline ? ` · ${grant.deadline}` : ""}
                            </span>
                          </div>
                          <div className="font-sans text-[12.5px] font-semibold text-[#202920] dark:text-[#EDEAE2] group-hover:text-[#3E6248] dark:group-hover:text-[#4ADE80] line-clamp-1">
                            {grant.title}
                          </div>
                        </div>
                        <ArrowUpRight className="w-3.5 h-3.5 text-[#85877B] group-hover:text-[#3E6248] dark:group-hover:text-[#4ADE80] shrink-0 mt-1" />
                      </div>
                    </Link>
                  ))}

                {!isSearching &&
                  ((showPapers && !showGrants && papers.length === 0) ||
                    (showGrants && !showPapers && grants.length === 0) ||
                    (showPapers && showGrants && papers.length === 0 && grants.length === 0)) && (
                    <div className="py-5 px-3 text-center text-xs text-[#62685E] dark:text-[#A3B899] flex flex-col items-center gap-1.5">
                      <BookOpen className="w-4 h-4 text-[#85877B]" />
                      <span>
                        No matches in this tab for &ldquo;{activeQueryLabel}&rdquo;. Try another keyword or switch tabs.
                      </span>
                    </div>
                  )}
              </>
            )}
          </div>

          {/* Auth-Aware Action Footer */}
          <div className="px-3.5 py-2.5 bg-[#F2EBDD]/60 dark:bg-[#18231B] border-t border-[#E4DCCB] dark:border-[#233327] flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
            {isAuthenticated ? (
              <>
                <span className="font-sans text-[#62685E] dark:text-[#A3B899]">
                  Full filters &amp; bookmarking available inside Discovery.
                </span>
                <Link
                  href={discoverPath}
                  className="font-mono font-semibold text-[#3E6248] dark:text-[#4ADE80] hover:underline inline-flex items-center gap-1 no-underline"
                >
                  <span>Open in Discover</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </>
            ) : (
              <>
                <span className="font-sans text-[#62685E] dark:text-[#A3B899]">
                  Sign in or create an account to save &amp; collaborate.
                </span>
                <div className="flex items-center gap-3">
                  <Link
                    href={gatedDiscoverHref}
                    className="font-mono font-medium text-[#202920] dark:text-[#EDEAE2] hover:underline no-underline"
                  >
                    Sign in
                  </Link>
                  <Link
                    href={signUpRedirectHref}
                    className="font-mono font-semibold text-[#3E6248] dark:text-[#4ADE80] hover:underline inline-flex items-center gap-1 no-underline"
                  >
                    <span>Create account</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
