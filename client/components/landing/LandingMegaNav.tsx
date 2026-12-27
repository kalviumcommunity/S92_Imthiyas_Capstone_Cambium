"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, m } from "framer-motion";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Building2,
  ChevronDown,
  Compass,
  FileText,
  FolderGit2,
  GitBranch,
  GraduationCap,
  HelpCircle,
  LayoutDashboard,
  Menu,
  MessageSquare,
  Network,
  Search,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import CambiumLogo from "@/components/CambiumLogo";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { CAMBIUM_SPRING } from "@/lib/motion/motion-tokens";
import { useAuthStore } from "@/lib/store/useAuthStore";

type MegaMenuId = "platform" | "research" | "resources" | "about";

interface NavTriggerDef {
  id: MegaMenuId;
  label: string;
  href: string;
}

const TRIGGERS: NavTriggerDef[] = [
  { id: "platform", label: "Platform", href: "#discover" },
  { id: "research", label: "Research", href: "#research" },
  { id: "resources", label: "Resources", href: "/help" },
  { id: "about", label: "About", href: "/about" },
];

export function LandingMegaNav() {
  const [scrolled, setScrolled] = useState(false);
  const [activeMenu, setActiveMenu] = useState<MegaMenuId | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileExpanded, setMobileExpanded] = useState<MegaMenuId | null>("platform");
  const closeTimerRef = useRef<number | null>(null);
  const headerRef = useRef<HTMLElement>(null);

  const user = useAuthStore((state) => state.user);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const scheduleClose = useCallback(() => {
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      setActiveMenu(null);
    }, 150);
  }, [clearCloseTimer]);

  const openMenu = useCallback(
    (id: MegaMenuId) => {
      clearCloseTimer();
      setActiveMenu(id);
    },
    [clearCloseTimer],
  );

  useEffect(() => {
    if (!activeMenu && !mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setActiveMenu(null);
        setMobileOpen(false);
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setActiveMenu(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("mousedown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("mousedown", onPointerDown);
    };
  }, [activeMenu, mobileOpen]);

  const closeAll = () => {
    clearCloseTimer();
    setActiveMenu(null);
    setMobileOpen(false);
  };

  return (
    <>
      {/* Strong backdrop scrim when any desktop mega menu is open */}
      <AnimatePresence>
        {activeMenu && (
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setActiveMenu(null)}
            aria-hidden="true"
            className="hidden md:block fixed inset-0 top-[64px] z-40 bg-[#202920]/35 dark:bg-black/60 backdrop-blur-md"
          />
        )}
      </AnimatePresence>

      {/* Solid backdrop scrim under mobile drawer so hero/cookie banners never collide */}
      <AnimatePresence>
        {mobileOpen && (
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
            className="md:hidden fixed inset-0 top-14 z-40 bg-[#0E140F]/60 dark:bg-black/75 backdrop-blur-sm"
          />
        )}
      </AnimatePresence>

      <header
        ref={headerRef}
        onMouseLeave={scheduleClose}
        className={`w-full border-b sticky top-0 z-50 transition-all duration-200 ${
          scrolled || activeMenu
            ? "border-[#D9CEBA] dark:border-[#2C3F30] bg-[#FAF7F0]/95 dark:bg-[#0E140F]/95 shadow-xs backdrop-blur-md"
            : "border-[#E4DCCB] dark:border-[#233327] bg-[#FAF7F0]/90 dark:bg-[#0E140F]/90 backdrop-blur-md"
        }`}
      >
        <div
          className={`w-full max-w-[1380px] mx-auto px-4 sm:px-6 flex items-center justify-between transition-[height] duration-200 ${
            scrolled ? "h-14 md:h-16" : "h-14 md:h-[72px]"
          }`}
        >
          {/* Preserved Brand Mark */}
          <CambiumLogo size="md" href="/" />

          {/* Preserved 4-item Primary Navigation becoming contextual Mega Menu triggers */}
          <nav aria-label="Landing primary navigation" className="hidden md:flex items-center gap-6">
            {TRIGGERS.map(({ id, label, href }) => {
              const isOpen = activeMenu === id;
              return (
                <a
                  key={id}
                  href={href}
                  aria-expanded={isOpen}
                  onMouseEnter={() => openMenu(id)}
                  onFocus={() => openMenu(id)}
                  onClick={(e) => {
                    e.preventDefault();
                    setActiveMenu((prev) => (prev === id ? null : id));
                  }}
                  className={`font-sans text-[14px] font-[450] tracking-[-0.01em] transition-colors duration-150 relative py-2 px-1 inline-flex items-center gap-1 min-h-[36px] no-underline cursor-pointer ${
                    isOpen
                      ? "text-[#202920] dark:text-[#EDEAE2] font-semibold"
                      : "text-[#4A5246] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2]"
                  }`}
                >
                  <span>{label}</span>
                  <ChevronDown
                    size={13}
                    className={`transition-transform duration-150 ${isOpen ? "rotate-180 text-[#3E6248] dark:text-[#4ADE80]" : "opacity-60"}`}
                    aria-hidden="true"
                  />
                  {isOpen && (
                    <m.span
                      layoutId="cambium-landing-nav-indicator"
                      aria-hidden="true"
                      transition={CAMBIUM_SPRING.tabIndicator}
                      className="absolute -bottom-[1px] left-0 right-0 h-[2px] rounded-full bg-[#3E6248] dark:bg-[#4ADE80]"
                    />
                  )}
                </a>
              );
            })}
          </nav>

          {/* Preserved Right Action Threshold: Search, ThemeToggle, User/Sign-in/CTA */}
          <div className="hidden md:flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                closeAll();
                const input = document.querySelector<HTMLInputElement>(
                  '#hero input[type="search"], #hero input[type="text"]',
                );
                if (input) {
                  input.scrollIntoView({ behavior: "smooth", block: "center" });
                  input.focus();
                }
              }}
              aria-label="Search Cambium research"
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-[#E4DCCB] dark:border-[#233327] bg-white/80 dark:bg-[#131C15] text-xs font-sans text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] hover:border-[#3E6248]/40 dark:hover:border-[#4ADE80]/40 transition-colors cursor-pointer"
            >
              <Search size={13} aria-hidden="true" />
              <span>Search</span>
            </button>

            <ThemeToggle />

            {isAuthenticated ? (
              <div className="flex items-center gap-3">
                <span className="font-sans text-[13px] font-medium text-[#4A5246] dark:text-[#A3B899] truncate max-w-[140px]">
                  {user?.fullName?.split(" ")[0] || "Scholar"}
                </span>
                <Link
                  href="/dashboard"
                  prefetch={true}
                  className="bg-[#3E6248] hover:bg-[#293E30] dark:bg-[#4ADE80] dark:hover:bg-[#22C55E] text-[#FAF7F0] dark:text-[#0E140F] px-5 py-2 rounded-full font-sans text-xs font-semibold tracking-wide uppercase shadow-sm shadow-[#3E6248]/20 transition-all duration-150 hover:-translate-y-0.5 active:scale-95 inline-flex items-center gap-1.5 justify-center min-h-[36px] text-center no-underline border border-[#66866A]/30 dark:border-[#4ADE80]/30"
                >
                  <span>Enter Dashboard</span>
                  <ArrowUpRight size={13} />
                </Link>
              </div>
            ) : (
              <>
                <Link
                  href="/sign-in"
                  prefetch={true}
                  className="font-sans text-[14px] font-medium text-[#4A5246] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] transition-colors no-underline py-2 px-2.5 inline-flex items-center min-h-[36px]"
                >
                  Sign in
                </Link>
                <Link
                  href="/sign-up"
                  prefetch={true}
                  className="bg-[#3E6248] hover:bg-[#293E30] dark:bg-[#4ADE80] dark:hover:bg-[#22C55E] text-[#FAF7F0] dark:text-[#0E140F] px-5 py-2 rounded-full font-sans text-xs font-semibold tracking-wide uppercase shadow-sm shadow-[#3E6248]/20 transition-all duration-150 hover:-translate-y-0.5 active:scale-95 inline-flex items-center justify-center min-h-[36px] text-center no-underline border border-[#66866A]/30 dark:border-[#4ADE80]/30"
                >
                  Create Identity
                </Link>
              </>
            )}
          </div>

          {/* Mobile Controls */}
          <div className="md:hidden flex items-center gap-1.5">
            <ThemeToggle variant="minimal" />
            <button
              type="button"
              onClick={() => setMobileOpen(!mobileOpen)}
              aria-expanded={mobileOpen}
              aria-controls="landing-mobile-nav-drawer"
              className="p-2 text-[#202920] dark:text-[#EDEAE2] bg-transparent border-0 cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg hover:bg-[#F2EBDD] dark:hover:bg-[#18231B] transition-colors active:scale-95"
              aria-label={mobileOpen ? "Close menu" : "Open menu"}
            >
              {mobileOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {/* Desktop Floating Contextual Mega Menu Panel */}
        <AnimatePresence mode="wait">
          {activeMenu && (
            <div
              onMouseEnter={clearCloseTimer}
              className="hidden md:block absolute left-0 right-0 top-full pt-2 px-6 z-50 pointer-events-none"
            >
              <m.div
                key={activeMenu}
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                className="pointer-events-auto max-w-[940px] mx-auto rounded-2xl border border-[#D9CEBA] dark:border-[#2C3F30] bg-[#FAF7F0] dark:bg-[#131C15] shadow-[0_28px_72px_rgba(32,41,32,0.22)] dark:shadow-[0_28px_72px_rgba(0,0,0,0.72)] p-7"
              >
                {activeMenu === "platform" && (
                  <div className="space-y-5">
                    <div className="flex items-center justify-between border-b border-[#E4DCCB] dark:border-[#233327] pb-3.5">
                      <div>
                        <p className="font-mono text-[10px] uppercase tracking-wider text-[#3E6248] dark:text-[#4ADE80] m-0">
                          Explore the Cambium platform
                        </p>
                        <p className="font-serif text-lg text-[#202920] dark:text-[#EDEAE2] m-0 mt-0.5">
                          One connected research environment.
                        </p>
                      </div>
                      <Link
                        href="/dashboard"
                        onClick={closeAll}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#3E6248] dark:text-[#4ADE80] hover:underline no-underline"
                      >
                        <span>Platform overview</span>
                        <ArrowUpRight size={13} />
                      </Link>
                    </div>
                    <div className="grid grid-cols-2 gap-x-8 gap-y-4">
                      {[
                        {
                          title: "Research Workspace",
                          desc: "Organize projects, manuscripts, and team milestones.",
                          href: "/workspace",
                          Icon: LayoutDashboard,
                        },
                        {
                          title: "Research Intelligence",
                          desc: "Connect citations, emerging trends, and source-linked summaries.",
                          href: "/intelligence",
                          Icon: Sparkles,
                        },
                        {
                          title: "Discovery",
                          desc: "Explore active grants, CFPs, and 250M+ OpenAlex works.",
                          href: "/discover",
                          Icon: Compass,
                        },
                        {
                          title: "Collaboration",
                          desc: "Connect verified scholars, co-authors, and institutions.",
                          href: "/community",
                          Icon: Users,
                        },
                        {
                          title: "Research Portfolio",
                          desc: "Showcase ORCID-linked outputs and contribution cadence.",
                          href: "/portfolio",
                          Icon: FolderGit2,
                        },
                        {
                          title: "Connected Knowledge",
                          desc: "Trace 2-hop citation lineage in the Citation Graph.",
                          href: "/graph",
                          Icon: Network,
                        },
                      ].map(({ title, desc, href, Icon }) => (
                        <Link
                          key={title}
                          href={href}
                          onClick={closeAll}
                          className="group flex items-start gap-3 p-2.5 -m-2.5 rounded-xl hover:bg-[#F2EBDD]/70 dark:hover:bg-[#18231B] transition-colors no-underline"
                        >
                          <div className="w-8 h-8 rounded-lg bg-[#DCE6D7]/70 dark:bg-[#1F2E23] text-[#3E6248] dark:text-[#4ADE80] flex items-center justify-center shrink-0 mt-0.5">
                            <Icon size={15} aria-hidden="true" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#202920] dark:text-[#EDEAE2] group-hover:text-[#3E6248] dark:group-hover:text-[#4ADE80] transition-colors m-0 flex items-center gap-1">
                              <span>{title}</span>
                              <ArrowRight size={12} className="opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />
                            </p>
                            <p className="text-xs text-[#62685E] dark:text-[#A3B899] m-0 mt-0.5 leading-relaxed">
                              {desc}
                            </p>
                          </div>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}

                {activeMenu === "research" && (
                  <div className="space-y-5">
                    <div className="flex items-center justify-between border-b border-[#E4DCCB] dark:border-[#233327] pb-3.5">
                      <p className="font-serif text-lg text-[#202920] dark:text-[#EDEAE2] m-0">
                        Explore research and opportunities
                      </p>
                      <Link
                        href="/opportunities"
                        onClick={closeAll}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#3E6248] dark:text-[#4ADE80] hover:underline no-underline"
                      >
                        <span>Explore all research</span>
                        <ArrowRight size={13} />
                      </Link>
                    </div>
                    <div className="grid grid-cols-3 gap-8">
                      <div>
                        <p className="font-mono text-[10px] uppercase tracking-wider text-[#85877B] dark:text-[#A3B899] mb-3">
                          Opportunities
                        </p>
                        <div className="space-y-2.5">
                          {[
                            { label: "Grants & funding", href: "/opportunities" },
                            { label: "Calls for proposals", href: "/opportunities" },
                            { label: "Institutional grants", href: "/grants" },
                          ].map((item) => (
                            <Link
                              key={item.label}
                              href={item.href}
                              onClick={closeAll}
                              className="block text-sm font-medium text-[#202920] dark:text-[#EDEAE2] hover:text-[#3E6248] dark:hover:text-[#4ADE80] transition-colors no-underline"
                            >
                              {item.label}
                            </Link>
                          ))}
                        </div>
                      </div>
                      <div>
                        <p className="font-mono text-[10px] uppercase tracking-wider text-[#85877B] dark:text-[#A3B899] mb-3">
                          Knowledge
                        </p>
                        <div className="space-y-2.5">
                          {[
                            { label: "Publications", href: "/publications" },
                            { label: "Citation graph", href: "/graph" },
                            { label: "Document reader", href: "/agent-reader" },
                          ].map((item) => (
                            <Link
                              key={item.label}
                              href={item.href}
                              onClick={closeAll}
                              className="block text-sm font-medium text-[#202920] dark:text-[#EDEAE2] hover:text-[#3E6248] dark:hover:text-[#4ADE80] transition-colors no-underline"
                            >
                              {item.label}
                            </Link>
                          ))}
                        </div>
                      </div>
                      <div>
                        <p className="font-mono text-[10px] uppercase tracking-wider text-[#85877B] dark:text-[#A3B899] mb-3">
                          Community
                        </p>
                        <div className="space-y-2.5">
                          {[
                            { label: "Researchers", href: "/discover" },
                            { label: "Institutions", href: "/institution-sso" },
                            { label: "Direct collaboration", href: "/messages" },
                          ].map((item) => (
                            <Link
                              key={item.label}
                              href={item.href}
                              onClick={closeAll}
                              className="block text-sm font-medium text-[#202920] dark:text-[#EDEAE2] hover:text-[#3E6248] dark:hover:text-[#4ADE80] transition-colors no-underline"
                            >
                              {item.label}
                            </Link>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {activeMenu === "resources" && (
                  <div className="space-y-5">
                    <div className="flex items-center justify-between border-b border-[#E4DCCB] dark:border-[#233327] pb-3.5">
                      <p className="font-serif text-lg text-[#202920] dark:text-[#EDEAE2] m-0">
                        Supporting the research ecosystem
                      </p>
                      <Link
                        href="/help"
                        onClick={closeAll}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#3E6248] dark:text-[#4ADE80] hover:underline no-underline"
                      >
                        <span>Explore resources</span>
                        <ArrowRight size={13} />
                      </Link>
                    </div>
                    <div className="grid grid-cols-2 gap-5">
                      {[
                        {
                          title: "Documentation",
                          desc: "Understand platform workflows and architecture.",
                          href: "/help",
                          Icon: FileText,
                        },
                        {
                          title: "Changelog",
                          desc: "Explore recent engineering and AI releases.",
                          href: "/changelog",
                          Icon: GitBranch,
                        },
                        {
                          title: "Research guides",
                          desc: "Practical workflows for grants, DOIs, and document summaries.",
                          href: "/help",
                          Icon: BookOpen,
                        },
                        {
                          title: "Help center",
                          desc: "Find answers, policies, and support.",
                          href: "/help",
                          Icon: HelpCircle,
                        },
                      ].map(({ title, desc, href, Icon }) => (
                        <Link
                          key={title}
                          href={href}
                          onClick={closeAll}
                          className="group flex items-start gap-3 p-2.5 -m-2.5 rounded-xl hover:bg-[#F2EBDD]/70 dark:hover:bg-[#18231B] transition-colors no-underline"
                        >
                          <div className="w-8 h-8 rounded-lg bg-[#DCE6D7]/70 dark:bg-[#1F2E23] text-[#3E6248] dark:text-[#4ADE80] flex items-center justify-center shrink-0 mt-0.5">
                            <Icon size={15} aria-hidden="true" />
                          </div>
                          <div>
                            <p className="text-sm font-semibold text-[#202920] dark:text-[#EDEAE2] group-hover:text-[#3E6248] dark:group-hover:text-[#4ADE80] m-0">
                              {title}
                            </p>
                            <p className="text-xs text-[#62685E] dark:text-[#A3B899] m-0 mt-0.5">{desc}</p>
                          </div>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}

                {activeMenu === "about" && (
                  <div className="grid grid-cols-[1.15fr_1fr] gap-8 items-center">
                    <div className="space-y-3 pr-4 border-r border-[#E4DCCB] dark:border-[#233327]">
                      <p className="font-mono text-[10px] uppercase tracking-wider text-[#3E6248] dark:text-[#4ADE80] m-0">
                        Growing knowledge through connection
                      </p>
                      <p className="font-serif text-2xl text-[#202920] dark:text-[#EDEAE2] leading-snug m-0">
                        Built for clarity, provenance, and scholarly depth.
                      </p>
                      <p className="text-xs text-[#62685E] dark:text-[#A3B899] leading-relaxed m-0">
                        Discover the thinking, engineering standards, and institutional governance behind Cambium Research.
                      </p>
                      <Link
                        href="/about"
                        onClick={closeAll}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#3E6248] dark:text-[#4ADE80] hover:underline no-underline pt-1"
                      >
                        <span>Discover Cambium</span>
                        <ArrowRight size={13} />
                      </Link>
                    </div>
                    <div className="space-y-3">
                      {[
                        { title: "Our Mission", desc: "Why Cambium exists.", href: "/about", Icon: Building2 },
                        { title: "Our Principles", desc: "The thinking behind our ecosystem.", href: "/about", Icon: GraduationCap },
                        { title: "A Note from the Builder", desc: "The motivation behind Cambium.", href: "/#builders-note", Icon: MessageSquare },
                      ].map(({ title, desc, href, Icon }) => (
                        <Link
                          key={title}
                          href={href}
                          onClick={closeAll}
                          className="group flex items-start gap-3 p-2 -m-2 rounded-xl hover:bg-[#F2EBDD]/70 dark:hover:bg-[#18231B] transition-colors no-underline"
                        >
                          <div className="w-7 h-7 rounded-lg bg-[#DCE6D7]/70 dark:bg-[#1F2E23] text-[#3E6248] dark:text-[#4ADE80] flex items-center justify-center shrink-0 mt-0.5">
                            <Icon size={14} aria-hidden="true" />
                          </div>
                          <div>
                            <p className="text-sm font-semibold text-[#202920] dark:text-[#EDEAE2] group-hover:text-[#3E6248] dark:group-hover:text-[#4ADE80] m-0">
                              {title}
                            </p>
                            <p className="text-xs text-[#62685E] dark:text-[#A3B899] m-0">{desc}</p>
                          </div>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </m.div>
            </div>
          )}
        </AnimatePresence>

        {/* Mobile Accordion Drawer */}
        <AnimatePresence>
          {mobileOpen && (
            <m.div
              id="landing-mobile-nav-drawer"
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="md:hidden relative z-50 border-b border-[#D9CEBA] dark:border-[#2C3F30] bg-[#FAF7F0] dark:bg-[#0E140F] shadow-2xl px-6 py-5 space-y-3 max-h-[calc(100dvh-56px)] overflow-y-auto"
            >
              {(
                [
                  {
                    id: "platform" as const,
                    label: "Platform",
                    items: [
                      { label: "Research Workspace", href: "/workspace" },
                      { label: "Discovery", href: "/discover" },
                      { label: "Research Intelligence", href: "/intelligence" },
                    ],
                  },
                  {
                    id: "research" as const,
                    label: "Research",
                    items: [
                      { label: "Grants & Funding", href: "/opportunities" },
                      { label: "Publications", href: "/publications" },
                      { label: "Constellation Graph", href: "/graph" },
                    ],
                  },
                  {
                    id: "resources" as const,
                    label: "Resources",
                    items: [
                      { label: "Documentation & Help", href: "/help" },
                      { label: "Changelog", href: "/changelog" },
                      { label: "Pricing", href: "/pricing" },
                    ],
                  },
                  {
                    id: "about" as const,
                    label: "About",
                    items: [
                      { label: "Our Mission", href: "/about" },
                      { label: "Contact", href: "/contact" },
                    ],
                  },
                ]
              ).map((group) => {
                const expanded = mobileExpanded === group.id;
                return (
                  <div key={group.id} className="border-b border-[#E4DCCB]/70 dark:border-[#233327] pb-2">
                    <button
                      type="button"
                      onClick={() => setMobileExpanded(expanded ? null : group.id)}
                      className="w-full flex items-center justify-between py-2 text-[15px] font-medium text-[#202920] dark:text-[#EDEAE2] cursor-pointer"
                    >
                      <span>{group.label}</span>
                      <ChevronDown
                        size={15}
                        className={`transition-transform ${expanded ? "rotate-180 text-[#3E6248] dark:text-[#4ADE80]" : "opacity-60"}`}
                      />
                    </button>
                    {expanded && (
                      <div className="pl-3 pb-2 space-y-1.5">
                        {group.items.map((item) => (
                          <Link
                            key={item.label}
                            href={item.href}
                            onClick={closeAll}
                            className="block py-1.5 text-sm text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] no-underline"
                          >
                            {item.label}
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

              <div className="pt-2 flex flex-col gap-3">
                <div className="flex items-center justify-between py-1">
                  <span className="text-xs font-mono uppercase tracking-wider text-[#62685E] dark:text-[#A3B899]">
                    Appearance Mode
                  </span>
                  <ThemeToggle />
                </div>
                {isAuthenticated ? (
                  <Link
                    href="/dashboard"
                    onClick={closeAll}
                    className="bg-[#3E6248] dark:bg-[#4ADE80] text-[#FAF7F0] dark:text-[#0E140F] py-3 rounded-full text-center text-xs font-semibold uppercase tracking-wider no-underline block"
                  >
                    Enter Dashboard →
                  </Link>
                ) : (
                  <>
                    <Link
                      href="/sign-in"
                      onClick={closeAll}
                      className="text-sm font-medium text-[#202920] dark:text-[#EDEAE2] no-underline block py-1"
                    >
                      Sign in
                    </Link>
                    <Link
                      href="/sign-up"
                      onClick={closeAll}
                      className="bg-[#3E6248] dark:bg-[#4ADE80] text-[#FAF7F0] dark:text-[#0E140F] py-3 rounded-full text-center text-xs font-semibold uppercase tracking-wider no-underline block"
                    >
                      Create Identity →
                    </Link>
                  </>
                )}
              </div>
            </m.div>
          )}
        </AnimatePresence>
      </header>
    </>
  );
}
