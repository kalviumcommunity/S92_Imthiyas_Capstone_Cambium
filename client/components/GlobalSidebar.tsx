"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { m } from "framer-motion";
import { CAMBIUM_SPRING } from "@/lib/motion/motion-tokens";
import {
  Home,
  Compass,
  Layers,
  Brain,
  LayoutGrid,
  Sparkles,
  BookOpen,
  Briefcase,
  Bell,
  Settings,
  HelpCircle,
  ChevronRight,
  Pin,
  PinOff,
  Search,
  ShieldAlert,
  DollarSign,
  FileCheck,
  Network,
  Bot,
  KeyRound,
  Database,
  Building2,
  Users,
  UploadCloud,
  MessageSquare,
  LogOut,
  Activity,
} from "lucide-react";
import { useAuthStore } from "@/lib/store/useAuthStore";
import { apiFetch, resolveApiV1Base } from "@/lib/http-client";
import { useSubscriptionStore } from "@/lib/store/useSubscriptionStore";
import CambiumLogo from "@/components/CambiumLogo";
import LanguageSelector from "@/components/LanguageSelector";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { useBrowserStorageValue, writeBrowserStorageValue } from "@/lib/hooks/use-browser-storage";
import { useSocket } from "@/lib/hooks/useSocket";
import { NetworkStatusPill } from "@/components/ui/NetworkStatusPill";
import { filterNavItemsByRole } from "@/lib/rbac";

export interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string; size?: number }>;
  badge?: string;
  hasChevron?: boolean;
  i18nKey?: string;
}

export const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: Home, i18nKey: "nav.dashboard" },
  { label: "Discover", href: "/discover", icon: Compass },
  { label: "Constellation Graph", href: "/graph", icon: Network, badge: "2D", i18nKey: "nav.graph" },
  { label: "Agentic Reader", href: "/agent-reader", icon: Bot, badge: "AI", i18nKey: "nav.agent_reader" },
  { label: "Workspace", href: "/workspace", icon: Layers },
  { label: "Upload Materials", href: "/workspace/upload", icon: UploadCloud, badge: "INGEST" },
  { label: "Community Feed", href: "/community", icon: Users },
  { label: "Direct Messages", href: "/messages", icon: MessageSquare, badge: "LIVE" },
  { label: "Intelligence", href: "/intelligence", icon: Brain },
  { label: "Personal OS", href: "/os", icon: LayoutGrid, i18nKey: "nav.os" },
  { label: "Opportunities", href: "/opportunities", icon: Sparkles, i18nKey: "nav.opportunities" },
  { label: "Grants & Awards", href: "/grants", icon: DollarSign, i18nKey: "nav.grants" },
  { label: "Peer Review Desk", href: "/peer-review", icon: FileCheck, i18nKey: "nav.peer_review" },
  { label: "IRB Compliance", href: "/compliance", icon: ShieldAlert, i18nKey: "nav.compliance" },
  { label: "FAIR Data Bridge", href: "/data-management", icon: Database, i18nKey: "nav.data_management" },
  { label: "Lab Workspace", href: "/lab", icon: Building2, i18nKey: "nav.lab" },
  { label: "Security & Audit", href: "/audit", icon: KeyRound, i18nKey: "nav.audit" },
  { label: "Observability", href: "/observability", icon: Activity, badge: "OPS" },
  { label: "Publications", href: "/publications", icon: BookOpen, hasChevron: true, i18nKey: "nav.publications" },
  { label: "Portfolio", href: "/portfolio", icon: Briefcase },
  { label: "Notifications", href: "/notifications", icon: Bell },
];

