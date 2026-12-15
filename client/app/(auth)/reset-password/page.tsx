"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Check, CheckCircle2, Circle, Eye, EyeOff, Loader2, Lock, Settings, ShieldCheck } from "lucide-react";
import { m } from "framer-motion";
import { completePasswordReset } from "@/lib/api";
import { evaluatePasswordCriteria, formatAuthError } from "@/lib/auth-helpers";
import { fadeUpVariants } from "@/lib/motion/variants";

export default function ResetPasswordPage() {
  const searchParams = useSearchParams();
  const resetToken = searchParams?.get("token") || "";

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [completed, setCompleted] = useState(false);

  const criteria = evaluatePasswordCriteria(newPassword);

  if (!resetToken && !completed) {
    return (
      <m.div
        variants={fadeUpVariants}
        initial="hidden"
        animate="visible"
        className="w-full space-y-6 font-sans"
      >
        <div className="space-y-2">
          <h1 className="font-serif text-[28px] font-normal text-[#202920] dark:text-[#EDEAE2] leading-tight m-0">
            Reset token required
          </h1>
          <p className="text-sm text-[#62685E] dark:text-[#A3B899] leading-relaxed m-0">
            This password reset link is missing a valid verification token or has expired. Request a new 6-digit verification code to continue.
          </p>
        </div>
        <div className="space-y-3">
          <Link
            href="/forgot-password"
            className="flex items-center justify-center w-full rounded-lg bg-[#3E6248] hover:bg-[#293E30] dark:bg-[#4ADE80] dark:hover:bg-[#22C55E] px-4 py-2.5 text-sm font-semibold text-[#FAF7F0] dark:text-[#0E140F] transition-colors border border-[#66866A]/30 shadow-xs no-underline"
          >
            Request new reset code
          </Link>
          <Link
            href="/sign-in"
            className="flex items-center justify-center w-full rounded-lg border border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#131C15] hover:bg-[#F2EBDD] dark:hover:bg-[#18231B] px-4 py-2.5 text-xs font-medium text-[#202920] dark:text-[#EDEAE2] transition-colors no-underline"
          >
            Return to sign in
          </Link>
        </div>
      </m.div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    if (criteria.score < 3) {
      setError("Password must be at least 8 characters and include letters plus a number or symbol.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match. Re-enter the same password in both fields.");
      return;
    }

    setError(null);
    setLoading(true);
    try {
      await completePasswordReset(resetToken, newPassword);
      setCompleted(true);
    } catch (err: unknown) {
      setError(formatAuthError(err, "password-change", "Unable to update password. Please request a new OTP."));
    } finally {
      setLoading(false);
    }
  };

  if (completed) {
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
            Your credentials have been updated and prior active sessions were revoked. Sign in with your new password.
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
            <span>Changes take effect immediately across all devices</span>
          </div>
        </div>
      </m.div>
    );
  }

  return (
    <m.div
      variants={fadeUpVariants}
      initial="hidden"
      animate="visible"
      className="w-full space-y-5 font-sans"
    >
      <div className="space-y-2">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-[#3E6248]/25 dark:border-[#4ADE80]/25 bg-[#DCE6D7]/55 dark:bg-[#1F2E23] px-2.5 py-1 text-[11px] font-mono uppercase tracking-wider text-[#3E6248] dark:text-[#4ADE80]">
          <Lock size={12} aria-hidden="true" />
          <span>Step 3 of 3 · New Password</span>
        </div>
        <h1 className="font-serif text-[30px] font-normal text-[#202920] dark:text-[#EDEAE2] leading-tight m-0">
          Set a new password
        </h1>
        <p className="text-sm text-[#62685E] dark:text-[#A3B899] leading-relaxed m-0">
          Choose a strong password for your Cambium Research account.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="text-[13px] font-sans text-[#B33D35] dark:text-[#F87171] p-3 bg-[#FBF1F0] dark:bg-[#2B1B1A] rounded-lg border border-[#B33D35]/30"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="reset-new-password"
            className="text-[13px] font-medium text-[#202920] dark:text-[#EDEAE2] block"
          >
            New password
          </label>
          <div className="relative">
            <input
              id="reset-new-password"
              type={showNew ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Minimum 8 characters"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="auth-input pr-11"
            />
            <button
              type="button"
              onClick={() => setShowNew(!showNew)}
              aria-label={showNew ? "Hide new password" : "Show new password"}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#85877B] hover:text-[#202920] dark:hover:text-[#EDEAE2] cursor-pointer"
            >
              {showNew ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 pt-1 text-[11px]">
            {[
              { met: criteria.minLength, label: "8+ characters" },
              { met: criteria.hasLetter, label: "Includes letters" },
              { met: criteria.hasNumberOrSymbol, label: "Number or symbol" },
            ].map(({ met, label }) => (
              <div
                key={label}
                className={`flex items-center gap-1 ${
                  met ? "text-[#3E6248] dark:text-[#4ADE80]" : "text-[#85877B] dark:text-[#7E8B7B]"
                }`}
              >
                {met ? <Check size={12} /> : <Circle size={10} />}
                <span>{label}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="reset-confirm-password"
            className="text-[13px] font-medium text-[#202920] dark:text-[#EDEAE2] block"
          >
            Confirm new password
          </label>
          <div className="relative">
            <input
              id="reset-confirm-password"
              type={showConfirm ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Re-enter your new password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="auth-input pr-11"
            />
            <button
              type="button"
              onClick={() => setShowConfirm(!showConfirm)}
              aria-label={showConfirm ? "Hide confirmation password" : "Show confirmation password"}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#85877B] hover:text-[#202920] dark:hover:text-[#EDEAE2] cursor-pointer"
            >
              {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#3E6248] hover:bg-[#293E30] dark:bg-[#4ADE80] dark:hover:bg-[#22C55E] px-4 py-2.5 text-sm font-semibold text-[#FAF7F0] dark:text-[#0E140F] transition-all cursor-pointer border border-[#66866A]/30 shadow-xs disabled:opacity-60"
        >
          {loading ? (
            <>
              <Loader2 size={15} className="animate-spin" aria-hidden="true" />
              <span>Updating password…</span>
            </>
          ) : (
            <span>Update password &amp; sign in</span>
          )}
        </button>
      </form>
    </m.div>
  );
}
