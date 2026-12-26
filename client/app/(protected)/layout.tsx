import React from "react";
import type { Metadata } from "next";
import GlobalSidebar from "@/components/GlobalSidebar";
import MobileNavigation from "@/components/MobileNavigation";
import OfflineBanner from "@/components/OfflineBanner";
import { MotionProvider } from "@/components/motion/MotionProvider";
import { ToastProvider } from "@/components/ui/toast";
import { ProtectedGlobalOverlays } from "@/components/ProtectedGlobalOverlays";
import { AuthGuard } from "@/components/auth/AuthGuard";

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: true,
  },
};

export default function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <MotionProvider>
    <ToastProvider>
      <AuthGuard>
        <div className="flex flex-col md:flex-row h-dvh w-full overflow-hidden bg-canvas text-ink-primary font-sans transition-colors duration-200">
          {/* Mobile Navigation Shell (Top bar + Drawer + Bottom dock, md:hidden) */}
          <MobileNavigation />

          {/* Persistent Desktop Global Navigation Shell (hidden on mobile, md:flex) */}
          <GlobalSidebar />

          {/* Screen Content Container with Crisp GPU Transition */}
          <main
            id="main-content"
            tabIndex={-1}
            className="flex-1 min-w-0 h-full overflow-hidden flex flex-col pb-[calc(3.5rem+env(safe-area-inset-bottom))] md:pb-0 transition-opacity duration-150 ease-out outline-none"
          >
            <OfflineBanner />
            {children}
          </main>

          {/* Global Overlays, Floating AI & Modals (dynamically code-split) */}
          <ProtectedGlobalOverlays />
        </div>
      </AuthGuard>
    </ToastProvider>
    </MotionProvider>
  );
}
