"use client";

import { useMemo, useState } from "react";
import { Check, Sparkles, Activity } from "lucide-react";
import { cn } from "@/lib/utils";
import { ReactiveNullState } from "@/components/ui/reactive-null-state";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/toast";
import { useRealtimeEvents } from "@/lib/realtime/useRealtimeEvents";
import { useAccessibleModal } from "@/components/ui/useAccessibleModal";

type Tab = "All" | "Unread" | "Mentions" | "System";

interface NotificationItem {
  id: number | string;
  read: boolean;
  type: "collaboration" | "system";
  rawType?: string;
  title: string;
  sender?: string;
  senderRole?: string;
  avatarInitials?: string;
  avatarBg?: string;
  icon?: React.ReactNode;
  summary: React.ReactNode;
  timestamp: string;
  dateStr: string;
  body: string;
  category: string;
  actionLabel?: string;
  actionHref?: string;
}

const SparkleIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
    <path d="M12 2l2.4 7.6H22l-6.5 4.7 2.5 7.7L12 17.3 6 22l2.5-7.7L2 9.6h7.6L12 2z" fill="#3E6248" />
  </svg>
);

const initialNotifications: NotificationItem[] = [];

function NotificationCard({
  notif,
  onSelect,
  onMarkRead,
}: {
  notif: NotificationItem;
  onSelect: (notif: NotificationItem) => void;
  onMarkRead: (e: React.MouseEvent, id: number | string) => void;
}) {
  return (
    <article
      className={cn(
        "relative rounded-2xl p-6 sm:p-7 border transition-all duration-200 shadow-2xs hover:shadow-md group",
        notif.read
          ? "bg-white dark:bg-[#131C15] border-[#E4DCCB] dark:border-[#233327] hover:border-[#66866A] dark:hover:border-[#4ADE80]/50"
          : "bg-white dark:bg-[#18231B] border-[#66866A] dark:border-[#4ADE80] ring-1 ring-[#3E6248]/15 dark:ring-[#4ADE80]/20 border-l-[6px] border-l-[#3E6248] dark:border-l-[#4ADE80]"
      )}
    >
      {/* Top Header Row with Avatar, Sender, Category Pill, Timestamp & Mark Read Action */}
      <div className="flex items-start justify-between gap-4 mb-4">
        <div className="flex items-center gap-3.5 min-w-0">
          {/* Avatar (44px) */}
          <div className="shrink-0">
            {notif.type === "collaboration" ? (
              <div
                className={cn(
                  "w-11 h-11 rounded-full flex items-center justify-center text-xs font-bold font-sans shadow-2xs border border-[#E4DCCB] dark:border-[#233327]",
                  notif.avatarBg
                )}
              >
                {notif.avatarInitials}
              </div>
            ) : (
              <div className="w-11 h-11 rounded-full bg-[#DCE6D7] dark:bg-[#1F2E23] border border-[#66866A]/30 dark:border-[#4ADE80]/30 flex items-center justify-center text-[#3E6248] dark:text-[#4ADE80] shadow-2xs">
                {notif.icon}
              </div>
            )}
          </div>

          {/* Sender & Role */}
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold text-sm sm:text-base text-[#202920] dark:text-[#EDEAE2] font-sans truncate">
                {notif.sender || "Cambium Research"}
              </span>
              <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-[#F2EBDD] dark:bg-[#1F2E23] text-[#3E6248] dark:text-[#4ADE80] border border-[#E4DCCB] dark:border-[#233327] uppercase tracking-wider font-semibold">
                {notif.category}
              </span>
              {!notif.read && (
                <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold uppercase tracking-wider text-[#3E6248] dark:text-[#4ADE80] bg-[#DCE6D7] dark:bg-[#1F2E23] px-2 py-0.5 rounded-full border border-[#66866A]/30 dark:border-[#4ADE80]/30">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#3E6248] dark:bg-[#4ADE80] animate-pulse" />
                  New
                </span>
              )}
            </div>
            <div className="text-xs text-[#62685E] dark:text-[#7A8C78] font-sans mt-0.5 truncate">
              {notif.senderRole} · {notif.timestamp}
            </div>
          </div>
        </div>

        {/* Action Button: Mark as read/unread */}
        <div className="shrink-0 flex items-center gap-2">
          <button
            onClick={(e) => onMarkRead(e, notif.id)}
            disabled={notif.read}
            className={cn(
              "px-3 py-1.5 rounded-full text-xs font-sans font-medium transition-all flex items-center gap-1.5 border",
              notif.read
                ? "bg-[#FAF7F0] dark:bg-[#131C15] border-[#E4DCCB] dark:border-[#233327] text-[#62685E] dark:text-[#A4B3A2] cursor-default"
                : "bg-[#DCE6D7] dark:bg-[#1F2E23] border-[#66866A]/40 dark:border-[#4ADE80]/40 text-[#3E6248] dark:text-[#4ADE80] hover:bg-[#3E6248] dark:hover:bg-[#4ADE80] hover:text-white dark:hover:text-[#0E140F] cursor-pointer"
            )}
            title={notif.read ? "Already read" : "Mark as read"}
          >
            <Check size={13} strokeWidth={2.5} />
            <span className="hidden sm:inline">{notif.read ? "Read" : "Mark read"}</span>
          </button>
        </div>
      </div>

      {/* Main Subject & Headline */}
      <h2 className="font-serif text-lg sm:text-[19px] font-semibold text-[#202920] dark:text-[#EDEAE2] leading-snug mb-2 group-hover:text-[#3E6248] dark:group-hover:text-[#4ADE80] transition-colors m-0">
        <button
          type="button"
          onClick={() => onSelect(notif)}
          className="text-left bg-transparent border-0 p-0 font-inherit text-inherit cursor-pointer hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3E6248] rounded"
        >
          {notif.title}
        </button>
      </h2>

      {/* Spacious Message Excerpt */}
      <p className="text-sm text-[#62685E] dark:text-[#A4B3A2] font-sans leading-relaxed mb-4 line-clamp-2">
        {notif.body}
      </p>

      {/* Card Footer with Direct Action and Timestamp Details */}
      <div className="flex items-center justify-between pt-3.5 border-t border-[#E4DCCB]/60 dark:border-[#233327] text-xs text-[#62685E] dark:text-[#A3B899] font-sans flex-wrap gap-2">
        <div className="flex items-center gap-2 text-xs font-mono">
          <span>{notif.dateStr}</span>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onSelect(notif)}
            className="text-[#3E6248] dark:text-[#4ADE80] font-semibold text-xs hover:underline flex items-center gap-1 bg-transparent border-0 p-0 cursor-pointer"
          >
            <span>Read full dispatch</span>
            <span aria-hidden="true">→</span>
          </button>
        </div>
      </div>
    </article>
  );
}

const TABS: Tab[] = ["All", "Unread", "Mentions", "System"];

export default function NotificationsPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<Tab>("All");
  const [previewNullState, setPreviewNullState] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>(initialNotifications);
  const [realtimeReadOverrides, setRealtimeReadOverrides] = useState<Record<string, boolean>>({});
  const [selectedNotif, setSelectedNotif] = useState<NotificationItem | null>(null);
  const { toast } = useToast();
  const detailDialogRef = useAccessibleModal(Boolean(selectedNotif), () =>
    setSelectedNotif(null)
  );

  // Connect to real-time distributed SSE & Socket bus
  const { alerts, isSseConnected, markAlertRead, clearAlerts, refreshAlerts } = useRealtimeEvents();
  const realtimeNotifications = useMemo(
    () =>
      alerts.map((alert) => ({
        id: alert.id,
        read: realtimeReadOverrides[alert.id] ?? alert.read,
        type:
          alert.type === "collaboration" ||
          alert.type === "mention" ||
          alert.type === "direct_message" ||
          alert.type === "share" ||
          alert.type === "ownership_transfer"
            ? ("collaboration" as const)
            : ("system" as const),
        rawType: alert.type,
        category: alert.type.toUpperCase(),
        title: alert.title,
        sender: "Cambium Notification Ledger",
        senderRole: "Persistent Event Stream",
        avatarInitials: "CB",
        avatarBg: "bg-[#DCE6D7] text-[#3E6248]",
        icon: <SparkleIcon />,
        summary: (
          <span className="font-sans">
            <strong className="font-semibold text-[#202920]">{alert.title}</strong>
          </span>
        ),
        timestamp: alert.timestamp ? new Date(alert.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "Recent",
        dateStr: alert.timestamp ? new Date(alert.timestamp).toLocaleDateString() : "Persisted Record",
        body: alert.message,
        actionLabel: "Open Related Workspace",
        actionHref: alert.link || "/dashboard",
      })),
    [alerts, realtimeReadOverrides]
  );
  const allNotifications = useMemo(
    () => [...realtimeNotifications, ...notifications],
    [notifications, realtimeNotifications]
  );

  const handleRefreshInbox = async () => {
    const result = await refreshAlerts();
    if (!result.ok) {
      toast({
        title: "Inbox sync failed",
        description: result.error || "Could not fetch persisted notifications from Cambium API.",
        variant: "error",
      });
      return;
    }
    toast({
      title: "Inbox synchronized",
      description: "Fetched latest persisted notifications from Cambium API.",
      variant: "info",
    });
  };

  const markAllRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    setRealtimeReadOverrides((prev) => ({
      ...prev,
      ...Object.fromEntries(alerts.map((alert) => [alert.id, true])),
    }));
    await clearAlerts();
    toast({
      title: "All notifications marked as read",
      description: "Your inbox ledger has been synchronized.",
      variant: "info",
    });
  };

  const markRead = (e: React.MouseEvent, id: number | string) => {
    e.stopPropagation();
    const idStr = String(id);
    const currentlyRead =
      realtimeReadOverrides[idStr] ??
      alerts.find((alert) => alert.id === idStr)?.read ??
      notifications.find((n) => String(n.id) === idStr)?.read ??
      false;
    if (currentlyRead) return;
    setRealtimeReadOverrides((prev) => ({ ...prev, [idStr]: true }));
    markAlertRead(idStr);
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
  };

  const handleSelect = (notif: NotificationItem) => {
    const idStr = String(notif.id);
    setRealtimeReadOverrides((prev) => ({ ...prev, [idStr]: true }));
    markAlertRead(idStr);
    setNotifications((prev) =>
      prev.map((n) => (n.id === notif.id ? { ...n, read: true } : n))
    );
    setSelectedNotif({ ...notif, read: true });
  };

  const filtered = allNotifications.filter((n) => {
    if (activeTab === "All") return true;
    if (activeTab === "Unread") return !n.read;
    if (activeTab === "Mentions") return n.rawType === "mention";
    if (activeTab === "System") return n.type === "system";
    return true;
  });

  const unreadCount = allNotifications.filter((n) => !n.read).length;

  return (
    <div className="flex-1 min-h-dvh overflow-y-auto bg-[#FAF7F0] dark:bg-[#0E140F] font-sans p-6 sm:p-10 pb-24">
      <div className="w-full max-w-4xl mx-auto space-y-7">
        {/* Header with Clear Purpose & Aligned Controls */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-2 border-b border-[#E4DCCB]/60 dark:border-[#233327] pb-5">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="font-serif text-[32px] sm:text-[38px] font-normal tracking-[-0.02em] text-[#202920] dark:text-[#EDEAE2] m-0">
                Research <span className="italic text-[#3E6248] dark:text-[#4ADE80]">Inbox</span>
              </h1>
              {unreadCount > 0 ? (
                <span className="text-xs font-semibold bg-[#DCE6D7] dark:bg-[#1F2E23] text-[#3E6248] dark:text-[#4ADE80] border border-[#66866A]/30 dark:border-[#4ADE80]/30 rounded-full px-2.5 py-0.5 leading-none font-mono">
                  {unreadCount} new
                </span>
              ) : (
                <span className="text-[11px] font-medium text-[#62685E] dark:text-[#7A8C78] bg-[#FAF7F0] dark:bg-[#131C15] border border-[#E4DCCB] dark:border-[#233327] rounded-full px-2.5 py-0.5 font-mono">
                  All caught up
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-[#62685E] dark:text-[#A4B3A2] mt-1 m-0 font-sans">
              Real-time peer reviews, grant deadline alerts, and citation network dispatches.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {/* Live SSE Status Indicator */}
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327] text-[11px] font-mono text-[#3E6248] dark:text-[#4ADE80] shadow-2xs whitespace-nowrap">
              <span className={`w-2 h-2 rounded-full ${isSseConnected ? "bg-[#3E6248] dark:bg-[#4ADE80] animate-pulse" : "bg-[#85877B] dark:text-[#7A8C78]"}`} />
              <span>{isSseConnected ? "Live updates on" : "Reconnecting"}</span>
            </div>

            {/* Mark All Read Button */}
            {unreadCount > 0 && (
              <button
                onClick={markAllRead}
                className="text-xs text-[#202920] dark:text-[#EDEAE2] hover:text-[#3E6248] dark:hover:text-[#4ADE80] transition-colors font-medium font-sans bg-white dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327] hover:bg-[#FAF7F0] dark:hover:bg-[#1F2E23] px-3.5 py-1.5 rounded-full cursor-pointer shadow-2xs whitespace-nowrap flex items-center gap-1.5"
              >
                <Check size={12} className="text-[#3E6248] dark:text-[#4ADE80]" />
                <span>Mark all read</span>
              </button>
            )}

            {/* Visual Divider & Simulation Controls */}
            <div className="h-5 w-px bg-[#E4DCCB] dark:bg-[#233327] hidden sm:block mx-0.5" />
            <div className="inline-flex items-center gap-1.5 bg-[#F4EFE6]/70 dark:bg-[#1F2E23]/60 p-1 rounded-full border border-[#E4DCCB] dark:border-[#233327]">
              <button
                onClick={handleRefreshInbox}
                className="text-[11px] px-3 py-1 rounded-full font-mono uppercase tracking-wider transition-all cursor-pointer border flex items-center gap-1.5 bg-white dark:bg-[#18231B] border-[#3E6248]/30 dark:border-[#4ADE80]/30 text-[#3E6248] dark:text-[#4ADE80] hover:bg-[#DCE6D7] dark:hover:bg-[#28382C] shadow-2xs whitespace-nowrap"
                title="Refresh notifications from database"
              >
                <Activity size={11} className="text-[#3E6248] dark:text-[#4ADE80]" />
                <span>Sync Inbox</span>
              </button>
              {process.env.NODE_ENV !== "production" && (
                <button
                  onClick={() => setPreviewNullState(!previewNullState)}
                  className={cn(
                    "text-[11px] px-3 py-1 rounded-full font-mono uppercase tracking-wider transition-all cursor-pointer border flex items-center gap-1 shadow-2xs whitespace-nowrap",
                    previewNullState
                      ? "bg-[#3E6248] dark:bg-[#4ADE80] text-white dark:text-[#0E140F] border-[#3E6248] dark:border-[#4ADE80]"
                      : "bg-white dark:bg-[#18231B] text-[#62685E] dark:text-[#A4B3A2] border-[#E4DCCB] dark:border-[#233327] hover:bg-[#FAF7F0] dark:hover:bg-[#1F2E23]"
                  )}
                  title="Toggle preview of empty inbox state"
                >
                  <span>{previewNullState ? "Show Stream" : "Preview Empty"}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Filter Tabs Bar (Spacious) */}
        <div className="flex items-center gap-2 p-1.5 rounded-2xl bg-white dark:bg-[#131C15] border border-[#E4DCCB] dark:border-[#233327] shadow-2xs">
          {TABS.map((tab) => {
            const isActive = activeTab === tab;
            return (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={cn(
                  "px-4 py-2 text-xs font-medium transition-all font-sans rounded-xl cursor-pointer",
                  isActive
                    ? "font-semibold bg-[#FAF7F0] dark:bg-[#1F2E23] border border-[#E4DCCB] dark:border-[#233327] shadow-2xs text-[#3E6248] dark:text-[#4ADE80]"
                    : "text-[#62685E] dark:text-[#7A8C78] hover:text-[#202920] dark:hover:text-[#EDEAE2] hover:bg-[#FAF7F0]/60 dark:hover:bg-[#18231B]"
                )}
              >
                {tab}
              </button>
            );
          })}
        </div>

        {/* Spacious Notification Card Boxes (Gap & Padding) */}
        <div className="space-y-4">
          {previewNullState || filtered.length === 0 ? (
            <div className="bg-white dark:bg-[#131C15] border border-[#E4DCCB] dark:border-[#233327] rounded-3xl overflow-hidden p-3 shadow-xs">
              <ReactiveNullState
                title={previewNullState ? "All notifications cleared" : "No active notifications in this category"}
                description={previewNullState ? "You have zero unread notifications. New citations, grant deadlines, and peer review dispatches will arrive here in real time." : "All scholarly peer commentary, citation alerts, and grant milestones for this filter have been reviewed."}
                actionLabel={previewNullState ? "Show Notification Stream" : "Browse Research Opportunities"}
                onAction={() => {
                  if (previewNullState) {
                    setPreviewNullState(false);
                  } else {
                    router.push("/opportunities");
                  }
                }}
              />
            </div>
          ) : (
            filtered.map((notif) => (
              <NotificationCard
                key={notif.id}
                notif={notif}
                onSelect={handleSelect}
                onMarkRead={markRead}
              />
            ))
          )}
        </div>
      </div>

      {/* ─── Scholarly Message Detail Modal (40% - 60% of Screen) ─── */}
      {selectedNotif && (
        <div
          className="fixed inset-0 z-50 bg-[#202920]/45 dark:bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-200"
          onClick={() => setSelectedNotif(null)}
        >
          <div
            ref={detailDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="notif-detail-title"
            tabIndex={-1}
            className="w-full max-w-[560px] md:max-w-[640px] bg-[#FAF7F0] dark:bg-[#131C15] border border-[#E4DCCB] dark:border-[#233327] rounded-2xl shadow-2xl overflow-hidden flex flex-col transition-all"
            style={{ width: "min(92vw, 620px)" }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#18231B]">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#3E6248] dark:bg-[#4ADE80]" />
                <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#3E6248] dark:text-[#4ADE80]">
                  {selectedNotif.category}
                </span>
                <span className="text-[#62685E] dark:text-[#7A8C78] text-xs">·</span>
                <span className="font-mono text-xs text-[#62685E] dark:text-[#7A8C78]">
                  {selectedNotif.dateStr}
                </span>
              </div>
              <button
                onClick={() => setSelectedNotif(null)}
                className="w-8 h-8 rounded-full border border-[#E4DCCB] dark:border-[#233327] flex items-center justify-center text-[#62685E] dark:text-[#A4B3A2] hover:text-[#202920] dark:hover:text-[#EDEAE2] hover:bg-[#F2EBDD] dark:hover:bg-[#1F2E23] transition-colors cursor-pointer text-sm font-semibold"
                aria-label="Close dialog"
              >
                ✕
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 sm:p-7 space-y-5 overflow-y-auto max-h-[70vh]">
              {/* Sender Block */}
              <div className="flex items-center gap-3.5 pb-4 border-b border-[#E4DCCB] dark:border-[#233327]">
                {selectedNotif.type === "collaboration" ? (
                  <div className={cn("w-11 h-11 rounded-full flex items-center justify-center shrink-0 text-sm font-bold font-sans", selectedNotif.avatarBg)}>
                    {selectedNotif.avatarInitials}
                  </div>
                ) : (
                  <div className="w-11 h-11 rounded-xl bg-[#DCE6D7] dark:bg-[#1F2E23] flex items-center justify-center shrink-0 text-[#3E6248] dark:text-[#4ADE80]">
                    {selectedNotif.icon}
                  </div>
                )}
                <div>
                  <p className="text-base font-semibold text-[#202920] dark:text-[#EDEAE2] font-sans m-0">
                    {selectedNotif.sender || "System Dispatch"}
                  </p>
                  <p className="text-xs text-[#62685E] dark:text-[#A3B899] font-mono m-0">
                    {selectedNotif.senderRole || "Cambium Research Operating System"}
                  </p>
                </div>
              </div>

              {/* Message Title */}
              <div>
                <h2 id="notif-detail-title" className="font-serif text-2xl font-normal text-[#202920] dark:text-[#EDEAE2] leading-snug m-0">
                  {selectedNotif.title}
                </h2>
              </div>

              {/* Message Body Content */}
              <div className="bg-white dark:bg-[#18231B] rounded-xl p-5 border border-[#E4DCCB] dark:border-[#233327] shadow-2xs">
                <p className="text-sm leading-relaxed text-[#202920] dark:text-[#EDEAE2] font-sans whitespace-pre-line">
                  {selectedNotif.body}
                </p>
              </div>

              {/* Action Buttons */}
              <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                <span className="text-[11px] font-mono text-[#62685E] dark:text-[#7A8C78]">
                  Verified Record · Cambium SSOT
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setSelectedNotif(null)}
                    className="px-4 py-2 text-xs font-medium text-[#62685E] dark:text-[#A4B3A2] hover:text-[#202920] dark:hover:text-[#EDEAE2] bg-white dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327] hover:bg-[#F2EBDD] dark:hover:bg-[#1F2E23] rounded-lg transition-colors cursor-pointer"
                  >
                    Dismiss
                  </button>
                  {selectedNotif.actionHref && (
                    <a
                      href={selectedNotif.actionHref}
                      className="px-4 py-2 text-xs font-semibold text-white bg-[#3E6248] dark:bg-[#2D583B] hover:bg-[#202920] dark:hover:bg-[#386D49] rounded-lg transition-colors inline-flex items-center gap-1.5 cursor-pointer no-underline"
                    >
                      <span>{selectedNotif.actionLabel || "Open Record"}</span>
                      <span>→</span>
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
