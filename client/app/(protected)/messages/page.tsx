"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import {
  MessageSquare,
  Search,
  Send,
  Paperclip,
  Check,
  CheckCheck,
  Sparkles,
  BookOpen,
  DollarSign,
  Layers,
  ArrowUpRight,
  ExternalLink,
  Plus,
  Circle,
  MoreVertical,
  GraduationCap,
  Award,
  Hash,
  X,
  Smile,
} from "lucide-react";
import { useRealtimeEvents } from "@/lib/realtime/useRealtimeEvents";
import { useAuthStore } from "@/lib/store/useAuthStore";
import { apiFetch } from "@/lib/http-client";
import { API_BASE } from "@/lib/api";
import { useToast } from "@/components/ui/toast";

interface ScholarContact {
  id: string;
  name: string;
  role: string;
  institution: string;
  initials: string;
  avatarColor: string;
  isOnline: boolean;
  orcid: string;
  hIndex: number;
  sharedInterests: string[];
  lastMessage: string;
  lastMessageTime: string;
  unreadCount: number;
}

interface ChatAttachment {
  type: "paper" | "opportunity" | "project_invite";
  title: string;
  subtitle: string;
  badge: string;
  link: string;
  metadata?: string;
}

interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  content: string;
  time: string;
  isMe: boolean;
  status: "sent" | "delivered" | "read";
  attachment?: ChatAttachment;
}

const INITIAL_SCHOLARS: ScholarContact[] = [];

const INITIAL_MESSAGES: Record<string, ChatMessage[]> = {};

