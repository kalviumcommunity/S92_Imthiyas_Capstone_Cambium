"use client";

import { useState, useEffect, useCallback } from "react";
import {
  getOutboxQueue,
  removeOutboxAction,
  OutboxAction,
  getCachedOpportunities,
} from "./offlineStorage";
import { toggleBookmark, removeBookmarkByOpportunity } from "@/lib/api";
import { useOnlineStatus } from "@/lib/hooks/use-online-status";

export function useOfflineSync() {
  const isOnline = useOnlineStatus();
  const [outboxCount, setOutboxCount] = useState<number>(0);
  const [cachedCount, setCachedCount] = useState<number>(0);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [lastSyncTime, setLastSyncTime] = useState<Date | null>(null);

  // Refresh counts
  const refreshCounts = useCallback(async () => {
    try {
      const outbox = await getOutboxQueue();
      setOutboxCount(outbox.length);

      const cached = await getCachedOpportunities();
      setCachedCount(cached.length);
    } catch {
      // IndexedDB might not be available during SSR
    }
  }, []);

  // Process pending outbox actions
  const syncOutbox = useCallback(async () => {
    if (!navigator.onLine || isSyncing) return;

    try {
      setIsSyncing(true);
      const queue = await getOutboxQueue();
      if (queue.length === 0) {
        setIsSyncing(false);
        return;
      }

      console.log(`[OfflineSync] Processing ${queue.length} pending actions...`);

      for (const item of queue) {
        try {
          if (item.action === "TOGGLE_BOOKMARK" && item.payload?.opportunityId) {
            if (item.payload.remove) {
              await removeBookmarkByOpportunity(item.payload.opportunityId);
            } else {
              await toggleBookmark(item.payload.opportunityId);
            }
          }
          // Remove processed action
          await removeOutboxAction(item.id);
        } catch (itemErr) {
          console.error(`[OfflineSync] Action failed for ${item.id}:`, itemErr);
          // If network error, stop processing rest
          if (!navigator.onLine) break;
        }
      }

      setLastSyncTime(new Date());
      await refreshCounts();
    } catch (err) {
      console.error("[OfflineSync] Error during outbox sync:", err);
    } finally {
      setIsSyncing(false);
    }
  }, [isSyncing, refreshCounts]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    let active = true;
    const loadCounts = async () => {
      try {
        const outbox = await getOutboxQueue();
        const cached = await getCachedOpportunities();
        if (active) {
          setOutboxCount(outbox.length);
          setCachedCount(cached.length);
        }
      } catch (error) {
        console.error("[OfflineSync] Unable to load local queue counts:", error);
      }
    };

    void loadCounts();

    // Register Service Worker with active update polling
    if ("serviceWorker" in navigator && process.env.NODE_ENV !== "test") {
      navigator.serviceWorker
        .register("/sw.js")
        .then((registration) => {
          console.log("[ServiceWorker] Registered with scope:", registration.scope);
          // Check for immediate SW updates
          registration.update().catch(() => {});
        })
        .catch((err) => {
          console.warn("[ServiceWorker] Registration failed:", err);
        });

      // Reload once when a new service worker takes control so the scholar sees live bundles
      let hasReloaded = false;
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (!hasReloaded) {
          hasReloaded = true;
          window.location.reload();
        }
      });

      // Listen to messages from SW
      navigator.serviceWorker.addEventListener("message", (event) => {
        if (event.data?.type === "SYNC_OUTBOX_TRIGGERED") {
          syncOutbox();
        }
      });
    }

    const handleOnline = () => {
      syncOutbox();
    };

    window.addEventListener("online", handleOnline);

    return () => {
      active = false;
      window.removeEventListener("online", handleOnline);
    };
  }, [syncOutbox]);

  return {
    isOnline,
    outboxCount,
    cachedCount,
    isSyncing,
    lastSyncTime,
    syncOutbox,
    refreshCounts,
  };
}
