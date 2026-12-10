"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, MailCheck } from "lucide-react";
import { m } from "framer-motion";
import { validateEmailInput } from "@/lib/auth-helpers";
import { fadeUpVariants } from "@/lib/motion/variants";

export default function ForgotPasswordPage() {
  const [screen, setScreen] = useState<"forgot" | "check">("forgot");
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validationError = validateEmailInput(email);
    if (validationError) {
      setEmailError(validationError);
      return;
    }
    setEmailError(null);
    setScreen("check");
  };

  if (screen === "check") {
    return (
      <m.div
        variants={fadeUpVariants}
        initial="hidden"
        animate="visible"
        className="w-full min-h-[380px] flex flex-col justify-center space-y-6 font-sans"
      >
        <div className="space-y-3">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#D97706]/35 dark:border-[#FBBF24]/30 bg-[#FEF3C7]/70 dark:bg-[#78350F]/30 px-3 py-1 text-[11px] font-mono uppercase tracking-wider text-[#8A5A12] dark:text-[#FDE68A]">
            <MailCheck size={13} aria-hidden="true" />
            <span>Controlled Pilot Support</span>
          </div>
          <h1 className="font-serif text-[28px] font-normal text-[#202920] dark:text-[#EDEAE2] leading-tight m-0">
            Coordinator-assisted password reset
          </h1>
          <p className="text-sm text-[#62685E] dark:text-[#A3B899] leading-relaxed m-0">
            Self-service automated email password reset is not enabled during the controlled mentor pilot. To reset credentials for{" "}
            <span className="font-medium text-[#202920] dark:text-[#EDEAE2]">{email || "your account"}</span>, contact the Pilot Coordinator or sign in with Google / ORCID.
          </p>
        </div>

        <div className="space-y-2.5">
          <a
            href={`mailto:pilot-support@cambium.research?subject=Cambium%20Pilot%20Password%20Reset&body=Please%20reset%20pilot%20access%20for:%20${encodeURIComponent(email || "")}`}
            className="w-full inline-flex items-center justify-center rounded-lg border border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#131C15] px-4 py-2.5 text-sm font-semibold text-[#202920] dark:text-[#EDEAE2] transition-all hover:bg-[#F2EBDD] dark:hover:bg-[#18231B] no-underline"
          >
            Request reset from Pilot Coordinator
          </a>
          <button
            type="button"
            onClick={() => setScreen("forgot")}
            className="w-full inline-flex items-center justify-center rounded-lg border border-[#E4DCCB] dark:border-[#233327] bg-transparent px-4 py-2 text-xs font-medium text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] cursor-pointer transition-colors"
          >
            Use a different email address
          </button>
          <Link
            href="/sign-in"
            className="w-full inline-flex items-center justify-center rounded-lg border border-[#3E6248]/30 dark:border-[#4ADE80]/30 bg-[#DCE6D7]/50 dark:bg-[#1F2E23] px-4 py-2.5 text-sm font-medium text-[#202920] dark:text-[#EDEAE2] hover:bg-[#DCE6D7] dark:hover:bg-[#233327] no-underline transition-colors"
          >
            Return to sign in
          </Link>
        </div>
      </m.div>
    );
  }

  return (
    <m.div
      variants={fadeUpVariants}
      initial="hidden"
      animate="visible"
      className="w-full min-h-[380px] flex flex-col justify-center space-y-6 font-sans"
    >
      <div className="space-y-2">
        <h1 className="font-serif text-[30px] font-normal text-[#202920] dark:text-[#EDEAE2] leading-tight m-0">
          Reset your password
        </h1>
        <p className="text-sm text-[#62685E] dark:text-[#A3B899] font-sans leading-relaxed m-0">
          Enter your account email to view available recovery options, or update your password anytime while signed in from Security Settings.
        </p>
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="forgot-email"
            className="text-[13px] font-medium text-[#202920] dark:text-[#EDEAE2] block"
          >
            Academic Email
          </label>
          <input
            id="forgot-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (emailError) setEmailError(null);
            }}
            aria-invalid={Boolean(emailError)}
            aria-describedby={emailError ? "forgot-email-error" : undefined}
            placeholder="you@university.edu"
            className={`auth-input ${emailError ? "!border-[#B33D35] dark:!border-[#F87171]" : ""}`}
          />
          {emailError && (
            <p
              id="forgot-email-error"
              role="alert"
              className="text-[12px] text-[#B33D35] dark:text-[#F87171] m-0"
            >
              {emailError}
            </p>
          )}
        </div>

        <button type="submit" className="auth-submit-btn">
          Continue recovery
        </button>
      </form>

      <div className="flex items-center justify-between pt-2 border-t border-[#E4DCCB]/60 dark:border-[#233327]/60 text-sm">
        <Link
          href="/sign-in"
          className="inline-flex items-center gap-1.5 text-[#3E6248] dark:text-[#4ADE80] hover:text-[#293E30] dark:hover:text-[#22C55E] transition-colors no-underline font-medium"
        >
          <ArrowLeft size={14} aria-hidden="true" />
          Back to sign in
        </Link>
        <Link
          href="/settings"
          className="text-xs text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] underline underline-offset-2"
        >
          Signed in? Update in Settings
        </Link>
      </div>
    </m.div>
  );
}