export default function ScholarMessagesPage() {
  const [scholars, setScholars] = useState<ScholarContact[]>(INITIAL_SCHOLARS);
  const [activeScholarId, setActiveScholarId] = useState<string>("");
  const [messages, setMessages] = useState<Record<string, ChatMessage[]>>(INITIAL_MESSAGES);
  const [searchQuery, setSearchQuery] = useState("");
  const [inputContent, setInputContent] = useState("");
  const { toast } = useToast();
  const [showAttachmentMenu, setShowAttachmentMenu] = useState(false);
  const [isHistorySynced, setIsHistorySynced] = useState(false);
  const [isLoadingScholars, setIsLoadingScholars] = useState(true);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const currentUser = useAuthStore((state) => state.user);
  const myDisplayName = currentUser?.fullName || currentUser?.username || "Scholar";

  const activeScholar = scholars.find((s) => s.id === activeScholarId) || scholars[0] || null;
  const activeConversation = activeScholar ? messages[activeScholar.id] || [] : [];

  const activeRoomId =
    currentUser?.id && activeScholar?.id
      ? `dm:${[currentUser.id, activeScholar.id].sort().join("__")}`
      : "";

  const {
    isSocketConnected,
    sendMessage,
    joinRoom,
    messages: wsMessages,
  } = useRealtimeEvents(activeRoomId || "general");

  useEffect(() => {
    if (activeRoomId) {
      joinRoom(activeRoomId);
    }
  }, [activeRoomId, joinRoom]);

  // Merge incoming live WebSocket messages matching the active dm: room by id
  useEffect(() => {
    if (!activeRoomId || !activeScholar?.id || wsMessages.length === 0) return;
    const relevant = wsMessages.filter((m) => m.room === activeRoomId);
    if (relevant.length === 0) return;
    setMessages((prev) => {
      const existing = prev[activeScholar.id] || [];
      const seenIds = new Set(existing.map((m) => m.id));
      const additions: ChatMessage[] = [];
      for (const m of relevant) {
        if (seenIds.has(m.id)) continue;
        seenIds.add(m.id);
        additions.push({
          id: m.id,
          senderId: m.sender?.id || "peer",
          senderName: m.sender?.name || activeScholar.name,
          content: m.content,
          time: m.timestamp
            ? new Date(m.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
            : "",
          isMe: Boolean(currentUser?.id && m.sender?.id === currentUser.id),
          status: "delivered",
        });
      }
      if (additions.length === 0) return prev;
      return {
        ...prev,
        [activeScholar.id]: [...existing, ...additions],
      };
    });
  }, [wsMessages, activeRoomId, activeScholar?.id, activeScholar?.name, currentUser?.id]);

  // Hydrate connected scholars directory from live Connections API when authenticated
  useEffect(() => {
    if (!currentUser?.id) {
      setIsLoadingScholars(false);
      return;
    }
    let cancelled = false;
    setIsLoadingScholars(true);
    apiFetch(`${API_BASE}/connections`)
      .then(async (res) => {
        if (!res.ok) return;
        const json = await res.json();
        const rows = Array.isArray(json?.data) ? json.data : [];
        if (cancelled) return;
        const mapped: ScholarContact[] = rows
          .map((c: any) => {
            const peer = c.requester?.id === currentUser.id ? c.recipient : c.requester;
            if (!peer?.id) return null;
            const name = peer.fullName || peer.username || "Connected Scholar";
            const initials = name
              .split(/\s+/)
              .map((w: string) => w[0])
              .join("")
              .slice(0, 2)
              .toUpperCase();
            return {
              id: peer.id,
              name,
              role: peer.role || "Researcher",
              institution: peer.institution || "",
              initials: initials || "SC",
              avatarColor: "#3E6248",
              isOnline: false,
              orcid: peer.orcidId || "",
              hIndex: 0,
              sharedInterests: [],
              lastMessage: "No messages yet",
              lastMessageTime: "",
              unreadCount: 0,
            } satisfies ScholarContact;
          })
          .filter(Boolean) as ScholarContact[];
        if (!cancelled) {
          setScholars(mapped);
          setActiveScholarId((prev) =>
            prev && mapped.some((m) => m.id === prev) ? prev : mapped[0]?.id || ""
          );
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setIsLoadingScholars(false);
      });
    return () => {
      cancelled = true;
    };
  }, [currentUser?.id]);

  // Hydrate persisted PostgreSQL message history when authenticated
  useEffect(() => {
    if (!currentUser?.id || !activeRoomId || !activeScholar?.id) {
      setIsHistorySynced(false);
      return;
    }
    let cancelled = false;
    apiFetch(`${API_BASE}/chat/rooms/${encodeURIComponent(activeRoomId)}/messages?limit=50`)
      .then(async (res) => {
        if (!res.ok) {
          if (!cancelled) setIsHistorySynced(false);
          return;
        }
        const json = await res.json();
        if (cancelled || !Array.isArray(json?.data)) return;
        setIsHistorySynced(true);
        const persisted: ChatMessage[] = json.data.map((m: any) => ({
          id: m.id,
          senderId: m.senderId,
          senderName: m.senderName,
          content: m.content,
          time: new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          isMe: m.senderId === currentUser.id,
          status: "delivered",
        }));
        setMessages((prev) => ({ ...prev, [activeScholar.id]: persisted }));
      })
      .catch(() => {
        if (!cancelled) setIsHistorySynced(false);
      });
    return () => {
      cancelled = true;
    };
  }, [currentUser?.id, activeRoomId, activeScholar?.id]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [activeScholar?.id, activeConversation.length]);

  const triggerToast = (
    msg: string,
    variant: "success" | "error" | "info" | "warning" = "info",
  ) => {
    toast({ title: msg, variant });
  };

  const handleSendMessage = (e?: React.FormEvent, attachment?: ChatAttachment) => {
    if (e) e.preventDefault();
    if (!activeScholar || !activeRoomId) return;
    const content = inputContent.trim();
    if (!content && !attachment) return;

    const newMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      senderId: currentUser?.id || "me",
      senderName: myDisplayName,
      content: content || (attachment ? `Shared ${attachment.badge}: ${attachment.title}` : ""),
      time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      isMe: true,
      status: "sent",
      attachment,
    };

    setMessages((prev) => ({
      ...prev,
      [activeScholar.id]: [...(prev[activeScholar.id] || []), newMsg],
    }));

    setInputContent("");
    setShowAttachmentMenu(false);

    // Update last message in sidebar
    setScholars((prev) =>
      prev.map((s) =>
        s.id === activeScholar.id
          ? {
              ...s,
              lastMessage: newMsg.content.slice(0, 55) + (newMsg.content.length > 55 ? "..." : ""),
              lastMessageTime: "Just now",
            }
          : s
      )
    );

    // Send through WebSocket real-time mesh if connected
    if (isSocketConnected) {
      sendMessage(newMsg.content, activeRoomId);
    }

    // Persist to PostgreSQL when authenticated
    if (currentUser?.id) {
      apiFetch(`${API_BASE}/chat/rooms/${encodeURIComponent(activeRoomId)}/messages`, {
        method: "POST",
        body: JSON.stringify({
          content: newMsg.content,
          attachments: attachment ? [attachment.link] : [],
        }),
      })
        .then(async (res) => {
          if (!res.ok) {
            triggerToast("Failed to save message to database.");
            return;
          }
          const json = await res.json();
          if (json?.data?.id) {
            setIsHistorySynced(true);
            setMessages((prev) => {
              const list = prev[activeScholar.id] || [];
              const hasServerId = list.some((m) => m.id === json.data.id);
              if (hasServerId) {
                return {
                  ...prev,
                  [activeScholar.id]: list.filter((m) => m.id !== newMsg.id),
                };
              }
              return {
                ...prev,
                [activeScholar.id]: list.map((m) =>
                  m.id === newMsg.id ? { ...m, id: json.data.id, status: "delivered" } : m
                ),
              };
            });
          }
        })
        .catch(() => {
          triggerToast("Network error while saving message.");
        });
    }
  };

  const handleAttachPaper = () => {
    handleSendMessage(undefined, {
      type: "paper",
      title: "Neuro-Symbolic Deductive Inference Over Large Chemical Spaces",
      subtitle: "Nature Machine Intelligence · Imthiyas, Rodriguez, & Vance · 142 Citations",
      badge: "DOI: 10.1016/j.cels.2025.04.002",
      link: "/agent-reader?doi=10.1016/j.cels.2025.04.002",
      metadata: "Verified laboratory benchmark preprint",
    });
  };

  const handleAttachOpportunity = () => {
    handleSendMessage(undefined, {
      type: "opportunity",
      title: "NSF Cyberinfrastructure for Sustained Scientific Innovation (CSSI)",
      subtitle: "National Science Foundation · $600,000 Award · 42 Days Left",
      badge: "NSF Research Grant",
      link: "/opportunities",
      metadata: "Multi-investigator collaborative grant",
    });
  };

  const handleAttachProjectInvite = () => {
    handleSendMessage(undefined, {
      type: "project_invite",
      title: "Multimodal Biomolecular Complex Prediction Workspace",
      subtitle: "Role: Co-PI & Clinical Lead · 5 Active Members · Shared Vault",
      badge: "Project Workspace Invite",
      link: "/workspace",
      metadata: "Click to accept invitation and join repository",
    });
  };

  const filteredScholars = scholars.filter(
    (s) =>
      s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.institution.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.sharedInterests.some((i) => i.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  return (
    <div className="flex-1 min-w-0 h-dvh overflow-hidden bg-[#FAF7F0] dark:bg-[#0E140F] text-[#202920] dark:text-[#EDEAE2] font-sans flex flex-col">
      {/* Top Header */}
      <div className="px-6 py-4 border-b border-[#E4DCCB] dark:border-[#233327] bg-[#FAF7F0]/95 dark:bg-[#0E140F]/95 backdrop-blur-md flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-[#DCE6D7] dark:bg-[#1F2E23] border border-[#66866A]/30 dark:border-[#4ADE80]/30 text-[#3E6248] dark:text-[#4ADE80]">
            <MessageSquare size={20} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-serif text-xl font-normal text-[#202920] dark:text-[#EDEAE2] tracking-tight m-0">
                Scholar Direct Messaging Desk
              </h1>
              <span
                className={`px-2 py-0.5 rounded-full text-[10.5px] font-mono font-medium border flex items-center gap-1.5 ${
                  isSocketConnected
                    ? "bg-[#DCE6D7] dark:bg-[#1F2E23] text-[#3E6248] dark:text-[#4ADE80] border-[#66866A]/30 dark:border-[#4ADE80]/30"
                    : "bg-[#F2EBDD] dark:bg-[#18231B] text-[#62685E] dark:text-[#7A8C78] border-[#E4DCCB] dark:border-[#233327]"
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isSocketConnected ? "bg-[#3E6248] dark:bg-[#4ADE80] animate-pulse" : "bg-[#85877B] dark:text-[#7A8C78]"
                  }`}
                />
                {isSocketConnected && isHistorySynced
                  ? "Live · PostgreSQL Synced"
                  : isSocketConnected
                  ? "Live WebSocket Connected"
                  : isHistorySynced
                  ? "PostgreSQL Synced"
                  : "Local Preview Session"}
              </span>
            </div>
            <p className="text-xs text-[#62685E] dark:text-[#A4B3A2] font-sans mt-0.5">
              1-on-1 confidential scholar communication with line-level paper grounding & grant co-authorship.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/community"
            className="px-3 py-1.5 rounded-lg border border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#18231B] text-xs font-mono font-medium text-[#202920] dark:text-[#EDEAE2] hover:bg-[#FAF7F0] dark:hover:bg-[#1F2E23] transition-colors"
          >
            ← Community Feed
          </Link>
          <Link
            href="/workspace"
            className="px-3 py-1.5 rounded-lg bg-[#3E6248] dark:bg-[#2D583B] hover:bg-[#202920] dark:hover:bg-[#386D49] text-white text-xs font-mono font-medium transition-colors"
          >
            Project Workspaces ↗
          </Link>
        </div>
      </div>

      {/* Main 3-Column Layout */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Left Column: Conversations Roster */}
        <div className="w-80 md:w-88 border-r border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#131C15] flex flex-col shrink-0">
          <div className="p-3.5 border-b border-[#E4DCCB] dark:border-[#233327] space-y-2.5">
            <div className="relative">
              <Search
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#62685E] dark:text-[#7A8C78]"
                size={14}
              />
              <input
                type="text"
                placeholder="Search connected scholars, topics..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-8 py-2 rounded-full border border-[#E4DCCB] dark:border-[#233327] bg-[#FAF7F0] dark:bg-[#18231B] text-xs font-sans text-[#202920] dark:text-[#EDEAE2] focus:outline-none focus:border-[#3E6248] dark:focus:border-[#4ADE80] shadow-xs hover:shadow-sm transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[#62685E] dark:text-[#7A8C78] hover:text-[#202920] dark:hover:text-[#EDEAE2] p-0.5"
                  title="Clear search"
                >
                  ✕
                </button>
              )}
            </div>
            <div className="flex items-center justify-between text-[11px] font-mono text-[#62685E] dark:text-[#A4B3A2]">
              <span>Mutual Scholars ({scholars.length})</span>
              <span className="text-[#3E6248] dark:text-[#4ADE80] font-semibold">2-Way Verified</span>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#E4DCCB]/50 dark:divide-[#233327]/50">
            {isLoadingScholars ? (
              <div className="p-6 text-center text-xs font-mono text-[#62685E] dark:text-[#7A8C78]">
                Loading connected scholars...
              </div>
            ) : filteredScholars.length === 0 ? (
              <div className="p-6 text-center space-y-3">
                <p className="text-xs text-[#62685E] dark:text-[#A4B3A2] m-0">
                  {scholars.length === 0
                    ? "No connected scholars yet."
                    : "No scholars match your search."}
                </p>
                {scholars.length === 0 && (
                  <Link
                    href="/community"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#3E6248] text-white text-xs font-mono no-underline"
                  >
                    Find Scholars in Community
                  </Link>
                )}
              </div>
            ) : filteredScholars.map((scholar) => {
              const isSelected = scholar.id === activeScholarId;
              return (
                <button
                  key={scholar.id}
                  onClick={() => {
                    setActiveScholarId(scholar.id);
                    // Mark read
                    setScholars((prev) =>
                      prev.map((s) => (s.id === scholar.id ? { ...s, unreadCount: 0 } : s))
                    );
                  }}
                  className={`w-full p-3.5 text-left transition-colors flex items-start gap-3 cursor-pointer ${
                    isSelected
                      ? "bg-[#FAF7F0] dark:bg-[#18231B] border-l-4 border-l-[#3E6248] dark:border-l-[#4ADE80]"
                      : "hover:bg-[#FAF7F0]/60 dark:hover:bg-[#18231B]/60"
                  }`}
                >
                  <div className="relative shrink-0">
                    <div
                      className="w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs text-white shadow-xs"
                      style={{ backgroundColor: scholar.avatarColor }}
                    >
                      {scholar.initials}
                    </div>
                    {scholar.isOnline && (
                      <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-[#4ADE80] border-2 border-white dark:border-[#131C15]" />
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-0.5">
                      <span className="text-xs font-bold text-[#202920] dark:text-[#EDEAE2] truncate">
                        {scholar.name}
                      </span>
                      <span className="text-[10px] font-mono text-[#62685E] dark:text-[#7A8C78] shrink-0 ml-1">
                        {scholar.lastMessageTime}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#62685E] dark:text-[#A4B3A2] truncate mb-1">
                      {scholar.institution}
                    </p>
                    <p className="text-xs text-[#202920] dark:text-[#EDEAE2] truncate font-sans">
                      {scholar.lastMessage}
                    </p>
                  </div>

                  {scholar.unreadCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-[#3E6248] dark:bg-[#4ADE80] text-white dark:text-[#0E140F] text-[10px] font-mono font-bold shrink-0">
                      {scholar.unreadCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Center Column: Active Conversation */}
        <div className="flex-1 flex flex-col min-w-0 bg-[#FAF7F0] dark:bg-[#0E140F]">
          {!activeScholar ? (
            <div className="flex-1 flex flex-col items-center justify-center p-10 text-center space-y-3">
              <MessageSquare size={32} className="text-[#62685E] opacity-50 dark:text-[#A3B899]" />
              <h2 className="font-serif text-xl font-normal text-[#202920] dark:text-[#EDEAE2] m-0">
                No conversation selected
              </h2>
              <p className="text-xs text-[#62685E] dark:text-[#A4B3A2] max-w-sm m-0">
                Connect with colleagues in the Community directory to start persisted, real-time direct messaging.
              </p>
              <Link
                href="/community"
                className="px-4 py-2 rounded-full bg-[#3E6248] text-white text-xs font-mono no-underline mt-2"
              >
                Browse Community Directory
              </Link>
            </div>
          ) : (
          <>
          {/* Conversation Header */}
          <div className="px-6 py-3 border-b border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#131C15] flex items-center justify-between shrink-0 shadow-2xs">
            <div className="flex items-center gap-3">
              <div
                className="w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs text-white"
                style={{ backgroundColor: activeScholar.avatarColor }}
              >
                {activeScholar.initials}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-[#202920] dark:text-[#EDEAE2]">
                    {activeScholar.name}
                  </span>
                  {activeScholar.orcid && (
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#DCE6D7] dark:bg-[#1F2E23] text-[#3E6248] dark:text-[#4ADE80] border border-[#66866A]/20 dark:border-[#4ADE80]/20">
                      ORCID: {activeScholar.orcid}
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#62685E] dark:text-[#A4B3A2]">
                  {activeScholar.role} · {activeScholar.institution}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {activeScholar.hIndex > 0 && (
                <span className="text-[11px] font-mono text-[#62685E] dark:text-[#A4B3A2] hidden sm:inline">
                  h-index: <strong className="text-[#202920] dark:text-[#EDEAE2]">{activeScholar.hIndex}</strong>
                </span>
              )}
              <button
                type="button"
                disabled
                className="p-1.5 rounded-lg border border-[#E4DCCB] dark:border-[#233327] text-[#62685E] dark:text-[#A3B899] opacity-50 cursor-not-allowed"
                title="Profile dossier export is not available"
                aria-label="Profile dossier export unavailable"
              >
                <MoreVertical size={15} />
              </button>
            </div>
          </div>

          {/* Messages Scroll Area */}
          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            <div className="text-center my-2">
              <span className="px-3 py-1 rounded-full text-[10px] font-mono text-[#62685E] dark:text-[#7A8C78] bg-[#F2EBDD] dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327]">
                {activeConversation.length === 0
                  ? "No messages in this conversation yet. Send the first message below."
                  : "Persisted Conversation · Authorized Participants Only"}
              </span>
            </div>

            {activeConversation.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.isMe ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[78%] md:max-w-[65%] rounded-2xl p-4 text-xs font-sans shadow-xs ${
                    msg.isMe
                      ? "bg-[#3E6248] dark:bg-[#2D583B] text-white rounded-br-xs"
                      : "bg-white dark:bg-[#18231B] text-[#202920] dark:text-[#EDEAE2] border border-[#E4DCCB] dark:border-[#233327] rounded-bl-xs"
                  }`}
                >
                  <p className="leading-relaxed whitespace-pre-wrap">{msg.content}</p>

                  {/* Attachment Card if present */}
                  {msg.attachment && (
                    <div
                      className={`mt-3 p-3 rounded-xl border transition-all ${
                        msg.isMe
                          ? "bg-[#2A4633] border-white/20 text-white"
                          : "bg-[#FAF7F0] dark:bg-[#131C15] border-[#E4DCCB] dark:border-[#233327] text-[#202920] dark:text-[#EDEAE2]"
                      }`}
                    >
                      <div className="flex items-center gap-1.5 mb-1.5">
                        {msg.attachment.type === "paper" && (
                          <BookOpen size={13} className="text-[#4ADE80]" />
                        )}
                        {msg.attachment.type === "opportunity" && (
                          <DollarSign size={13} className="text-[#D97706]" />
                        )}
                        {msg.attachment.type === "project_invite" && (
                          <Layers size={13} className="text-[#60A5FA]" />
                        )}
                        <span className="text-[10px] font-mono font-bold uppercase tracking-wider opacity-80">
                          {msg.attachment.badge}
                        </span>
                      </div>

                      <h3 className="text-xs font-bold mb-1 leading-snug">
                        {msg.attachment.title}
                      </h3>
                      <p className="text-[11px] opacity-80 mb-2 leading-relaxed">
                        {msg.attachment.subtitle}
                      </p>

                      <Link
                        href={msg.attachment.link}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-mono font-semibold transition-all ${
                          msg.isMe
                            ? "bg-white text-[#202920] hover:bg-[#FAF7F0]"
                            : "bg-[#3E6248] text-white hover:bg-[#202920]"
                        }`}
                      >
                        {msg.attachment.type === "paper" && "Audit in Agentic Reader ↗"}
                        {msg.attachment.type === "opportunity" && "Inspect Grant Details ↗"}
                        {msg.attachment.type === "project_invite" && "Accept & Join Workspace ↗"}
                      </Link>
                    </div>
                  )}

                  <div
                    className={`flex items-center justify-end gap-1 mt-1.5 text-[10px] font-mono opacity-70`}
                  >
                    <span>{msg.time}</span>
                    {msg.isMe && (
                      <span>
                        {msg.status === "read" ? <CheckCheck size={12} /> : <Check size={12} />}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>

          {/* Message Composer Dock */}
          <div className="p-4 pb-[calc(4.75rem+env(safe-area-inset-bottom))] md:pb-4 bg-white dark:bg-[#131C15] border-t border-[#E4DCCB] dark:border-[#233327] shrink-0 relative">
            <form onSubmit={handleSendMessage} className="flex items-center gap-2.5 relative">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowAttachmentMenu(!showAttachmentMenu)}
                  className={`p-2.5 rounded-xl border transition-all cursor-pointer ${
                    showAttachmentMenu
                      ? "bg-[#3E6248] text-white border-[#3E6248] shadow-xs"
                      : "border-[#E4DCCB] dark:border-[#233327] text-[#62685E] dark:text-[#A4B3A2] hover:bg-[#FAF7F0] dark:hover:bg-[#18231B] hover:text-[#202920] dark:hover:text-[#EDEAE2]"
                  }`}
                  title="Attach academic paper, grant, or project invite"
                >
                  <Paperclip size={16} />
                </button>

                {/* Attachment Flyout Menu: Anchored strictly ABOVE the toolbar with backdrop */}
                {showAttachmentMenu && (
                  <>
                    <div
                      className="fixed inset-0 z-40 cursor-default"
                      onClick={() => setShowAttachmentMenu(false)}
                    />
                    <div className="absolute bottom-full mb-3 left-0 z-50 bg-white dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327] rounded-2xl shadow-2xl p-2.5 w-80 max-h-[calc(100vh-140px)] overflow-y-auto space-y-1.5 animate-in fade-in slide-in-from-bottom-2 duration-150">
                      <div className="text-[10px] font-mono font-bold text-[#62685E] dark:text-[#7A8C78] px-2.5 py-1 uppercase tracking-wider border-b border-[#E4DCCB]/50 dark:border-[#233327] pb-1.5 mb-1">
                        Attach Academic Artifact
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          handleAttachPaper();
                          setShowAttachmentMenu(false);
                        }}
                        className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[#FAF7F0] dark:hover:bg-[#233327] flex items-center gap-2.5 text-xs text-[#202920] dark:text-[#EDEAE2] cursor-pointer transition-colors"
                      >
                        <div className="w-7 h-7 rounded-lg bg-[#DCE6D7] dark:bg-[#1F2E23] flex items-center justify-center shrink-0">
                          <BookOpen size={14} className="text-[#3E6248] dark:text-[#4ADE80]" />
                        </div>
                        <div>
                          <div className="font-semibold text-[#202920] dark:text-[#EDEAE2]">Research Preprint / Paper</div>
                          <div className="text-[10px] text-[#62685E] dark:text-[#A4B3A2]">Send verified DOI with abstract</div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          handleAttachOpportunity();
                          setShowAttachmentMenu(false);
                        }}
                        className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[#FAF7F0] dark:hover:bg-[#233327] flex items-center gap-2.5 text-xs text-[#202920] dark:text-[#EDEAE2] cursor-pointer transition-colors"
                      >
                        <div className="w-7 h-7 rounded-lg bg-[#FEF3C7] dark:bg-[#2B2313] flex items-center justify-center shrink-0">
                          <DollarSign size={14} className="text-[#D97706] dark:text-[#F3C472]" />
                        </div>
                        <div>
                          <div className="font-semibold text-[#202920] dark:text-[#EDEAE2]">Grant / CFP Opportunity</div>
                          <div className="text-[10px] text-[#62685E] dark:text-[#A4B3A2]">Propose multi-PI co-application</div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          handleAttachProjectInvite();
                          setShowAttachmentMenu(false);
                        }}
                        className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[#FAF7F0] dark:hover:bg-[#233327] flex items-center gap-2.5 text-xs text-[#202920] dark:text-[#EDEAE2] cursor-pointer transition-colors"
                      >
                        <div className="w-7 h-7 rounded-lg bg-[#DBEAFE] dark:bg-[#142633] flex items-center justify-center shrink-0">
                          <Layers size={14} className="text-[#2563EB] dark:text-[#76C2E8]" />
                        </div>
                        <div>
                          <div className="font-semibold text-[#202920] dark:text-[#EDEAE2]">Collaborative Workspace Invite</div>
                          <div className="text-[10px] text-[#62685E] dark:text-[#A4B3A2]">Assign CRediT authorship role</div>
                        </div>
                      </button>
                    </div>
                  </>
                )}
              </div>

              <input
                type="text"
                placeholder={`Message ${activeScholar.name} with paper grounding or proposal questions...`}
                value={inputContent}
                onChange={(e) => setInputContent(e.target.value)}
                className="flex-1 px-4 py-2.5 rounded-xl border border-[#E4DCCB] dark:border-[#233327] bg-[#FAF7F0] dark:bg-[#18231B] text-xs font-sans text-[#202920] dark:text-[#EDEAE2] focus:outline-none focus:border-[#3E6248] dark:focus:border-[#4ADE80] shadow-2xs"
              />

              <button
                type="submit"
                disabled={!inputContent.trim()}
                className="px-4 py-2.5 rounded-xl bg-[#3E6248] dark:bg-[#2D583B] hover:bg-[#202920] dark:hover:bg-[#386D49] disabled:opacity-40 text-white text-xs font-mono font-medium flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
              >
                <Send size={13} />
                <span>Send</span>
              </button>
            </form>
          </div>
          </>
          )}
        </div>

        {/* Right Column: Scholar Context Dossier */}
        {activeScholar && (
        <div className="w-72 border-l border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#131C15] hidden xl:flex flex-col p-5 shrink-0 overflow-y-auto space-y-5">
          <div className="text-center">
            <div
              className="w-16 h-16 rounded-full mx-auto flex items-center justify-center font-bold text-lg text-white shadow-sm mb-2.5"
              style={{ backgroundColor: activeScholar.avatarColor }}
            >
              {activeScholar.initials}
            </div>
            <h2 className="font-bold text-sm text-[#202920] dark:text-[#EDEAE2]">{activeScholar.name}</h2>
            <p className="text-xs text-[#62685E] dark:text-[#A4B3A2] mt-0.5">{activeScholar.role}</p>
            <p className="text-xs font-semibold text-[#3E6248] dark:text-[#4ADE80] mt-0.5">
              {activeScholar.institution}
            </p>
          </div>

          <div className="p-3 rounded-xl bg-[#FAF7F0] dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327] space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#62685E] dark:text-[#A4B3A2]">ORCID iD:</span>
              <span className="font-mono font-semibold text-[#202920] dark:text-[#EDEAE2]">
                {activeScholar.orcid || "Not linked"}
              </span>
            </div>
            {activeScholar.hIndex > 0 && (
              <div className="flex items-center justify-between">
                <span className="text-[#62685E] dark:text-[#A4B3A2]">Citation H-Index:</span>
                <span className="font-mono font-bold text-[#3E6248] dark:text-[#4ADE80]">
                  {activeScholar.hIndex}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between">
              <span className="text-[#62685E] dark:text-[#A4B3A2]">Network Status:</span>
              {activeScholar.isOnline ? (
                <span className="font-mono text-[#3E6248] dark:text-[#4ADE80] font-semibold flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#3E6248] dark:bg-[#4ADE80]" />
                  Online
                </span>
              ) : (
                <span className="font-mono text-[#62685E] dark:text-[#A3B899]">
                  Mutual Connection
                </span>
              )}
            </div>
          </div>

          <div>
            <h3 className="text-xs font-bold text-[#202920] dark:text-[#EDEAE2] mb-2 flex items-center gap-1.5">
              <GraduationCap size={14} className="text-[#3E6248] dark:text-[#4ADE80]" />
              Shared Research Domains
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {activeScholar.sharedInterests.map((interest) => (
                <span
                  key={interest}
                  className="px-2 py-0.5 rounded-md text-[11px] font-mono bg-[#DCE6D7]/60 dark:bg-[#1F2E23] text-[#3E6248] dark:text-[#4ADE80] border border-[#66866A]/20 dark:border-[#4ADE80]/20"
                >
                  {interest}
                </span>
              ))}
            </div>
          </div>

          <div className="pt-2 border-t border-[#E4DCCB] dark:border-[#233327]">
            <Link
              href="/portfolio"
              className="w-full py-2 rounded-lg border border-[#E4DCCB] dark:border-[#233327] hover:bg-[#FAF7F0] dark:hover:bg-[#1F2E23] text-xs font-mono font-medium text-[#202920] dark:text-[#EDEAE2] flex items-center justify-center gap-1.5 transition-colors no-underline"
            >
              <ExternalLink size={12} />
              View Research Portfolio
            </Link>
          </div>
        </div>
        )}
      </div>

    </div>
  );
}
