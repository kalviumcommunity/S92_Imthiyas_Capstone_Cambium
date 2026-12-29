"use client";

import React from "react";
import Link from "next/link";
import { Check, Info } from "lucide-react";
import type { BillingCycle, Currency, SubscriptionTier } from "@/lib/store/useSubscriptionStore";

export interface PlanDefinition {
  id: SubscriptionTier;
  label: string;
  priceMonthly: { USD: string; INR: string };
  priceAnnual: { USD: string; INR: string };
  customPrice?: string;
  customSubtext?: string;
  periodMonthly: string;
  periodAnnual: string;
  pill: string;
  features: string[];
  recommended?: boolean;
  ctaIdle: string;
  ctaActive: string;
  ctaStyle: "muted" | "ink" | "canopy" | "outline";
  pricingHref: string;
}

export const CAMBIUM_PLANS: PlanDefinition[] = [
  {
    id: "free",
    label: "SCHOLAR FREE",
    priceMonthly: { USD: "$0", INR: "₹0" },
    priceAnnual: { USD: "$0", INR: "₹0" },
    periodMonthly: "/ month",
    periodAnnual: "/ year",
    pill: "Free forever",
    features: [
      "Unlimited paper search",
      "Knowledge graph & preprints",
      "3 active drafts",
      "1,000 AI credits / mo (~20 audits)",
      "ORCID profile link",
    ],
    ctaIdle: "Downgrade to Free",
    ctaActive: "Current plan",
    ctaStyle: "muted",
    pricingHref: "/sign-up",
  },
  {
    id: "pro",
    label: "SCHOLAR PRO",
    priceMonthly: { USD: "$1.00", INR: "₹89" },
    priceAnnual: { USD: "$10.00", INR: "₹899" },
    periodMonthly: "/ month",
    periodAnnual: "/ year",
    pill: "For solo researchers",
    recommended: true,
    features: [
      "10,000 AI credits / mo",
      "Unlimited drafts & notebooks",
      "Multi-paper literature matrix",
      "Line-grounded PDF citations",
      "LaTeX & BibTeX export",
    ],
    ctaIdle: "Upgrade to Pro",
    ctaActive: "Current plan",
    ctaStyle: "ink",
    pricingHref: "/billing?tier=pro",
  },
  {
    id: "team",
    label: "LAB TEAM",
    priceMonthly: { USD: "$5.00", INR: "₹449" },
    priceAnnual: { USD: "$50.00", INR: "₹4,490" },
    periodMonthly: "/ month",
    periodAnnual: "/ year",
    pill: "Up to 15 seats",
    features: [
      "Shared lab workspace",
      "50,000 shared AI credits",
      "Grant pipeline & ICS sync",
      "CRediT authorship matrix",
      "IRB checklist checkpoints",
    ],
    ctaIdle: "Upgrade to Lab Team",
    ctaActive: "Current plan",
    ctaStyle: "canopy",
    pricingHref: "/billing?tier=team",
  },
  {
    id: "enterprise",
    label: "ENTERPRISE",
    priceMonthly: { USD: "Custom", INR: "Custom" },
    priceAnnual: { USD: "Custom", INR: "Custom" },
    customPrice: "Custom",
    customSubtext: "Campus-wide\n/ institutional",
    periodMonthly: "",
    periodAnnual: "",
    pill: "Campus-wide SSO",
    features: [
      "SAML / Shibboleth / EduGAIN",
      "Hash-chained audit logs",
      "Campus grant analytics",
      "Ethics & IRB tracking",
      "Dedicated onboarding",
    ],
    ctaIdle: "Contact sales",
    ctaActive: "Current plan",
    ctaStyle: "outline",
    pricingHref: "/contact",
  },
];

interface PlansGridProps {
  currency: Currency;
  billingCycle: BillingCycle;
  mode: "billing" | "pricing";
  currentPlan?: SubscriptionTier;
  isCancelling?: boolean;
  onSelectPlan?: (planId: SubscriptionTier) => void;
  onDowngradeFree?: () => void;
}

