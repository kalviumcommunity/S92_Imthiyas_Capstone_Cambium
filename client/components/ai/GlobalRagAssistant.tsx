"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  Sparkles,
  Bot,
  X,
  Send,
  Minimize2,
  Maximize2,
  FileText,
  ShieldCheck,
  BrainCircuit,
  ExternalLink,
  ChevronDown,
  RefreshCw,
} from "lucide-react";
import {
  queryRagEngine,
  ScholarPersona,
  RagResponse,
  RagCitation,
} from "@/lib/ai/rag-engine";
import { AnimatePresence, m as Motion } from "framer-motion";
import { CAMBIUM_DURATION, CAMBIUM_EASING } from "@/lib/motion/motion-tokens";
import { listItemVariants, modalVariants } from "@/lib/motion/variants";
import { isReducedMotionPreferred } from "@/lib/motion/reduced-motion";
import { useAccessibleModal } from "@/components/ui/useAccessibleModal";

interface ChatMessage {
  id: string;
  sender: "user" | "ai";
  text: string;
  persona?: ScholarPersona;
  citations?: RagCitation[];
  timestamp: string;
  source?: "gemini-flash" | "offline-grounded-rag";
  modelUsed?: string;
}

export function GlobalRagAssistant() {
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [activePersona, setActivePersona] = useState<ScholarPersona>("General Assistant");
  const [query, setQuery] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome-1",
      sender: "ai",
      persona: "General Assistant",
      text: "Welcome to **Cambium Scholarly RAG Copilot**. I am grounded in your active research opportunities, preprints, IRB compliance protocols, and FAIR data standards. How may I assist your scholarship today?",
      citations: [
        {
          chunkId: "kb-plat-1",
          title: "Cambium Enterprise Research OS Architecture",
          section: "§1 Modular Architecture",
          page: 1,
          line: "L1-L25",
          snippet: "Next.js 15, React 19, NestJS 10, PostgreSQL 16 pgvector...",
          similarity: 0.95,
        },
      ],
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    },
  ]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const handleSendRef = useRef<((customQuery?: string) => Promise<void>) | null>(null);
  const handleCloseRag = useCallback(() => setIsOpen(false), []);
  const dialogRef = useAccessibleModal<HTMLDivElement>(isOpen && !isMinimized, handleCloseRag);

  useEffect(() => {
    if (isOpen && !isMinimized) {
      messagesEndRef.current?.scrollIntoView({
        behavior: isReducedMotionPreferred() ? "auto" : "smooth",
      });
    }
  }, [isOpen, isMinimized, messages]);

  useEffect(() => {
    if (!isOpen || isMinimized) return;
    const focusTimer = window.setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 80);
    return () => window.clearTimeout(focusTimer);
  }, [isOpen, isMinimized]);

  // Listen for custom trigger event
  useEffect(() => {
    const handleTrigger = (e: CustomEvent<{ query?: string; persona?: ScholarPersona }>) => {
      setIsOpen(true);
      setIsMinimized(false);
      if (e.detail?.persona) {
        setActivePersona(e.detail.persona);
      }
      if (e.detail?.query) {
        setQuery(e.detail.query);
        setTimeout(() => {
          void handleSendRef.current?.(e.detail.query);
        }, 50);
      }
    };

    window.addEventListener("open-cambium-rag" as any, handleTrigger);
    return () => window.removeEventListener("open-cambium-rag" as any, handleTrigger);
  }, []);

  useEffect(() => {
    if (!isOpen || !isMinimized) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [isOpen, isMinimized]);

  const handleSend = useCallback(async (customQuery?: string) => {
    const q = (customQuery || query).trim();
    if (!q || isLoading) return;

    const userMsg: ChatMessage = {
      id: `usr-${Date.now()}`,
      sender: "user",
      text: q,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setQuery("");
    setIsLoading(true);

    try {
      const ragRes: RagResponse = await queryRagEngine({
        query: q,
        persona: activePersona,
        topK: 3,
      });

      const aiMsg: ChatMessage = {
        id: `ai-${Date.now()}`,
        sender: "ai",
        persona: activePersona,
        text: ragRes.answer,
        citations: ragRes.citations,
        source: ragRes.source,
        modelUsed: ragRes.modelUsed,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };

      setMessages((prev) => [...prev, aiMsg]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          sender: "ai",
          persona: activePersona,
          text: "An error occurred while synthesizing grounded research response. Please rephrase or try another scholarly query.",
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  }, [activePersona, isLoading, query]);

  useEffect(() => {
    handleSendRef.current = handleSend;
  }, [handleSend]);

  return (
    <aside aria-label="Cambium Scholarly RAG Copilot">
      <AnimatePresence mode="wait" initial={false}>
        {/* Floating Launcher Button */}
        {!isOpen && (
          <Motion.button
            key="rag-copilot-launcher"
            type="button"
            onClick={() => setIsOpen(true)}
            initial={{ opacity: 0.01, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            transition={{ duration: CAMBIUM_DURATION.fast, ease: [...CAMBIUM_EASING.livingEaseOut] }}
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.97 }}
            title="Open Cambium Scholarly RAG Copilot"
            aria-label="Open Cambium Scholarly RAG Copilot"
            className="fixed bottom-6 right-6 max-sm:bottom-[76px] max-sm:right-6 z-30 flex items-center gap-2 px-3.5 py-2.5 rounded-full bg-[#3E6248] dark:bg-[#1E3A26] text-white shadow-xl hover:bg-[#204033] dark:hover:bg-[#284E34] transition-colors border border-[#FAF7F0]/20 dark:border-[#4ADE80]/30 cursor-pointer group"
          >
            <Sparkles className="w-4 h-4 text-emerald-300" />
            <span className="font-sans text-xs font-semibold tracking-wide">Ask Cambium RAG AI</span>
            <span className="w-2 h-2 rounded-full bg-emerald-400 group-hover:bg-emerald-300" />
          </Motion.button>
        )}

        {/* Floating RAG Modal Window */}
        {isOpen && (
          <Motion.div
            key="rag-copilot-window"
            ref={dialogRef}
            role="dialog"
            aria-modal={!isMinimized ? "true" : undefined}
            aria-label="Research Assistant"
            tabIndex={-1}
            variants={modalVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className={`fixed right-6 z-50 bg-[#FAF7F0] dark:bg-[#121B14] border border-[#E4DCCB] dark:border-[#28382C] rounded-2xl shadow-2xl overflow-hidden flex flex-col transition-[height,width] duration-200 max-sm:right-3 max-sm:left-3 outline-none ${
              isMinimized
                ? "bottom-20 w-80 max-sm:w-auto h-14"
                : "bottom-20 w-[420px] max-w-[94vw] h-[580px] max-h-[calc(100dvh-100px)]"
            }`}
          >
          {/* Header Bar */}
          <div className="flex items-center justify-between px-4 py-3 bg-[#3E6248] text-white select-none shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <Bot className="w-4 h-4 text-emerald-300 shrink-0" />
              <div className="min-w-0">
                <span className="font-serif text-sm font-semibold truncate block">
                  Cambium RAG Copilot
                </span>
                <span className="font-mono text-[10px] text-emerald-200 truncate block">
                  {activePersona} · Grounded Vector Index
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setIsMinimized(!isMinimized)}
                aria-label={isMinimized ? "Maximize RAG chat window" : "Minimize RAG chat window"}
                className="p-1 rounded text-emerald-100 hover:text-white hover:bg-white/10 transition-colors"
                title={isMinimized ? "Maximize" : "Minimize"}
              >
                {isMinimized ? <Maximize2 size={13} /> : <Minimize2 size={13} />}
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close RAG chat window"
                className="p-1 rounded text-emerald-100 hover:text-white hover:bg-white/10 transition-colors"
                title="Close"
              >
                <X size={14} />
              </button>
            </div>
          </div>

          {!isMinimized && (
            <>
              {/* Persona Selector Strip */}
              <div className="flex items-center gap-1 px-3 py-1.5 bg-[#F2EBDD] dark:bg-[#172219] border-b border-[#E4DCCB] dark:border-[#28382C] overflow-x-auto text-[11px] shrink-0 font-sans">
                {(
                  [
                    "General Assistant",
                    "Methodology Auditor",
                    "Statistical Rigor",
                    "Reproducibility Engine",
                  ] as ScholarPersona[]
                ).map((p) => (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={activePersona === p}
                    onClick={() => setActivePersona(p)}
                    className={`px-2.5 py-0.5 rounded-full font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      activePersona === p
                        ? "bg-[#3E6248] text-white font-semibold"
                        : "bg-white dark:bg-[#1E2B21] text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] border border-[#E4DCCB] dark:border-[#2E4133]"
                    }`}
                  >
                    {p.split(" ")[0]}
                  </button>
                ))}
              </div>

              {/* Chat Messages Log */}
              <div
                aria-live="polite"
                aria-label="Copilot conversation history"
                className="flex-1 overflow-y-auto p-4 space-y-3 font-sans text-xs bg-[#FAF7F0] dark:bg-[#0E140F]"
              >
                {messages.map((m) => (
                  <Motion.div
                    key={m.id}
                    variants={listItemVariants}
                    initial="hidden"
                    animate="visible"
                    className={`flex flex-col ${
                      m.sender === "user" ? "items-end" : "items-start"
                    }`}
                  >
                    <div
                      className={`max-w-[88%] p-3 rounded-xl ${
                        m.sender === "user"
                          ? "bg-[#3E6248] text-white rounded-br-none"
                          : "bg-white dark:bg-[#18231B] text-[#202920] dark:text-[#EDEAE2] border border-[#E4DCCB] dark:border-[#28382C] rounded-bl-none shadow-2xs"
                      }`}
                    >
                      {/* Persona tag for AI message */}
                      {m.sender === "ai" && (
                        <div className="flex items-center justify-between gap-2 pb-1.5 mb-1.5 border-b border-[#E4DCCB]/60 dark:border-[#28382C] text-[10px] font-mono text-[#62685E] dark:text-[#A3B899]">
                          <span className="font-semibold text-[#3E6248] dark:text-[#4ADE80]">{m.persona}</span>
                          <span>{m.timestamp}</span>
                        </div>
                      )}

                      <div className="whitespace-pre-wrap leading-relaxed font-sans">
                        {m.text}
                      </div>

                      {/* Evidence Citations */}
                      {m.citations && m.citations.length > 0 ? (
                        <div className="mt-2.5 pt-2 border-t border-[#E4DCCB]/60 dark:border-[#28382C] space-y-1">
                          <span className="font-mono text-[9px] uppercase tracking-wider text-[#62685E] dark:text-[#A3B899] font-bold block">
                            Grounded Line Citations:
                          </span>
                          {m.citations.map((c, i) => (
                            <div
                              key={i}
                              className="p-1.5 rounded bg-[#FAF7F0] dark:bg-[#121B14] border border-[#E4DCCB] dark:border-[#28382C] font-mono text-[10px] text-[#202920] dark:text-[#EDEAE2]"
                            >
                              <span className="font-semibold text-[#3E6248] dark:text-[#4ADE80]">
                                [{c.section}, p. {c.page}, {c.line}]
                              </span>{" "}
                              <span className="text-[#62685E] dark:text-[#A3B899]">{c.title}</span>
                              <div className="text-[9px] text-[#85877B] dark:text-[#7E8B7B] truncate mt-0.5">
                                &ldquo;{c.snippet}&rdquo;
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        m.sender === "ai" &&
                        m.id !== "welcome-1" &&
                        !m.id.startsWith("err-") && (
                          <div className="mt-2 pt-2 border-t border-[#E4DCCB]/60 dark:border-[#28382C] font-mono text-[10px] text-[#85877B] dark:text-[#A3B899]">
                            No matching citations found in local index — refine keywords to ground response.
                          </div>
                        )
                      )}

                      {/* Source attribution */}
                      {m.modelUsed && (
                        <div className="mt-1 text-[9px] font-mono text-[#85877B] dark:text-[#7E8B7B]">
                          Model: {m.modelUsed} ({m.source})
                        </div>
                      )}
                    </div>
                  </Motion.div>
                ))}

                {isLoading && (
                  <div className="flex items-center gap-2 p-3 bg-white dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#28382C] rounded-xl text-xs text-[#62685E] dark:text-[#A3B899] shadow-2xs w-fit">
                    <RefreshCw className="w-3.5 h-3.5 text-[#3E6248] dark:text-[#4ADE80] animate-spin" />
                    <span>Synthesizing grounded scholarly response...</span>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Bottom Query Input */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSend();
                }}
                className="flex items-center gap-2 p-2.5 bg-white dark:bg-[#121B14] border-t border-[#E4DCCB] dark:border-[#28382C] shrink-0"
              >
                <input
                  ref={inputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={`Ask ${activePersona.split(" ")[0]} (grants, proofs, IRB, FAIR)...`}
                  className="flex-1 px-3 py-2 bg-[#FAF7F0] dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#28382C] rounded-lg text-xs font-sans text-[#202920] dark:text-[#EDEAE2] placeholder:text-[#85877B] dark:placeholder:text-[#6E7D72] outline-none focus:border-[#3E6248] dark:focus:border-[#4ADE80]"
                />
                <button
                  type="submit"
                  disabled={!query.trim() || isLoading}
                  aria-label="Send message to RAG Copilot"
                  className="p-2 rounded-lg bg-[#3E6248] text-white hover:bg-[#204033] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <Send size={13} />
                </button>
              </form>
            </>
          )}
          </Motion.div>
        )}
      </AnimatePresence>
    </aside>
  );
}
