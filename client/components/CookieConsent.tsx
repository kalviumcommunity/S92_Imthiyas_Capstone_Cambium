"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ShieldCheck, X } from "lucide-react";
import { recordPrivacyConsent } from "@/lib/api";

export const CONSENT_NOTICE_VERSION = "v2026-11";

const AUTH_ROUTES = new Set([
  "/sign-in",
  "/sign-up",
  "/forgot-password",
  "/verify-otp",
  "/reset-password",
]);

export function CookieConsent() {
  const [isVisible, setIsVisible] = useState(false);
  const pathname = usePathname();
  const isAuthRoute = pathname ? AUTH_ROUTES.has(pathname) : false;

  useEffect(() => {
    try {
      const consent = localStorage.getItem("cambium-cookie-consent");
      if (!consent) {
        const timer = setTimeout(() => setIsVisible(true), 1200);
        return () => clearTimeout(timer);
      }
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }, []);

  const handleConsent = async (level: "all" | "essential") => {
    const payload = {
      level,
      noticeVersion: CONSENT_NOTICE_VERSION,
      optionalAnalytics: level === "all",
      timestamp: new Date().toISOString(),
    };
    try {
      localStorage.setItem("cambium-cookie-consent", JSON.stringify(payload));
      if (localStorage.getItem("cambium_token")) {
        await recordPrivacyConsent({
          purpose: "OPTIONAL_ANALYTICS",
          action: level === "all" ? "GRANTED" : "WITHDRAWN",
          noticeVersion: CONSENT_NOTICE_VERSION,
          sourceInterface: "cookie_banner",
        }).catch(() => {});
      }
    } catch {
      // Ignore storage/network errors on unauthenticated browsing
    }
    setIsVisible(false);
  };

  if (!isVisible) return null;

  return (
    <aside
      role="region"
      aria-label="Privacy and Cookie Preferences"
      className={
        isAuthRoute
          ? "fixed bottom-4 left-4 right-4 md:left-auto md:right-6 md:max-w-sm z-[60] isolate animate-in fade-in slide-in-from-bottom-4 duration-300 print:hidden"
          : "fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] left-4 right-4 md:bottom-4 md:left-1/2 md:right-auto md:-translate-x-1/2 md:w-[calc(100%-3rem)] md:max-w-3xl z-[60] isolate animate-in fade-in slide-in-from-bottom-4 duration-300 print:hidden"
      }
    >
      <div className="bg-[#FAF7F0] dark:bg-[#18241B] border border-[#E4DCCB] dark:border-[#28382C] rounded-2xl p-4 shadow-xl text-[#202920] dark:text-[#EDEAE2]">
        <div
          className={
            isAuthRoute
              ? "flex flex-col gap-3"
              : "flex flex-col md:flex-row md:items-center md:justify-between gap-3"
          }
        >
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div className="p-1.5 rounded-lg bg-[#DCE6D7] dark:bg-[#233527] text-[#3E6248] dark:text-[#4ADE80] shrink-0 mt-0.5">
              <ShieldCheck size={16} />
            </div>
            <div className="space-y-1 flex-1 min-w-0">
              <h2 className="font-serif text-[14px] font-semibold text-[#202920] dark:text-[#EDEAE2] m-0 leading-snug">
                Privacy &amp; Cookie Notice ({CONSENT_NOTICE_VERSION})
              </h2>
              <p className="text-xs text-[#62685E] dark:text-[#A3B899] leading-relaxed m-0 font-sans">
                Essential cookies keep sign-in secure. Optional analytics stay off unless you opt in.{" "}
                <Link
                  href="/privacy"
                  className="font-mono text-[11px] text-[#3E6248] dark:text-[#4ADE80] hover:underline whitespace-nowrap"
                >
                  Privacy Policy →
                </Link>
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleConsent("essential")}
              className="text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] p-1 rounded-lg transition-colors cursor-pointer border-0 bg-transparent shrink-0 md:hidden"
              aria-label="Close cookie banner"
            >
              <X size={16} />
            </button>
          </div>

          <div className="flex items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleConsent("essential")}
              className="px-3 py-1.5 rounded-lg text-xs font-sans font-medium text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] hover:bg-[#F2EBDD] dark:hover:bg-[#202E24] transition-colors cursor-pointer border border-[#E4DCCB] dark:border-[#28382C] bg-transparent whitespace-nowrap"
            >
              Essential Only
            </button>
            <button
              type="button"
              onClick={() => void handleConsent("all")}
              className="px-3.5 py-1.5 rounded-lg text-xs font-sans font-semibold bg-[#3E6248] hover:bg-[#2E4B36] dark:bg-[#4ADE80] dark:hover:bg-[#38C86E] text-[#FAF7F0] dark:text-[#0E140F] transition-colors cursor-pointer border-0 shadow-xs whitespace-nowrap"
            >
              Accept Analytics
            </button>
            <button
              type="button"
              onClick={() => void handleConsent("essential")}
              className="hidden md:inline-flex text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] p-1 rounded-lg transition-colors cursor-pointer border-0 bg-transparent shrink-0"
              aria-label="Close cookie banner"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
