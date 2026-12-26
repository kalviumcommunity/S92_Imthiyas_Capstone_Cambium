"use client";

import React from "react";
import { useOfflineSync } from "@/lib/offline/useOfflineSync";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { WifiOff, RefreshCw, Database } from "lucide-react";
import { AnimatePresence, m } from "framer-motion";
import { CAMBIUM_DURATION, CAMBIUM_EASING } from "@/lib/motion/motion-tokens";

export default function OfflineBanner() {
  const { isOnline, outboxCount, cachedCount, isSyncing, syncOutbox } = useOfflineSync();
  const { t } = useLanguage();
  const isVisible = !(isOnline && outboxCount === 0);

  return (
    <AnimatePresence initial={false}>
      {isVisible && (
        <m.div
          key="cambium-offline-banner"
          role="status"
          aria-live="polite"
          initial={{ opacity: 0.01, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: CAMBIUM_DURATION.fast, ease: [...CAMBIUM_EASING.livingEaseOut] }}
          className={`w-full py-2 px-4 pb-[max(0.5rem,env(safe-area-inset-bottom))] border-b text-xs flex flex-wrap items-center justify-between gap-3 transition-colors ${
            !isOnline
              ? "bg-[#A36A4F]/12 border-[#A36A4F]/35 text-[#7E4A32] dark:bg-[#A36A4F]/20 dark:border-[#A36A4F]/40 dark:text-[#E8A588]"
              : "bg-[#DCE6D7] border-[#3E6248]/30 text-[#173F35] dark:bg-[#18281D] dark:border-[#4ADE80]/30 dark:text-[#86EFAC]"
          }`}
        >
      <div className="flex items-center gap-2 min-w-0">
        {!isOnline ? (
          <WifiOff size={14} className="shrink-0 text-[#7E4A32] dark:text-[#E8A588]" />
        ) : (
          <Database size={14} className="shrink-0 text-[#3E6248] dark:text-[#4ADE80]" />
        )}
        <span className="font-semibold">
          {!isOnline
            ? t("common.offline", "Offline Mode Active")
            : `${outboxCount} ${outboxCount === 1 ? "change" : "changes"} queued locally`}
        </span>
        <span className="hidden sm:inline text-xs text-[#62685E] dark:text-[#A3B899]">
          {!isOnline
            ? t("common.offline_desc", "Saved to local IndexedDB. Pending edits remain queued until synced online.")
            : "Pending replay to Cambium API."}
        </span>
        {cachedCount > 0 && (
          <span className="px-2 py-0.5 rounded-full bg-black/5 dark:bg-white/10 font-mono text-[10px] shrink-0">
            {cachedCount} cached grants
          </span>
        )}
      </div>

      <div className="flex items-center gap-2">
        {outboxCount > 0 && (
          <button
            type="button"
            onClick={syncOutbox}
            disabled={!isOnline || isSyncing}
            className="px-2.5 py-1 rounded bg-[#3E6248] text-[#FAF7F0] hover:bg-[#2E4B36] dark:bg-[#4ADE80] dark:text-[#0E140F] dark:hover:bg-[#38C86E] disabled:opacity-50 font-mono text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <RefreshCw size={11} className={isSyncing ? "animate-spin" : ""} />
            {isSyncing ? "Syncing..." : t("common.sync_now", "Sync Pending Outbox")}
          </button>
        )}
      </div>
        </m.div>
      )}
    </AnimatePresence>
  );
}
