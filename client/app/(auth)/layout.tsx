import Link from "next/link";
import { ReactNode } from "react";
import CambiumLogo from "@/components/CambiumLogo";
import { ArrowLeft } from "lucide-react";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { MotionProvider } from "@/components/motion/MotionProvider";
import { CambiumAuthNetwork } from "@/components/auth/CambiumAuthNetwork";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <MotionProvider>
      <div className="min-h-[100svh] grid grid-cols-1 md:h-[100svh] md:min-h-0 md:grid-cols-2 overflow-hidden bg-[#FAF7F0] dark:bg-[#0E140F] font-sans text-[#202920] dark:text-[#EDEAE2] transition-colors duration-200">
        {/* Left Column — Mineral Sand foundation */}
        <div className="hidden md:flex flex-col justify-between h-full bg-[#F2EBDD] dark:bg-[#131C15] border-r border-[#E4DCCB] dark:border-[#233327] px-8 lg:px-14 py-8 overflow-hidden relative">
        {/* Subtle radial ambient accent */}
        <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(circle_at_30%_20%,rgba(102,134,106,0.08)_0%,transparent_60%)]" />

        <div className="w-full max-w-[500px] ml-auto mr-4 lg:mr-8 xl:mr-12 relative z-10">
          <CambiumLogo size="md" href="/" />
        </div>

        <div className="flex flex-col justify-center gap-6 w-full max-w-[500px] ml-auto mr-4 lg:mr-8 xl:mr-12 my-auto py-4 relative z-10">
          <div>
            <p className="text-3xl lg:text-4xl xl:text-[42px] text-[#202920] dark:text-[#EDEAE2] mb-4 font-serif font-normal leading-[1.14] tracking-[-0.02em]">
              Research begins with a{" "}
              <em className="italic text-[#3E6248] dark:text-[#4ADE80] font-serif">
                connection
              </em>
              .
            </p>
            <p className="text-[15.5px] text-[#62685E] dark:text-[#A3B899] font-sans leading-relaxed">
              Discover opportunities, organize your research, connect with collaborators, and bring your scholarly work into one connected workspace.
            </p>
          </div>

          <CambiumAuthNetwork />
        </div>
      </div>

      {/* Right Column (Auth Forms) — Parchment canvas */}
      <main
        id="main-content"
        tabIndex={-1}
        className="flex flex-col justify-center min-h-[100svh] md:h-full md:min-h-0 px-6 sm:px-10 lg:px-14 py-8 md:py-5 overflow-y-auto bg-[#FAF7F0] dark:bg-[#0E140F] relative outline-none"
      >
        <div className="hidden md:block absolute top-6 right-6 z-20">
          <ThemeToggle variant="minimal" />
        </div>
        <div className="md:hidden mb-4 w-full max-w-[420px] mx-auto flex items-center justify-between min-h-[44px]">
          <CambiumLogo size="md" href="/" />
          <ThemeToggle variant="minimal" />
        </div>
        <div className="w-full max-w-[420px] mx-auto md:mx-0 md:mr-auto md:ml-4 lg:md:ml-8 xl:md:ml-12 mb-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] uppercase tracking-wider transition-colors no-underline group"
          >
            <ArrowLeft size={13} className="text-[#3E6248] dark:text-[#4ADE80] transition-transform group-hover:-translate-x-0.5" />
            <span>Back to CAMBIUM RESEARCH</span>
          </Link>
        </div>
        <div className="w-full max-w-[420px] mx-auto md:mx-0 md:mr-auto md:ml-4 lg:md:ml-8 xl:md:ml-12">
          {children}
        </div>
      </main>
    </div>
    </MotionProvider>
  );
}
