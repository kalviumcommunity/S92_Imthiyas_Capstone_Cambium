import Link from "next/link";
import { ReactNode } from "react";
import CambiumLogo from "@/components/CambiumLogo";
import { ArrowLeft } from "lucide-react";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { MotionProvider } from "@/components/motion/MotionProvider";
import { AuthShowcasePanel } from "@/components/auth/AuthShowcasePanel";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <MotionProvider>
      <div className="min-h-[100svh] grid grid-cols-1 md:h-[100svh] md:min-h-0 md:grid-cols-[minmax(430px,45%)_1fr] overflow-hidden bg-[#FAF7F0] dark:bg-[#0E140F] font-sans text-[#202920] dark:text-[#EDEAE2] transition-colors duration-200">
        {/* Left Column — Action-first Enterprise Form Canvas (100% mobile, 45% desktop, fixed non-scrolling on standard screens) */}
        <main
          id="main-content"
          tabIndex={-1}
          className="flex flex-col justify-between min-h-[100svh] md:h-full md:min-h-0 px-6 sm:px-10 lg:px-12 py-5 overflow-y-auto md:overflow-hidden bg-[#FAF7F0] dark:bg-[#0E140F] relative outline-none"
        >
          {/* Uncrowded full-width header */}
          <div className="w-full flex items-center justify-between gap-4 shrink-0">
            <CambiumLogo size="md" href="/" />
            <div className="flex items-center gap-2.5 shrink-0">
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] uppercase tracking-wider transition-colors no-underline whitespace-nowrap group"
              >
                <ArrowLeft
                  size={13}
                  className="text-[#3E6248] dark:text-[#4ADE80] transition-transform group-hover:-translate-x-0.5 shrink-0"
                />
                <span>Back to Home</span>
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
          className="hidden md:flex flex-col justify-center h-full bg-[#F2EBDD] dark:bg-[#131C15] border-l border-[#E4DCCB] dark:border-[#233327] px-10 lg:px-14 py-8 overflow-hidden relative"
        >
          <div className="absolute top-5 right-7 z-30">
            <ThemeToggle variant="minimal" />
          </div>
          <AuthShowcasePanel />
        </aside>
      </div>
    </MotionProvider>
  );
}
