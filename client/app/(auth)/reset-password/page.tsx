"use client";

import React from "react";
import Link from "next/link";
import { ShieldCheck, CheckCircle2, Settings } from "lucide-react";
import { m } from "framer-motion";
import { fadeUpVariants } from "@/lib/motion/variants";

export default function ResetPasswordSuccessPage() {
  return (
    <m.div
      variants={fadeUpVariants}
      initial="hidden"
      animate="visible"
      className="w-full space-y-7 font-sans"
    >
      <div className="w-14 h-14 rounded-full bg-[#DCE6D7] dark:bg-[#1F2E23] border border-[#3E6248]/30 dark:border-[#4ADE80]/30 flex items-center justify-center shadow-xs">
        <ShieldCheck className="w-7 h-7 text-[#3E6248] dark:text-[#4ADE80]" />
      </div>

      <div className="space-y-2">
        <h1 className="font-serif text-[28px] font-normal text-[#202920] dark:text-[#EDEAE2] leading-tight m-0">
          Password reset complete
        </h1>
        <p className="text-sm text-[#62685E] dark:text-[#A3B899] leading-relaxed m-0">
          Your credentials have been updated. Sign in with your new password, or manage your active account settings once authenticated.
        </p>
      </div>

      <div className="space-y-3">
        <Link
          href="/sign-in"
          className="flex items-center justify-center w-full rounded-lg bg-[#3E6248] hover:bg-[#293E30] dark:bg-[#4ADE80] dark:hover:bg-[#22C55E] px-4 py-2.5 text-sm font-semibold text-[#FAF7F0] dark:text-[#0E140F] transition-colors border border-[#66866A]/30 shadow-xs no-underline"
        >
          Return to sign in
        </Link>

        <Link
          href="/settings"
          className="flex items-center justify-center gap-2 w-full rounded-lg border border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#131C15] hover:bg-[#F2EBDD] dark:hover:bg-[#18231B] px-4 py-2.5 text-xs font-medium text-[#202920] dark:text-[#EDEAE2] transition-colors no-underline"
        >
          <Settings size={14} aria-hidden="true" />
          <span>Open Security &amp; Password Settings</span>
        </Link>

        <div className="flex items-center gap-2 text-xs font-mono text-[#62685E] dark:text-[#A3B899] justify-center pt-1">
          <CheckCircle2 className="w-3.5 h-3.5 text-[#3E6248] dark:text-[#4ADE80]" />
          <span>Changes take effect on subsequent sign-in requests</span>
        </div>
      </div>
    </m.div>
  );
}
