import Link from "next/link";
import type { Metadata } from "next";
import { ReactNode } from "react";
import CambiumLogo from "@/components/CambiumLogo";
import { ArrowLeft } from "lucide-react";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { MotionProvider } from "@/components/motion/MotionProvider";
import { AuthShowcasePanel } from "@/components/auth/AuthShowcasePanel";

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: true,
  },
};

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <MotionProvider>
      <div className="min-h-[100svh] grid grid-cols-1 md:h-[100svh] md:min-h-0 md:grid-cols-[minmax(440px,45%)_1fr] overflow-hidden bg-[#F2EBDD] dark:bg-[#131C15] font-sans text-[#202920] dark:text-[#EDEAE2] transition-colors duration-200">
        {/* Left Column — Rounded Elevated Form Surface (100% mobile, 45% desktop, zero vertical scroll) */}
        <main
          id="main-content"
          tabIndex={-1}
          className="flex flex-col justify-between min-h-[100svh] md:h-[calc(100svh-24px)] md:min-h-0 md:my-3 md:ml-3 md:rounded-2xl md:border md:border-[#E4DCCB] md:dark:border-[#233327] md:shadow-[0_14px_40px_rgba(32,41,32,0.06)] dark:md:shadow-[0_14px_40px_rgba(0,0,0,0.45)] px-6 sm:px-9 lg:px-11 pt-7 pb-5 overflow-y-auto md:overflow-hidden bg-[#FAF7F0] dark:bg-[#0E140F] relative outline-none z-10"
        >
          {/* Balanced, slightly lowered top bar aligned with form hierarchy */}
          <div className="w-full max-w-[400px] mx-auto flex items-center justify-between gap-3 shrink-0 pt-1">
            <CambiumLogo size="md" href="/" />
            <div className="flex items-center gap-2 shrink-0">
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[#E4DCCB] dark:border-[#233327] bg-white/80 dark:bg-[#18231B] font-mono text-[11px] text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] hover:border-[#3E6248]/40 dark:hover:border-[#4ADE80]/40 tracking-wide transition-colors no-underline whitespace-nowrap group"
              >
                <ArrowLeft
                  size={12}
                  className="text-[#3E6248] dark:text-[#4ADE80] transition-transform group-hover:-translate-x-0.5 shrink-0"
                />
                <span>Home</span>
              </Link>
              <div className="md:hidden">
                <ThemeToggle variant="minimal" />
              </div>
            </div>
          </div>

          {/* Centered Form Slot */}
          <div className="w-full max-w-[400px] mx-auto my-auto py-2">
            {children}
          </div>

          {/* Compact Footer */}
          <div className="w-full max-w-[400px] mx-auto pt-1 text-[11px] font-mono text-[#85877B] dark:text-[#7D9175] flex items-center justify-between shrink-0">
            <span>Cambium Research OS</span>
            <Link href="/privacy" className="hover:text-[#202920] dark:hover:text-[#EDEAE2] no-underline">
              Privacy &amp; Terms
            </Link>
          </div>
        </main>

        {/* Right Column — Route-Aware Visual Showcase + Top-Right Theme Toggle (Hidden on mobile, 55% desktop) */}
        <aside
          aria-label="Cambium Research Platform Context"
          className="hidden md:flex flex-col justify-center h-full bg-[#F2EBDD] dark:bg-[#131C15] px-10 lg:px-14 py-8 overflow-hidden relative"
        >
          <div className="absolute top-6 right-7 z-30">
            <ThemeToggle variant="minimal" />
          </div>
          <AuthShowcasePanel />
        </aside>
      </div>
    </MotionProvider>
  );
}