export default function GlobalSidebar() {
  const router = useRouter();
  const pathname = usePathname() || "";
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const currentPlan = useSubscriptionStore((state) => state.currentPlan);
  const { t } = useLanguage();

  const [isHovered, setIsHovered] = useState(false);
  const [pinFallback, setPinFallback] = useState<boolean | null>(null);
  const [notifCount, setNotifCount] = useState(0);
  const { isConnected: isSocketLive, onEvent } = useSocket({ namespace: '/chat', autoConnect: true });
  const storedPin = useBrowserStorageValue("local", "cambium_sidebar_pinned");
  const isPinned = pinFallback ?? storedPin === "true";
  const hoverTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Fetch live notification count from backend and update on real-time socket push
  useEffect(() => {
    const fetchNotifCount = async () => {
      try {
        const res = await apiFetch(`${resolveApiV1Base()}/notifications/count`, {
          signal: AbortSignal.timeout(4000),
        });
        if (res.ok) {
          const data = await res.json();
          setNotifCount(typeof data.count === 'number' ? data.count : 0);
        }
      } catch {
        // Non-blocking
      }
    };
    fetchNotifCount();
    const interval = setInterval(fetchNotifCount, 60_000);
    const unsubNotif = onEvent('notification_created', () => {
      setNotifCount((prev) => prev + 1);
    });
    return () => {
      clearInterval(interval);
      unsubNotif();
    };
  }, [onEvent]);

  const [avatarError, setAvatarError] = useState(false);

  const togglePin = () => {
    const next = !isPinned;
    try {
      writeBrowserStorageValue("local", "cambium_sidebar_pinned", String(next));
      setPinFallback(null);
    } catch (error) {
      console.error("[GlobalSidebar] Unable to persist sidebar preference:", error);
      setPinFallback(next);
    }
  };

  const handleMouseEnter = () => {
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    setIsHovered(true);
  };

  const handleMouseLeave = () => {
    hoverTimeoutRef.current = setTimeout(() => {
      setIsHovered(false);
    }, 180);
  };

  const handleFocusCapture = () => {
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    setIsHovered(true);
  };

  const handleBlurCapture = (e: React.FocusEvent<HTMLElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setIsHovered(false);
    }
  };

  useEffect(() => {
    return () => {
      if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    };
  }, []);

  const isOpen = isPinned || isHovered;

  const isActive = (href: string) => {
    if (pathname === href || pathname === `/app${href}`) return true;
    if (pathname.startsWith(href + "/") || pathname.startsWith(`/app${href}/`)) return true;
    return false;
  };

  // User display metadata
  const rawName = user?.fullName || user?.name || user?.username || (user?.email ? user.email.split("@")[0] : "Scholar");
  const displayName = rawName.replace(/\s*\([^)]*\)/g, "").trim() || "Scholar";
  const displaySubtitle = user?.role
    ? `${user.role} · ${user.institution || "Cambium Research"}`
    : user?.institution
    ? user.institution
    : user?.email
    ? user.email
    : "Independent Scholar";
  const initials = displayName
    .split(" ")
    .map((n) => n[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase() || "SC";

  return (
    <aside
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onFocusCapture={handleFocusCapture}
      onBlurCapture={handleBlurCapture}
      className={`relative h-[calc(100dvh-20px)] my-2.5 ml-2.5 hidden md:flex flex-col justify-between select-none z-30 flex-shrink-0 bg-[#FAF7F0] dark:bg-[#131C15] border border-[#E4DCCB] dark:border-[#233327] rounded-[26px] shadow-[0_4px_24px_rgba(32,41,32,0.06)] dark:shadow-[0_4px_24px_rgba(0,0,0,0.5)] transition-[width] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        isOpen ? "w-[250px]" : "w-[68px]"
      }`}
      aria-label="Enterprise Scholarly Navigation"
    >
      {/* Top Fixed Header (Brand & Search) */}
      <div className="flex-shrink-0 flex flex-col">
        {/* Brand / Logo Row */}
        <div
          className={`h-16 flex items-center border-b border-[#E4DCCB]/70 dark:border-[#233327]/70 px-3.5 transition-all ${
            isOpen ? "justify-between" : "justify-center"
          }`}
        >
          {isOpen ? (
            <CambiumLogo size="sm" href="/dashboard" />
          ) : (
            <CambiumLogo size="lg" showWordmark={false} href="/dashboard" />
          )}

          {/* Pin Toggle Button (Visible when open) */}
          {isOpen && (
            <button
              type="button"
              onClick={togglePin}
              aria-label={isPinned ? "Unpin sidebar" : "Pin sidebar open"}
              aria-pressed={isPinned}
              title={isPinned ? "Unpin sidebar (collapse to strip)" : "Pin sidebar open"}
              className="p-1.5 rounded-lg text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] hover:bg-[#F2EBDD] dark:hover:bg-[#18231B] transition-colors border-0 bg-transparent cursor-pointer"
            >
              {isPinned ? (
                <Pin className="w-3.5 h-3.5 text-[#3E6248] dark:text-[#4ADE80] fill-[#3E6248] dark:fill-[#4ADE80]" />
              ) : (
                <PinOff className="w-3.5 h-3.5 text-[#62685E] dark:text-[#A3B899]" />
              )}
            </button>
          )}
        </div>

        {/* Global Command Palette Trigger */}
        <div className="px-2 pt-2 pb-1">
          <button
            onClick={() => {
              if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("open-command-palette"));
              }
            }}
            title={!isOpen ? "Command Palette (⌘K)" : undefined}
            className={`w-full flex items-center rounded-xl text-[13px] bg-white dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327] text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] hover:border-[#3E6248]/40 dark:hover:border-[#4ADE80]/40 hover:bg-[#FAF7F0] dark:hover:bg-[#1F2E23] transition-all cursor-pointer shadow-2xs ${
              isOpen ? "px-3 py-2 justify-between" : "w-11 h-11 mx-auto justify-center"
            }`}
          >
            <div className="flex items-center gap-2.5">
              <Search size={16} className="text-[#3E6248] dark:text-[#4ADE80] shrink-0" />
              {isOpen && <span className="font-sans font-medium text-xs">Search Cambium...</span>}
            </div>
            {isOpen && (
              <kbd className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#FAF7F0] dark:bg-[#131C15] border border-[#E4DCCB] dark:border-[#233327] text-[#85877B] dark:text-[#7E8B7B]">
                ⌘K
              </kbd>
            )}
          </button>
        </div>
      </div>

      {/* Middle Scrollable Navigation List (flex-1 min-h-0) */}
      <nav
        aria-label="Primary sidebar navigation"
        className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-2 space-y-1 no-scrollbar"
      >
        {filterNavItemsByRole(NAV_ITEMS, user?.role).map((item) => {
          const active = isActive(item.href);
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch={true}
              onMouseEnter={() => {
                try {
                  router.prefetch(item.href);
                } catch {}
              }}
              onTouchStart={() => {
                try {
                  router.prefetch(item.href);
                } catch {}
              }}
              title={item.label}
              aria-label={item.label}
              aria-current={active ? "page" : undefined}
              className={`flex items-center rounded-xl text-[13.5px] transition-colors duration-200 group no-underline relative overflow-hidden ${
                isOpen ? "px-3 py-2.5 justify-between" : "w-11 h-11 mx-auto justify-center"
              } ${
                active
                  ? "text-[#202920] dark:text-[#EDEAE2] font-semibold shadow-xs"
                  : "text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] hover:bg-[#F2EBDD] dark:hover:bg-[#18231B] font-medium"
              }`}
            >
              {active && (
                <m.span
                  layoutId="cambium-sidebar-active-pill"
                  transition={CAMBIUM_SPRING.tabIndicator}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-xl bg-[#DCE6D7] dark:bg-[#1F2E23] z-0"
                />
              )}
              <div className="relative z-10 flex items-center gap-3 min-w-0">
                <Icon
                  size={19}
                  className={`shrink-0 transition-colors ${
                    active
                      ? "text-[#3E6248] dark:text-[#4ADE80]"
                      : "text-[#62685E] dark:text-[#A3B899] group-hover:text-[#202920] dark:group-hover:text-[#EDEAE2]"
                  }`}
                />
                {isOpen && (
                  <span className="truncate tracking-[-0.01em]">
                    {item.i18nKey ? t(item.i18nKey, item.label) : item.label}
                  </span>
                )}
              </div>

              {isOpen && (
                <div className="relative z-10 flex items-center gap-1.5 shrink-0 ml-1">
                  {/* Dynamic notification badge for /notifications; real-time socket badge for /messages; static for others */}
                  {item.href === "/notifications" ? (
                    notifCount > 0 && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#E4DCCB] dark:bg-[#233327] text-[#3E6248] dark:text-[#4ADE80] font-mono">
                        {notifCount}
                      </span>
                    )
                  ) : item.href === "/messages" ? (
                    <span
                      className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full font-mono flex items-center gap-1 ${
                        isSocketLive
                          ? "bg-[#DCE6D7] dark:bg-[#1A281E] text-[#3E6248] dark:text-[#4ADE80]"
                          : "bg-[#F2EBDD] dark:bg-[#1E2520] text-[#85877B]"
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${isSocketLive ? "bg-[#4ADE80] animate-pulse" : "bg-[#85877B]"}`} />
                      {isSocketLive ? "LIVE" : "SYNC"}
                    </span>
                  ) : item.badge ? (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#E4DCCB] dark:bg-[#233327] text-[#3E6248] dark:text-[#4ADE80] font-mono">
                      {item.badge}
                    </span>
                  ) : null}
                  {item.hasChevron && (
                    <ChevronRight size={14} className="text-[#85877B] dark:text-[#7E8B7B] group-hover:text-[#202920] dark:group-hover:text-[#EDEAE2] transition-colors" />
                  )}
                </div>
              )}

              {/* Collapsed Indicator dot for active */}
              {!isOpen && active && (
                <span className="absolute right-1.5 w-1.5 h-1.5 rounded-full bg-[#3E6248] dark:bg-[#4ADE80]" />
              )}
            </Link>
          );
        })}
      </nav>

      {/* Bottom Fixed Section (Help, Settings, Language, Profile Avatar) */}
      <div className="flex-shrink-0 mt-auto p-2 border-t border-[#E4DCCB]/70 dark:border-[#233327]/70 flex flex-col gap-1">
        {/* Help Center */}
        <Link
          href="/help"
          prefetch={true}
          onMouseEnter={() => {
            try {
              router.prefetch("/help");
            } catch {}
          }}
          onTouchStart={() => {
            try {
              router.prefetch("/help");
            } catch {}
          }}
          title={!isOpen ? "Help Center" : undefined}
          aria-label="Help & Support"
          aria-current={isActive("/help") ? "page" : undefined}
          className={`flex items-center rounded-xl text-[13px] transition-all duration-200 text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] hover:bg-[#F2EBDD] dark:hover:bg-[#18231B] font-medium no-underline ${
            isOpen ? "px-3 py-2 gap-3" : "w-11 h-11 mx-auto justify-center"
          }`}
        >
          <HelpCircle size={18} className="shrink-0 text-[#62685E] dark:text-[#A3B899]" />
          {isOpen && <span className="truncate">{t("nav.help", "Help & Support")}</span>}
        </Link>

        {/* Settings (Directly above profile like in photo) */}
        <Link
          href="/settings"
          prefetch={true}
          onMouseEnter={() => {
            try {
              router.prefetch("/settings");
            } catch {}
          }}
          onTouchStart={() => {
            try {
              router.prefetch("/settings");
            } catch {}
          }}
          title={!isOpen ? "Settings" : undefined}
          aria-label="Settings"
          aria-current={isActive("/settings") ? "page" : undefined}
          className={`flex items-center rounded-xl text-[13px] transition-all duration-200 text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] hover:bg-[#F2EBDD] dark:hover:bg-[#18231B] font-medium no-underline ${
            isActive("/settings")
              ? "bg-[#DCE6D7] dark:bg-[#1F2E23] text-[#202920] dark:text-[#EDEAE2] font-semibold"
              : ""
          } ${
            isOpen ? "px-3 py-2 gap-3" : "w-11 h-11 mx-auto justify-center"
          }`}
        >
          <Settings size={18} className="shrink-0 text-[#62685E] dark:text-[#A3B899]" />
          {isOpen && <span className="truncate">{t("nav.settings", "Settings")}</span>}
        </Link>

        {/* Scholarly Language Selector */}
        <div className={`transition-all ${isOpen ? "px-1.5 py-0.5" : "w-11 h-11 mx-auto flex items-center justify-center my-0.5"}`}>
          <LanguageSelector compact={!isOpen} dropdownAlign={!isOpen ? "flyout-right" : "auto"} />
        </div>

        {/* Tier Status & Quota Pill (Expanded Only) */}
        {isOpen && (
          <div className="px-2 py-1 flex items-center justify-between">
            <Link
              href="/billing"
              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold uppercase tracking-wider bg-[#DCE6D7] dark:bg-[#1A281E] text-[#3E6248] dark:text-[#4ADE80] border border-[#66866A]/20 dark:border-[#4ADE80]/30 hover:opacity-85 transition-opacity no-underline"
              title="Compute Allowance & Billing"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#3E6248] dark:bg-[#4ADE80] animate-pulse" />
              <span>
                {currentPlan === "free"
                  ? "SCHOLAR FREE"
                  : currentPlan === "pro"
                  ? "SCHOLAR PRO"
                  : currentPlan === "team"
                  ? "LAB TEAM"
                  : "CAMPUS ENT"}
              </span>
            </Link>
            <Link
              href="/billing"
              className="text-[10px] font-mono text-[#85877B] dark:text-[#7E8B7B] hover:text-[#3E6248] dark:hover:text-[#4ADE80] transition-colors no-underline"
            >
              Quota →
            </Link>
          </div>
        )}

        {/* Live Network & Edge Telemetry Pill */}
        <div className={`transition-all ${isOpen ? "px-1 py-1 flex justify-center" : "w-11 h-11 mx-auto flex items-center justify-center my-0.5"}`}>
          <NetworkStatusPill
            className={isOpen ? "w-full justify-center" : "mx-auto"}
            showLatency={isOpen}
            compact={!isOpen}
          />
        </div>

        {/* Divider above Profile */}
        <div className="h-[1px] bg-[#E4DCCB]/80 dark:bg-[#233327]/80 my-1 mx-1" />

        {/* Profile Avatar & Info Card (Sign out kept as sibling to avoid nested interactive controls) */}
        <div
          className={`flex items-center rounded-xl transition-all duration-200 hover:bg-[#F2EBDD] dark:hover:bg-[#18231B] group ${
            isOpen ? "p-2 gap-1.5 justify-between" : "w-11 h-11 mx-auto justify-center"
          }`}
        >
          <Link
            href="/profile"
            prefetch={true}
            onMouseEnter={() => {
              try {
                router.prefetch("/profile");
              } catch {}
            }}
            onTouchStart={() => {
              try {
                router.prefetch("/profile");
              } catch {}
            }}
            title={!isOpen ? displayName : undefined}
            aria-label={displayName}
            className={`flex items-center gap-2.5 min-w-0 no-underline ${
              isOpen ? "flex-1" : "w-full h-full justify-center"
            }`}
          >
            {/* Avatar Circle with user?.photo or fallback */}
            <div
              style={{ width: 32, height: 32, minWidth: 32, minHeight: 32, maxWidth: 32, maxHeight: 32 }}
              className="w-8 h-8 min-w-[32px] min-h-[32px] rounded-full bg-[#DCE6D7] dark:bg-[#1A281E] border border-[#66866A]/40 dark:border-[#4ADE80]/40 overflow-hidden flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform shadow-2xs"
            >
              {avatarError ? (
                <span className="text-[11px] font-mono font-bold text-[#3E6248] dark:text-[#4ADE80]">
                  {initials}
                </span>
              ) : (
                <img
                  src={user?.photo || "/Profile.png"}
                  alt={displayName}
                  style={{ width: 32, height: 32, maxWidth: 32, maxHeight: 32, borderRadius: "50%", objectFit: "cover" }}
                  className="w-full h-full object-cover max-w-full max-h-full block"
                  onError={() => setAvatarError(true)}
                />
              )}
            </div>

            {isOpen && (
              <div className="flex flex-col min-w-0 flex-1">
                <span className="text-[13px] font-semibold text-[#202920] dark:text-[#EDEAE2] truncate leading-tight group-hover:text-[#3E6248] dark:group-hover:text-[#4ADE80] transition-colors">
                  {displayName}
                </span>
                <span className="text-[11px] text-[#62685E] dark:text-[#A3B899] truncate leading-tight mt-0.5 font-sans">
                  {displaySubtitle}
                </span>
              </div>
            )}
          </Link>

          {isOpen && (
            <div className="flex items-center gap-1 shrink-0 ml-1">
              <button
                type="button"
                onClick={() => {
                  logout();
                  router.push("/sign-in");
                }}
                title="Sign out of Cambium"
                className="p-1 rounded-md text-[#62685E] dark:text-[#A3B899] hover:text-[#B33D35] dark:hover:text-[#F87171] hover:bg-[#FBEAE8] dark:hover:bg-[#2A1515] transition-colors cursor-pointer border-0 bg-transparent"
                aria-label="Sign out"
              >
                <LogOut size={13} />
              </button>
              <Link
                href="/profile"
                aria-hidden="true"
                tabIndex={-1}
                className="flex items-center text-[#62685E] dark:text-[#A3B899] group-hover:text-[#202920] dark:group-hover:text-[#EDEAE2] transition-colors shrink-0 no-underline"
              >
                <ChevronRight size={14} />
              </Link>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
