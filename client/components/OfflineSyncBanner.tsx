"use client";

import React, { useState, useEffect, useCallback } from "react";
import { WifiOff, Database, AlertCircle } from "lucide-react";
import {
  getOfflineOpportunities,
  getPendingSyncMutations,
} from "@/lib/storage/offline-store";
import { useOnlineStatus } from "@/lib/hooks/use-online-status";

/**
 * Honest offline/queued-mutation status indicator.
 * Note: This component never deletes queued IndexedDB mutations without verified
 * server replay. Queued edits are preserved locally until replayed by the
 * unified offline sync engine.
 */
export default function OfflineSyncBanner() {
  const isOnline = useOnlineStatus();
  const [cachedCount, setCachedCount] = useState<number>(0);
  const [pendingCount, setPendingCount] = useState<number>(0);

  const updateCounts = useCallback(async () => {
    if (typeof window === "undefined") return;
    try {
      const [cached, pending] = await Promise.all([
        getOfflineOpportunities(),
        getPendingSyncMutations(),
      ]);
      setCachedCount(cached.length);
      setPendingCount(pending.length);
    } catch {
      // IndexedDB may be blocked in restricted browsing contexts
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    void updateCounts();

    window.addEventListener("online", updateCounts);
    window.addEventListener("offline", updateCounts);

    return () => {
      window.removeEventListener("online", updateCounts);
      window.removeEventListener("offline", updateCounts);
    };
  }, [updateCounts]);

  // If online and no locally queued edits remain, stay hidden.
  if (isOnline && pendingCount === 0) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] left-4 right-4 sm:left-auto sm:right-5 md:bottom-5 z-[60] isolate sm:max-w-md pointer-events-auto"
    >
      {!isOnline ? (
        <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-[#FAF7F0] dark:bg-[#18231B] text-[#202920] dark:text-[#EDEAE2] border border-[#E4DCCB] dark:border-[#28382C] shadow-xl">
          <div className="p-2 rounded-lg bg-[#A36A4F]/15 dark:bg-[#A36A4F]/25 text-[#7E4A32] dark:text-[#E8A588] shrink-0">
            <WifiOff size={18} />
          </div>
          <div className="flex-1 min-w-0 text-xs">
            <p className="font-semibold text-[#7E4A32] dark:text-[#E8A588] m-0">
              Offline Mode Active
            </p>
            <p className="text-[#62685E] dark:text-[#A3B899] m-0 mt-0.5 leading-snug">
              {cachedCount > 0
                ? `Serving ${cachedCount} cached grants from local IndexedDB.`
                : "No network connection. Local changes stay queued in IndexedDB."}
            </p>
          </div>
          {pendingCount > 0 && (
            <span className="px-2 py-0.5 text-[11px] font-mono rounded-md bg-[#FBF5E8] dark:bg-[#2E2514] text-[#7E5812] dark:text-[#F2CE7E] border border-[#E2C898] dark:border-[#5D481E] shrink-0">
              {pendingCount} pending
            </span>
          )}
        </div>
      ) : (
        <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-[#FAF7F0] dark:bg-[#18231B] text-[#202920] dark:text-[#EDEAE2] border border-[#E2C898] dark:border-[#5D481E] shadow-xl">
          <div className="p-2 rounded-lg bg-[#FBF5E8] dark:bg-[#2E2514] text-[#7E5812] dark:text-[#F2CE7E] shrink-0">
            {pendingCount > 0 ? <AlertCircle size={18} /> : <Database size={18} />}
          </div>
          <div className="flex-1 min-w-0 text-xs">
            <p className="font-semibold text-[#202920] dark:text-[#EDEAE2] m-0">
              {pendingCount} local {pendingCount === 1 ? "edit" : "edits"} waiting to sync
            </p>
            <p className="text-[#62685E] dark:text-[#A3B899] m-0 mt-0.5 leading-snug">
              Preserved safely in IndexedDB. Automatic replay has not confirmed delivery yet.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
