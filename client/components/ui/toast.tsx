"use client";

import React, { createContext, useContext, useState, useCallback } from "react";
import { Check, AlertCircle, Info, AlertTriangle, X } from "lucide-react";

export type ToastVariant = "success" | "error" | "info" | "warning";

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant?: ToastVariant;
  duration?: number;
}

interface ToastContextType {
  toast: (options: Omit<ToastItem, "id">) => void;
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastContextType | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    ({ title, description, variant = "success", duration = 3800 }: Omit<ToastItem, "id">) => {
      const id = Math.random().toString(36).substring(2, 9);
      const newToast: ToastItem = { id, title, description, variant, duration };

      setToasts((prev) => [...prev, newToast]);

      if (duration > 0) {
        setTimeout(() => {
          dismiss(id);
        }, duration);
      }
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={{ toast, dismiss }}>
      {children}

      {/* Floating Toast Stack — cleared above mobile dock, no nested MotionConfig */}
      <div className="fixed left-4 right-4 sm:left-auto sm:right-6 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:bottom-6 z-[200] isolate flex flex-col gap-2.5 sm:w-full sm:max-w-sm pointer-events-none">
        {toasts.map((t) => {
          const isSuccess = t.variant === "success" || !t.variant;
          const isError = t.variant === "error";
          const isWarning = t.variant === "warning";

          const icon = isSuccess ? (
            <div className="w-6 h-6 rounded-full bg-[#DCE6D7] dark:bg-[#203326] text-[#3E6248] dark:text-[#4ADE80] flex items-center justify-center shrink-0">
              <Check size={14} className="stroke-[2.5]" />
            </div>
          ) : isError ? (
            <div className="w-6 h-6 rounded-full bg-[#FBF1F0] dark:bg-[#3A1E1C] text-[#9E312A] dark:text-[#FCA5A5] flex items-center justify-center shrink-0">
              <AlertCircle size={14} className="stroke-[2.5]" />
            </div>
          ) : isWarning ? (
            <div className="w-6 h-6 rounded-full bg-[#FBF5E8] dark:bg-[#342812] text-[#7E5812] dark:text-[#FCD34D] flex items-center justify-center shrink-0">
              <AlertTriangle size={14} className="stroke-[2.5]" />
            </div>
          ) : (
            <div className="w-6 h-6 rounded-full bg-[#EEF3F8] dark:bg-[#1C2A38] text-[#2C5278] dark:text-[#93C5FD] flex items-center justify-center shrink-0">
              <Info size={14} className="stroke-[2.5]" />
            </div>
          );

          return (
            <div
              key={t.id}
              role={isError ? "alert" : "status"}
              aria-live={isError ? "assertive" : "polite"}
              aria-atomic="true"
              className={`pointer-events-auto rounded-2xl p-4 shadow-xl flex items-start gap-3 border transition-all animate-in fade-in slide-in-from-bottom-2 duration-200 bg-[#FAF7F0] dark:bg-[#18231B] ${
                isError
                  ? "border-[#D9A7A3] dark:border-[#6B2D29]"
                  : "border-[#E4DCCB] dark:border-[#28382C]"
              }`}
            >
              {icon}
              <div className="flex-1 min-w-0 pt-0.5">
                <p className="font-serif text-[14px] font-semibold text-[#202920] dark:text-[#EDEAE2] leading-snug m-0">
                  {t.title}
                </p>
                {t.description && (
                  <p className="font-sans text-xs text-[#62685E] dark:text-[#A3B899] mt-1 leading-relaxed m-0">
                    {t.description}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismiss(t.id)}
                className="text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] p-1 rounded-md transition-colors bg-transparent border-0 cursor-pointer -mt-1 -mr-1"
                aria-label="Dismiss toast"
              >
                <X size={14} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    // Graceful fallback if invoked outside provider
    return {
      toast: (opts: Omit<ToastItem, "id">) => {
        if (typeof window !== "undefined") {
          console.log(`[Toast ${opts.variant || "info"}]: ${opts.title}`);
        }
      },
      dismiss: () => {},
    };
  }
  return ctx;
}
