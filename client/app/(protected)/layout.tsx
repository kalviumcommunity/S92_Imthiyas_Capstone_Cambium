import React from "react";
import GlobalSidebar from "@/components/GlobalSidebar";
import MobileNavigation from "@/components/MobileNavigation";
import OfflineBanner from "@/components/OfflineBanner";
import { ToastProvider } from "@/components/ui/toast";
import { ProtectedGlobalOverlays } from "@/components/ProtectedGlobalOverlays";
import { AuthGuard } from "@/components/auth/AuthGuard";

export default function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ToastProvider>
      <AuthGuard>
        <div className="flex flex-col md:flex-row h-screen w-screen overflow-hidden bg-[#FAF7F0] dark:bg-[#0E140F] text-[#202920] dark:text-[#EDEAE2] font-sans transition-colors duration-200">
          {/* Mobile Navigation Shell (Top bar + Drawer + Bottom dock, md:hidden) */}
          <MobileNavigation />

          {/* Persistent Desktop Global Navigation Shell (hidden on mobile, md:flex) */}
          <GlobalSidebar />

          {/* Screen Content Container with Rapid Spatial Context Shift */}
          <div
            id="main-content"
            tabIndex={-1}
            className="flex-1 min-w-0 h-full overflow-hidden flex flex-col pb-14 md:pb-0 animate-in fade-in zoom-in-[0.99] duration-150 ease-out outline-none"
          >
            <OfflineBanner />
            {children}
          </div>

          {/* Global Overlays, Floating AI & Modals (dynamically code-split) */}
          <ProtectedGlobalOverlays />
        </div>
      </AuthGuard>
    </ToastProvider>
  );
}
