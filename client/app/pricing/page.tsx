"use client";

import React, { useState } from "react";
import { ArrowDown } from "lucide-react";
import { PublicHeader } from "@/components/PublicHeader";
import Footer from "@/components/Footer";
import { PlansGrid } from "@/components/billing/PlansGrid";
import type { BillingCycle, Currency } from "@/lib/store/useSubscriptionStore";

const COMPARISON_ROWS: Array<{ feature: string; free: string; pro: string; team: string; enterprise: string }> = [
  { feature: "AI credits per month", free: "1,000 (~20 audits)", pro: "10,000", team: "50,000 shared", enterprise: "Custom" },
  { feature: "Paper search & knowledge graph", free: "Unlimited", pro: "Unlimited", team: "Unlimited", enterprise: "Unlimited" },
  { feature: "Active drafts & notebooks", free: "3", pro: "Unlimited", team: "Unlimited", enterprise: "Unlimited" },
  { feature: "Seats", free: "1", pro: "1", team: "Up to 15", enterprise: "Unlimited" },
  { feature: "LaTeX & BibTeX export", free: "—", pro: "Included", team: "Included", enterprise: "Included" },
  { feature: "Grant pipeline & ICS sync", free: "—", pro: "—", team: "Included", enterprise: "Included" },
  { feature: "CRediT authorship matrix", free: "—", pro: "—", team: "Included", enterprise: "Included" },
  { feature: "SAML / Shibboleth / EduGAIN SSO", free: "—", pro: "—", team: "—", enterprise: "Included" },
  { feature: "Hash-chained audit logs", free: "—", pro: "—", team: "—", enterprise: "Included" },
];

export default function PricingPage() {
  const [currency, setCurrency] = useState<Currency>("USD");
  const [billingCycle, setBillingCycle] = useState<BillingCycle>("monthly");

  return (
    <div className="min-h-screen bg-[#FAF7F0] dark:bg-[#0E140F] text-[#202920] dark:text-[#EDEAE2] font-sans flex flex-col transition-colors duration-200">
      <PublicHeader />

      <main id="main-content" tabIndex={-1} className="flex-1 max-w-6xl mx-auto w-full px-6 py-16 sm:py-20 space-y-12 outline-none">
        {/* Centered Editorial Header */}
        <header className="text-center max-w-2xl mx-auto">
          <p className="font-sans text-[11px] font-medium uppercase tracking-[0.16em] text-[#62685E] dark:text-[#A3B899] m-0">
            PRICING
          </p>
          <h1 className="font-serif text-[40px] sm:text-[52px] font-normal tracking-[-0.025em] text-[#202920] dark:text-[#EDEAE2] leading-[1.1] mt-2 mb-3">
            Plans & Pricing
          </h1>
          <p className="text-[15px] sm:text-base text-[#62685E] dark:text-[#A3B899] m-0 leading-relaxed">
            Simple, transparent pricing for scholars, labs, and institutions.
          </p>

          {/* Toggle Row */}
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <div className="inline-flex items-center bg-[#F1ECE0] dark:bg-[#18231B] p-1 rounded-xl border border-[#E4DCCB] dark:border-[#233327]">
              <button
                type="button"
                onClick={() => setBillingCycle("monthly")}
                className={`px-4 py-1.5 rounded-lg text-[13px] font-medium transition-colors cursor-pointer ${
                  billingCycle === "monthly"
                    ? "bg-white dark:bg-[#233327] text-[#202920] dark:text-[#EDEAE2] shadow-2xs"
                    : "text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2]"
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle("annual")}
                className={`px-4 py-1.5 rounded-lg text-[13px] font-medium transition-colors cursor-pointer flex items-center gap-2 ${
                  billingCycle === "annual"
                    ? "bg-white dark:bg-[#233327] text-[#202920] dark:text-[#EDEAE2] shadow-2xs"
                    : "text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2]"
                }`}
              >
                <span>Annual</span>
                <span className="text-[10px] font-semibold uppercase tracking-wider bg-[#DCE6D7] dark:bg-[#1D2D21] text-[#2F523B] dark:text-[#86EFAC] px-2 py-0.5 rounded-full">
                  Save 17%
                </span>
              </button>
            </div>

            <div className="inline-flex items-center bg-[#F1ECE0] dark:bg-[#18231B] p-1 rounded-xl border border-[#E4DCCB] dark:border-[#233327]">
              {(["USD", "INR"] as Currency[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setCurrency(code)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    currency === code
                      ? "bg-white dark:bg-[#233327] text-[#202920] dark:text-[#EDEAE2] shadow-2xs"
                      : "text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2]"
                  }`}
                >
                  {code === "USD" ? "USD ($)" : "INR (₹)"}
                </button>
              ))}
            </div>
          </div>
        </header>

        {/* 4-Column Plans Grid */}
        <PlansGrid currency={currency} billingCycle={billingCycle} mode="pricing" />

        <div className="text-center">
          <a
            href="#compare"
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] no-underline transition-colors"
          >
            <span>Compare all features</span>
            <ArrowDown size={14} aria-hidden="true" />
          </a>
        </div>

        {/* Minimal Feature Comparison */}
        <section id="compare" className="scroll-mt-24 pt-4">
          <h2 className="font-serif text-2xl sm:text-3xl font-normal text-[#202920] dark:text-[#EDEAE2] text-center mb-6 m-0">
            Compare features
          </h2>
          <div className="bg-white dark:bg-[#162018] border border-[#E4DCCB] dark:border-[#233327] rounded-2xl overflow-x-auto shadow-2xs">
            <table className="w-full min-w-[640px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="bg-[#FAF7F0] dark:bg-[#131C15] border-b border-[#E4DCCB] dark:border-[#233327]">
                  <th className="py-3.5 px-6 font-medium text-[#62685E] dark:text-[#A3B899]">Feature</th>
                  <th className="py-3.5 px-4 font-medium text-[#202920] dark:text-[#EDEAE2]">Scholar Free</th>
                  <th className="py-3.5 px-4 font-medium text-[#2F523B] dark:text-[#4ADE80]">Scholar Pro</th>
                  <th className="py-3.5 px-4 font-medium text-[#202920] dark:text-[#EDEAE2]">Lab Team</th>
                  <th className="py-3.5 px-4 font-medium text-[#202920] dark:text-[#EDEAE2]">Enterprise</th>
                </tr>
              </thead>
              <tbody>
                {COMPARISON_ROWS.map((row, idx) => (
                  <tr
                    key={row.feature}
                    className={idx < COMPARISON_ROWS.length - 1 ? "border-b border-[#EAE3D5] dark:border-[#233327]" : ""}
                  >
                    <td className="py-3.5 px-6 text-[#202920] dark:text-[#EDEAE2] font-medium">{row.feature}</td>
                    <td className="py-3.5 px-4 text-[#62685E] dark:text-[#A3B899]">{row.free}</td>
                    <td className="py-3.5 px-4 text-[#202920] dark:text-[#EDEAE2] font-medium">{row.pro}</td>
                    <td className="py-3.5 px-4 text-[#62685E] dark:text-[#A3B899]">{row.team}</td>
                    <td className="py-3.5 px-4 text-[#62685E] dark:text-[#A3B899]">{row.enterprise}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4 text-center text-xs text-[#62685E] dark:text-[#A3B899]">
            Live paid checkout is not yet enabled in production. Plan rates shown are preview pricing.
          </p>
        </section>
      </main>

      <Footer />
    </div>
  );
}
