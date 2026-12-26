"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import CambiumLogo from "@/components/CambiumLogo";
import {
  Clock,
  Zap,
  ArrowLeft,
  ArrowRight,
  Mail,
} from "lucide-react";

export default function RateLimitedPage() {
  const [secondsRemaining, setSecondsRemaining] = useState(874); // Default cooldown window

  useEffect(() => {
    const timer = setInterval(() => {
      setSecondsRemaining((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  return (
    <div className="min-h-dvh bg-[#FAF7F0] dark:bg-[#0E140F] text-[#202920] dark:text-[#EDEAE2] font-sans flex flex-col justify-between p-6 sm:p-12 relative overflow-x-hidden selection:bg-[#3E6248]/20 selection:text-[#173F35] transition-colors">
      {/* Background Subtle Noise & Grid */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(#E4DCCB_1px,transparent_1px)] dark:bg-[radial-gradient(#233327_1px,transparent_1px)] [background-size:24px_24px] opacity-60 pointer-events-none"
      />

      {/* Top Header */}
      <header className="relative z-10 max-w-6xl mx-auto w-full flex items-center justify-between border-b border-[#E4DCCB] dark:border-[#233327] pb-6">
        <CambiumLogo size="md" badge="System Limits" href="/" />

        <Link
          href="/dashboard"
          className="text-xs font-mono text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] flex items-center gap-1.5 transition-colors no-underline"
        >
          <ArrowLeft size={13} aria-hidden="true" />
          Return to Dashboard
        </Link>
      </header>

      {/* Main Container */}
      <main
        id="main-content"
        tabIndex={-1}
        className="relative z-10 max-w-2xl mx-auto w-full my-auto py-12 space-y-8 outline-none"
      >
        <div className="space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FEF3C7] dark:bg-[#2A2112] border border-[#F59E0B]/30 dark:border-amber-500/40 text-[#92400E] dark:text-[#FCD34D]">
            <Clock size={13} aria-hidden="true" />
            <span className="font-mono text-xs uppercase tracking-widest font-semibold">
              HTTP 429 // Rate Limit Reached
            </span>
          </div>

          <h1 className="font-serif text-4xl sm:text-5xl font-normal text-[#202920] dark:text-[#EDEAE2] tracking-tight leading-tight m-0">
            Request Limit Reached
          </h1>

          <p className="font-serif text-base sm:text-lg text-[#62685E] dark:text-[#A3B899] leading-relaxed">
            Your session has temporarily reached the API rate limit. Wait for the current window to reset before retrying intensive queries or AI requests.
          </p>
        </div>

        {/* Cooldown Guidance Card */}
        <div className="p-8 rounded-2xl bg-white dark:bg-[#131C15] border border-[#E4DCCB] dark:border-[#233327] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div>
            <div className="text-xs font-mono uppercase tracking-wider text-[#62685E] dark:text-[#A3B899] font-semibold">
              Suggested Retry Countdown
            </div>
            <div className="font-mono text-4xl font-bold text-[#3E6248] dark:text-[#4ADE80] mt-1 tracking-wider">
              {formatTime(secondsRemaining)}
            </div>
            <div className="text-xs text-[#62685E] dark:text-[#A3B899] mt-1">
              Exact reset timing depends on the active rate-limit window from the API.
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#FAF7F0] dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327] shrink-0 text-center">
            <div className="text-[11px] font-mono uppercase text-[#62685E] dark:text-[#A3B899]">
              Status Code
            </div>
            <div className="font-serif text-lg font-semibold text-[#202920] dark:text-[#EDEAE2] mt-0.5">
              HTTP 429
            </div>
            <div className="text-[11px] font-mono text-[#3E6248] dark:text-[#4ADE80] mt-0.5">
              Too Many Requests
            </div>
          </div>
        </div>

        {/* Plan & Capacity Options */}
        <div className="p-6 rounded-2xl bg-white dark:bg-[#131C15] border border-[#E4DCCB] dark:border-[#233327] shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <Zap size={16} className="text-[#92400E] dark:text-[#FBBF24]" aria-hidden="true" />
            <h2 className="font-serif text-base font-semibold text-[#202920] dark:text-[#EDEAE2] m-0">
              Need Higher Capacity?
            </h2>
          </div>
          <p className="text-sm text-[#62685E] dark:text-[#A3B899] leading-relaxed m-0">
            Review available plans and rate-limit allocations on the pricing page, or contact support if your research team requires higher quotas for batch literature ingestion.
          </p>

          <div className="flex flex-col sm:flex-row flex-wrap gap-3 pt-1">
            <Link
              href="/pricing"
              className="flex-1 min-w-[180px] py-2.5 px-4 rounded-xl bg-[#3E6248] hover:bg-[#173F35] dark:bg-[#4ADE80] dark:hover:bg-[#22C55E] text-white dark:text-[#0E140F] font-mono text-xs uppercase tracking-wider font-semibold transition-all flex items-center justify-center gap-2 shadow-xs no-underline"
            >
              <span>View Plan Options</span>
              <ArrowRight size={13} aria-hidden="true" />
            </Link>

            <a
              href="mailto:support@cambium.research?subject=API%20Rate%20Limit%20Inquiry%20(HTTP%20429)"
              className="py-2.5 px-4 rounded-xl bg-[#FAF7F0] dark:bg-[#18231B] hover:bg-[#E4DCCB] dark:hover:bg-[#202E24] border border-[#E4DCCB] dark:border-[#233327] text-[#202920] dark:text-[#EDEAE2] font-mono text-xs uppercase tracking-wider font-semibold transition-all flex items-center justify-center gap-2 text-center no-underline"
            >
              <Mail size={13} aria-hidden="true" />
              <span>Contact Support</span>
            </a>

            <Link
              href="/graph"
              className="py-2.5 px-4 rounded-xl bg-[#FAF7F0] dark:bg-[#18231B] hover:bg-[#E4DCCB] dark:hover:bg-[#202E24] border border-[#E4DCCB] dark:border-[#233327] text-[#202920] dark:text-[#EDEAE2] font-mono text-xs uppercase tracking-wider font-semibold transition-all flex items-center justify-center gap-2 text-center no-underline"
            >
              Explore Graph
            </Link>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="relative z-10 max-w-6xl mx-auto w-full pt-6 border-t border-[#E4DCCB] dark:border-[#233327] text-center text-xs font-mono text-[#62685E] dark:text-[#A3B899]">
        Cambium Research · Rate Limiting &amp; Fair Usage Protection
      </footer>
    </div>
  );
}
