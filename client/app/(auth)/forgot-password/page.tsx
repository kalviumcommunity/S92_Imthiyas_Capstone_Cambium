"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Loader2, ShieldCheck } from "lucide-react";
import { m } from "framer-motion";
import { requestPasswordResetOtp } from "@/lib/api";
import { formatAuthError, validateEmailInput } from "@/lib/auth-helpers";
import { fadeUpVariants } from "@/lib/motion/variants";

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    const validationError = validateEmailInput(email);
    if (validationError) {
      setEmailError(validationError);
      return;
    }

    setEmailError(null);
    setServerError(null);
    setLoading(true);
    try {
      const normalized = email.trim().toLowerCase();
      const res = await requestPasswordResetOtp(normalized);
      const modeParam = res.deliveryMode ? `&delivery=${encodeURIComponent(res.deliveryMode)}` : "";
      router.push(`/verify-otp?email=${encodeURIComponent(normalized)}${modeParam}`);
    } catch (err: unknown) {
      setServerError(
        formatAuthError(
          err,
          "password-change",
          "Unable to start password recovery right now. Please try again.",
        ),
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <m.div
      variants={fadeUpVariants}
      initial="hidden"
      animate="visible"
      className="w-full min-h-[360px] flex flex-col justify-center space-y-6 font-sans"
    >
      <div className="space-y-2">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-[#3E6248]/25 dark:border-[#4ADE80]/25 bg-[#DCE6D7]/55 dark:bg-[#1F2E23] px-2.5 py-1 text-[11px] font-mono uppercase tracking-wider text-[#3E6248] dark:text-[#4ADE80]">
          <ShieldCheck size={12} aria-hidden="true" />
          <span>Step 1 of 3 · Account Recovery</span>
        </div>
        <h1 className="font-serif text-[30px] font-normal text-[#202920] dark:text-[#EDEAE2] leading-tight m-0">
          Reset your password
        </h1>
        <p className="text-sm text-[#62685E] dark:text-[#A3B899] font-sans leading-relaxed m-0">
          Enter your registered email address and we will send a 6-digit verification code to confirm your identity.
        </p>
      </div>

      {serverError && (
        <div
          role="alert"
          className="text-[13px] font-sans text-[#B33D35] dark:text-[#F87171] p-3 bg-[#FBF1F0] dark:bg-[#2B1B1A] rounded-lg border border-[#B33D35]/30"
        >
          {serverError}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="forgot-password-email"
            className="text-[13px] font-medium text-[#202920] dark:text-[#EDEAE2] block"
          >
            Email address
          </label>
          <input
            id="forgot-password-email"
            type="email"
            autoComplete="email"
            placeholder="you@university.edu"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (emailError) setEmailError(null);
            }}
            aria-invalid={Boolean(emailError)}
            aria-describedby={emailError ? "forgot-password-email-error" : undefined}
            className={`auth-input ${emailError ? "!border-[#B33D35] dark:!border-[#F87171]" : ""}`}
          />
          {emailError && (
            <p
              id="forgot-password-email-error"
              role="alert"
              className="text-xs text-[#B33D35] dark:text-[#F87171] m-0"
            >
              {emailError}
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#3E6248] hover:bg-[#293E30] dark:bg-[#4ADE80] dark:hover:bg-[#22C55E] px-4 py-2.5 text-sm font-semibold text-[#FAF7F0] dark:text-[#0E140F] transition-all cursor-pointer border border-[#66866A]/30 shadow-xs disabled:opacity-60"
        >
          {loading ? (
            <>
              <Loader2 size={15} className="animate-spin" aria-hidden="true" />
              <span>Sending verification code…</span>
            </>
          ) : (
            <>
              <span>Send 6-digit code</span>
              <ArrowRight size={15} aria-hidden="true" />
            </>
          )}
        </button>

        <div className="text-center pt-1">
          <Link
            href="/sign-in"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] transition-colors no-underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to sign in</span>
          </Link>
        </div>
      </form>
    </m.div>
  );
}