export function PlansGrid({
  currency,
  billingCycle,
  mode,
  currentPlan,
  isCancelling,
  onSelectPlan,
  onDowngradeFree,
}: PlansGridProps) {
  const isAnnual = billingCycle === "annual";

  const buttonClasses = (plan: PlanDefinition, isCurrent: boolean) => {
    const base =
      "w-full py-2.5 px-4 rounded-xl font-sans text-[11px] font-semibold uppercase tracking-[0.09em] transition-colors text-center no-underline flex items-center justify-center";

    if (mode === "billing" && isCurrent) {
      return `${base} bg-[#EFEAE0] dark:bg-[#1E2A21] text-[#62685E] dark:text-[#A3B899] border border-[#E4DCCB] dark:border-[#233327] cursor-default`;
    }
    if (plan.ctaStyle === "ink") {
      return `${base} bg-[#1E2620] dark:bg-[#4ADE80] text-[#FAF7F0] dark:text-[#0E140F] hover:bg-[#3E6248] dark:hover:bg-[#22C55E] border border-transparent cursor-pointer shadow-xs`;
    }
    if (plan.ctaStyle === "canopy") {
      return `${base} bg-[#2F523B] dark:bg-[#3E6248] text-[#FAF7F0] hover:bg-[#1E3A28] dark:hover:bg-[#2F523B] border border-transparent cursor-pointer shadow-xs`;
    }
    if (plan.ctaStyle === "muted") {
      return `${base} bg-[#EFEAE0] dark:bg-[#1E2A21] text-[#4E554B] dark:text-[#CBD5C0] hover:bg-[#E4DCCB] dark:hover:bg-[#26352A] border border-[#E4DCCB] dark:border-[#2A3B2E] cursor-pointer`;
    }
    return `${base} bg-[#FAF7F0] dark:bg-[#131C15] text-[#202920] dark:text-[#EDEAE2] hover:bg-[#EFEAE0] dark:hover:bg-[#202D23] border border-[#DCD3C0] dark:border-[#2A3B2E] cursor-pointer`;
  };

  return (
    <div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 items-stretch pt-3">
        {CAMBIUM_PLANS.map((plan) => {
          const isCurrent = mode === "billing" && currentPlan === plan.id;
          const isFeatured = Boolean(plan.recommended);
          const price = plan.customPrice
            ? plan.customPrice
            : isAnnual
              ? plan.priceAnnual[currency]
              : plan.priceMonthly[currency];
          const period = plan.customPrice
            ? ""
            : isAnnual
              ? plan.periodAnnual
              : plan.periodMonthly;

          const ctaLabel =
            mode === "pricing"
              ? plan.id === "free"
                ? "Get started"
                : plan.ctaIdle
              : isCurrent
                ? plan.ctaActive
                : plan.id === "free" && isCancelling
                  ? "Updating…"
                  : plan.ctaIdle;

          return (
            <div
              key={plan.id}
              className={`relative rounded-2xl p-6 sm:p-7 flex flex-col justify-between transition-all ${
                isFeatured
                  ? "bg-white dark:bg-[#162018] border-[1.5px] border-[#2F523B] dark:border-[#4ADE80] shadow-md shadow-[#2F523B]/8"
                  : "bg-white/95 dark:bg-[#162018] border border-[#E4DCCB] dark:border-[#233327] shadow-2xs hover:border-[#66866A]/60 dark:hover:border-[#4ADE80]/40"
              }`}
            >
              {isFeatured && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-[#23432E] dark:bg-[#4ADE80] text-[#FAF7F0] dark:text-[#0E140F] font-sans text-[10px] font-semibold uppercase tracking-[0.12em] px-3.5 py-1 rounded-full whitespace-nowrap shadow-xs">
                  {isCurrent ? "Current plan" : "Recommended"}
                </div>
              )}

              <div>
                <span className="block font-sans text-[11px] font-medium uppercase tracking-[0.1em] text-[#62685E] dark:text-[#A3B899]">
                  {plan.label}
                </span>

                <div className="mt-2.5 flex items-baseline gap-2 min-h-[44px]">
                  <span className="font-serif text-[36px] font-normal tracking-[-0.02em] text-[#202920] dark:text-[#EDEAE2] leading-none">
                    {price}
                  </span>
                  {plan.customSubtext ? (
                    <span className="text-[11px] leading-tight text-[#62685E] dark:text-[#A3B899] whitespace-pre-line">
                      {plan.customSubtext}
                    </span>
                  ) : (
                    <span className="text-[13px] text-[#62685E] dark:text-[#A3B899]">
                      {period}
                    </span>
                  )}
                </div>

                <div className="mt-3">
                  <span className="inline-block px-3 py-1 rounded-full text-[11px] font-medium bg-[#DCE6D7] dark:bg-[#1D2D21] text-[#2F523B] dark:text-[#86EFAC]">
                    {plan.pill}
                  </span>
                </div>

                <div className="my-5 border-t border-[#EAE3D5] dark:border-[#233327]" />

                <ul className="flex flex-col gap-3 m-0 p-0 list-none">
                  {plan.features.map((feat) => (
                    <li
                      key={feat}
                      className="flex items-start gap-2.5 text-[13px] text-[#303830] dark:text-[#DDE3DA] leading-snug"
                    >
                      <Check
                        size={15}
                        strokeWidth={2.2}
                        className="text-[#3E6248] dark:text-[#4ADE80] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-7">
                {mode === "pricing" ? (
                  <Link href={plan.pricingHref} className={buttonClasses(plan, false)}>
                    {ctaLabel}
                  </Link>
                ) : (
                  <button
                    type="button"
                    disabled={isCurrent || (plan.id === "free" && isCancelling)}
                    onClick={() => {
                      if (plan.id === "free") {
                        onDowngradeFree?.();
                      } else {
                        onSelectPlan?.(plan.id);
                      }
                    }}
                    className={buttonClasses(plan, isCurrent)}
                  >
                    {ctaLabel}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <p className="mt-4 flex items-center justify-center gap-1.5 text-[12px] text-[#62685E] dark:text-[#A3B899]">
        <Info size={13} className="shrink-0" aria-hidden="true" />
        <span>1 standard AI paper audit uses approximately 50 AI credits.</span>
      </p>
    </div>
  );
}
