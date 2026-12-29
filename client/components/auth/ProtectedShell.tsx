"use client";

import React, { useEffect, useRef } from "react";
import { useAuthStore } from "@/lib/store/useAuthStore";

export function ProtectedShell({ children }: { children: React.ReactNode }) {
  const userId = useAuthStore((state) => state.user?.id);
  const token = useAuthStore((state) => state.token);
  const reconcileWithServer = useAuthStore((state) => state.reconcileWithServer);
  const reconciledTokenRef = useRef<string | null>(null);

  useEffect(() => {
    if (!token || reconciledTokenRef.current === token) return;
    reconciledTokenRef.current = token;
    void reconcileWithServer();
  }, [token, reconcileWithServer]);

  return (
    <div
      key={userId || "anon"}
      className="flex flex-col md:flex-row h-dvh w-full overflow-hidden bg-canvas text-ink-primary font-sans transition-colors duration-200"
    >
      {children}
    </div>
  );
}

export default ProtectedShell;
