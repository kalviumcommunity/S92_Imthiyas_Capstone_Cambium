"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Loader2, MailCheck, RefreshCw } from "lucide-react";
import { m } from "framer-motion";
import { requestPasswordResetOtp, verifyPasswordResetOtp } from "@/lib/api";
import { formatAuthError } from "@/lib/auth-helpers";
import { fadeUpVariants } from "@/lib/motion/variants";

const OTP_LENGTH = 6;

export default function VerifyOtpPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const email = (searchParams.get("email") || "").trim().toLowerCase();
  const delivery = searchParams.get("delivery");

  const [digits, setDigits] = useState<string[]>(Array(OTP_LENGTH).fill(""));
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(45);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    inputRefs.current[0]?.focus();
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const handleDigitChange = (index: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, "");
    if (!cleaned) {
      const next = [...digits];
      next[index] = "";
      setDigits(next);
      return;
    }

    // Handle full 6-digit paste or multi-character input
    if (cleaned.length > 1) {
      const pasted = cleaned.slice(0, OTP_LENGTH).split("");
      const next = Array(OTP_LENGTH).fill("");
      pasted.forEach((char, idx) => {
        next[idx] = char;
      });
      setDigits(next);
      setError(null);
      const focusIdx = Math.min(pasted.length, OTP_LENGTH - 1);
      inputRefs.current[focusIdx]?.focus();
      return;
    }

    const next = [...digits];
    next[index] = cleaned;
    setDigits(next);
    setError(null);
    if (index < OTP_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
    if (e.key === "ArrowLeft" && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
    if (e.key === "ArrowRight" && index < OTP_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    if (!email) {
      setError("Missing email context. Please restart from Forgot Password.");
      return;
    }

    const otp = digits.join("");
    if (otp.length !== OTP_LENGTH) {
      setError("Enter all 6 digits from your verification code.");
      return;
    }

    setError(null);
    setLoading(true);
    try {
      const res = await verifyPasswordResetOtp(email, otp);
      if (res.success && res.resetToken) {
        router.push(`/reset-password?token=${encodeURIComponent(res.resetToken)}`);
        return;
      }
      setError("Verification failed. Please check the code and retry.");
    } catch (err: unknown) {
      setError(formatAuthError(err, "password-change", "Invalid or expired verification code."));
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0 || resending || !email) return;
    setResending(true);
    setError(null);
    setInfoMessage(null);
    try {
      await requestPasswordResetOtp(email);
      setCooldown(45);
      setInfoMessage("A fresh 6-digit verification code has been requested.");
    } catch (err: unknown) {
      setError(formatAuthError(err, "password-change", "Unable to resend verification code."));
    } finally {
      setResending(false);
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
          <MailCheck size={12} aria-hidden="true" />
          <span>Step 2 of 3 · Verify OTP</span>
        </div>
        <h1 className="font-serif text-[30px] font-normal text-[#202920] dark:text-[#EDEAE2] leading-tight m-0">
          Enter verification code
        </h1>
        <p className="text-sm text-[#62685E] dark:text-[#A3B899] leading-relaxed m-0">
          Enter the 6-digit code sent to{" "}
          <span className="font-medium text-[#202920] dark:text-[#EDEAE2]">{email || "your email"}</span>.
        </p>
        {delivery === "outbox_console" && (
          <p className="text-xs font-mono text-[#8A5A12] dark:text-[#FDE68A] bg-[#FEF3C7]/70 dark:bg-[#78350F]/30 border border-[#D97706]/30 rounded-lg px-3 py-2">
            Email transport is in local/pilot outbox mode — check the backend server log for the 6-digit code.
          </p>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="text-[13px] font-sans text-[#B33D35] dark:text-[#F87171] p-3 bg-[#FBF1F0] dark:bg-[#2B1B1A] rounded-lg border border-[#B33D35]/30"
        >
          {error}
        </div>
      )}

      {infoMessage && (
        <div
          role="status"
          className="text-[13px] font-sans text-[#3E6248] dark:text-[#4ADE80] p-3 bg-[#DCE6D7]/55 dark:bg-[#1F2E23] rounded-lg border border-[#3E6248]/30"
        >
          {infoMessage}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <div className="grid grid-cols-6 gap-2" role="group" aria-label="6-digit verification code">
          {digits.map((digit, index) => (
            <input
              key={index}
              ref={(el) => {
                inputRefs.current[index] = el;
              }}
              type="text"
              inputMode="numeric"
              autoComplete={index === 0 ? "one-time-code" : "off"}
              maxLength={OTP_LENGTH}
              value={digit}
              onChange={(e) => handleDigitChange(index, e.target.value)}
              onKeyDown={(e) => handleKeyDown(index, e)}
              aria-label={`Digit ${index + 1} of 6`}
              className="h-12 text-center font-mono text-lg font-semibold rounded-lg border border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#131C15] text-[#202920] dark:text-[#EDEAE2] focus:outline-none focus:ring-2 focus:ring-[#3E6248]/40 dark:focus:ring-[#4ADE80]/40 focus:border-[#3E6248] dark:focus:border-[#4ADE80] transition-all"
            />
          ))}
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#3E6248] hover:bg-[#293E30] dark:bg-[#4ADE80] dark:hover:bg-[#22C55E] px-4 py-2.5 text-sm font-semibold text-[#FAF7F0] dark:text-[#0E140F] transition-all cursor-pointer border border-[#66866A]/30 shadow-xs disabled:opacity-60"
        >
          {loading ? (
            <>
              <Loader2 size={15} className="animate-spin" aria-hidden="true" />
              <span>Verifying code…</span>
            </>
          ) : (
            <>
              <span>Verify &amp; continue</span>
              <ArrowRight size={15} aria-hidden="true" />
            </>
          )}
        </button>

        <div className="flex items-center justify-between text-xs pt-1">
          <button
            type="button"
            onClick={handleResend}
            disabled={cooldown > 0 || resending || !email}
            className="inline-flex items-center gap-1.5 font-medium text-[#3E6248] dark:text-[#4ADE80] disabled:text-[#85877B] dark:disabled:text-[#62735D] cursor-pointer disabled:cursor-not-allowed"
          >
            <RefreshCw size={12} className={resending ? "animate-spin" : ""} aria-hidden="true" />
            <span>{cooldown > 0 ? `Resend code in ${cooldown}s` : "Resend verification code"}</span>
          </button>

          <Link
            href="/forgot-password"
            className="inline-flex items-center gap-1 font-medium text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] no-underline"
          >
            <ArrowLeft size={12} aria-hidden="true" />
            <span>Change email</span>
          </Link>
        </div>
      </form>
    </m.div>
  );
}
