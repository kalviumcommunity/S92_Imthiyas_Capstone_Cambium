"use client";

import React from "react";
import Link from "next/link";
import CambiumLogo from "@/components/CambiumLogo";
import {
  Lock,
  ShieldAlert,
  ArrowLeft,
  KeyRound,
  Mail,
  LogIn,
} from "lucide-react";

export default function ForbiddenPage() {
  return (
    <div className="min-h-dvh bg-[#FAF7F0] dark:bg-[#0E140F] text-[#202920] dark:text-[#EDEAE2] font-sans flex flex-col justify-between p-6 sm:p-12 relative overflow-x-hidden selection:bg-[#3E6248]/20 selection:text-[#173F35] transition-colors">
      {/* Background Subtle Noise & Grid */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(#E4DCCB_1px,transparent_1px)] dark:bg-[radial-gradient(#233327_1px,transparent_1px)] [background-size:24px_24px] opacity-60 pointer-events-none"
      />

      {/* Top Header */}
      <header className="relative z-10 max-w-6xl mx-auto w-full flex items-center justify-between border-b border-[#E4DCCB] dark:border-[#233327] pb-6">
        <CambiumLogo size="md" badge="Enterprise Security" href="/" />

        <Link
          href="/dashboard"
          className="text-xs font-mono text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] flex items-center gap-1.5 transition-colors no-underline"
        >
          <ArrowLeft size={13} aria-hidden="true" />
          Return to Dashboard
        </Link>
      </header>

      {/* Main Error Container */}
      <main
        id="main-content"
        tabIndex={-1}
        className="relative z-10 max-w-2xl mx-auto w-full my-auto py-12 space-y-8 outline-none"
      >
        <div className="space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FEF3C7] dark:bg-[#2A2112] border border-[#F59E0B]/30 dark:border-amber-500/40 text-[#92400E] dark:text-[#FCD34D]">
            <Lock size={13} aria-hidden="true" />
            <span className="font-mono text-xs uppercase tracking-widest font-semibold">
              HTTP 403 // Access Denied
            </span>
          </div>

          <h1 className="font-serif text-4xl sm:text-5xl font-normal text-[#202920] dark:text-[#EDEAE2] tracking-tight leading-tight m-0">
            Access Restricted
          </h1>

          <p className="font-serif text-base sm:text-lg text-[#62685E] dark:text-[#A3B899] leading-relaxed">
            You do not have permission to view this workspace or resource with your current account.
          </p>
        </div>

        {/* Access Summary Card */}
        <div className="p-6 rounded-2xl bg-white dark:bg-[#131C15] border border-[#E4DCCB] dark:border-[#233327] shadow-xs space-y-4">
          <div className="text-xs font-mono uppercase tracking-wider text-[#62685E] dark:text-[#A3B899] font-semibold">
            Why You Are Seeing This Page
          </div>

          <ul className="space-y-2.5 text-sm font-sans text-[#62685E] dark:text-[#A3B899] list-disc pl-5 m-0">
            <li>This resource may belong to a private team or institutional workspace.</li>
            <li>Your current session may be signed in with a different email address or role.</li>
            <li>Workspace membership must be granted directly by a workspace owner or administrator.</li>
          </ul>
        </div>

        {/* Honest Next Steps */}
        <div className="p-6 rounded-2xl bg-white dark:bg-[#131C15] border border-[#E4DCCB] dark:border-[#233327] shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <ShieldAlert size={16} className="text-[#3E6248] dark:text-[#4ADE80]" aria-hidden="true" />
            <h2 className="font-serif text-base font-semibold text-[#202920] dark:text-[#EDEAE2] m-0">
              How to Request Access
            </h2>
          </div>
          <p className="text-sm text-[#62685E] dark:text-[#A3B899] leading-relaxed m-0">
            In-app access petitions are not yet automated. To gain access, switch to an authorized account or contact your workspace administrator or our support desk directly.
          </p>

          <div className="flex flex-col sm:flex-row flex-wrap gap-3 pt-1">
            <a
              href="mailto:support@cambium.research?subject=Workspace%20Access%20Request%20(HTTP%20403)"
              className="flex-1 min-w-[200px] py-2.5 px-4 rounded-xl bg-[#3E6248] hover:bg-[#173F35] dark:bg-[#4ADE80] dark:hover:bg-[#22C55E] text-white dark:text-[#0E140F] font-mono text-xs uppercase tracking-wider font-semibold transition-all flex items-center justify-center gap-2 shadow-xs no-underline"
            >
              <Mail size={13} aria-hidden="true" />
              Email Support
            </a>

            <Link
              href="/sign-in"
              className="py-2.5 px-4 rounded-xl bg-[#FAF7F0] dark:bg-[#18231B] hover:bg-[#E4DCCB] dark:hover:bg-[#202E24] border border-[#E4DCCB] dark:border-[#233327] text-[#202920] dark:text-[#EDEAE2] font-mono text-xs uppercase tracking-wider font-semibold transition-all flex items-center justify-center gap-2 text-center no-underline"
            >
              <LogIn size={13} aria-hidden="true" />
              Sign In
            </Link>

            <Link
              href="/institution-sso"
              className="py-2.5 px-4 rounded-xl bg-[#FAF7F0] dark:bg-[#18231B] hover:bg-[#E4DCCB] dark:hover:bg-[#202E24] border border-[#E4DCCB] dark:border-[#233327] text-[#202920] dark:text-[#EDEAE2] font-mono text-xs uppercase tracking-wider font-semibold transition-all flex items-center justify-center gap-2 text-center no-underline"
            >
              <KeyRound size={13} aria-hidden="true" />
              Institutional SSO
            </Link>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="relative z-10 max-w-6xl mx-auto w-full pt-6 border-t border-[#E4DCCB] dark:border-[#233327] text-center text-xs font-mono text-[#62685E] dark:text-[#A3B899]">
        Cambium Research · Role-Based Access Control &amp; Workspace Isolation
      </footer>
    </div>
  );
}
