"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Check, PlusCircle } from "lucide-react";
import {
  useSubscriptionStore,
  type SubscriptionTier,
  type BillingCycle,
  type Currency,
  type InvoiceItem,
} from "@/lib/store/useSubscriptionStore";
import { PaymentCheckoutModal } from "@/components/billing/PaymentCheckoutModal";
import { PlansGrid } from "@/components/billing/PlansGrid";
import { apiFetch, resolveApiV1Base } from "@/lib/http-client";

const DownloadIcon = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <path d="M7 1v8M4 6l3 3 3-3M2 11h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const PLAN_NAMES: Record<SubscriptionTier, string> = {
  free: "Scholar Free",
  pro: "Scholar Pro",
  team: "Lab Team",
  enterprise: "Enterprise",
};

function BillingPageContent() {
  const searchParams = useSearchParams();
  const requestedTier = searchParams.get("tier");

  const {
    currentPlan,
    billingCycle,
    currency,
    tokensUsed,
    tokensTotal,
    renewalDate,
    paymentMethod,
    invoices,
    setCurrency,
    setBillingCycle,
    addTokens,
    downgradePlan,
  } = useSubscriptionStore();

  const [checkoutPlan, setCheckoutPlan] = useState<SubscriptionTier | null>(null);
  const [showTopupModal, setShowTopupModal] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [barWidth, setBarWidth] = useState(0);
  const [isCancelling, setIsCancelling] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch(`${resolveApiV1Base()}/billing/subscription`).catch(() => null),
      apiFetch(`${resolveApiV1Base()}/billing/invoices`).catch(() => null),
    ]).then(async ([subRes, invRes]) => {
      if (!active) return;
      if (subRes?.ok) {
        const subJson = await subRes.json().catch(() => null);
        const sub = subJson?.subscription || subJson?.data || subJson;
        if (sub?.tier && ["free", "pro", "team", "enterprise"].includes(sub.tier)) {
          useSubscriptionStore.setState({
            currentPlan: sub.tier as SubscriptionTier,
            billingCycle: (sub.cycle === "annual" ? "annual" : "monthly") as BillingCycle,
            ...(typeof sub.tokensUsed === "number" ? { tokensUsed: sub.tokensUsed } : {}),
            ...(typeof sub.tokensTotal === "number" ? { tokensTotal: sub.tokensTotal } : {}),
            ...(sub.currency === "USD" || sub.currency === "INR" ? { currency: sub.currency as Currency } : {}),
            ...(sub.renewalDate ? { renewalDate: String(sub.renewalDate) } : {}),
            ...(sub.paymentMethod !== undefined ? { paymentMethod: sub.paymentMethod } : {}),
          });
        }
      }
      if (invRes?.ok) {
        const invJson = await invRes.json().catch(() => null);
        const invRows = Array.isArray(invJson?.invoices)
          ? invJson.invoices
          : Array.isArray(invJson?.data)
            ? invJson.data
            : Array.isArray(invJson)
              ? invJson
              : [];
        useSubscriptionStore.setState({
          invoices: invRows.map((inv: any) => ({
            id: String(inv.id || inv.invoiceNumber),
            invoiceNumber: String(inv.invoiceNumber || inv.id),
            date: inv.createdAt ? new Date(inv.createdAt).toLocaleDateString() : inv.date || "—",
            amount: `${inv.currency === "INR" ? "₹" : "$"}${Number(inv.amount || 0).toFixed(2)}`,
            plan: String(inv.planName || inv.plan || "Cambium Subscription"),
            status: (inv.status === "Refunded" || inv.status === "Processing" ? inv.status : "Paid") as InvoiceItem["status"],
            method: String(inv.paymentMethod || inv.method || "Card"),
          })),
        });
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (requestedTier === "pro" || requestedTier === "team" || requestedTier === "enterprise") {
      setCheckoutPlan(requestedTier as SubscriptionTier);
    }
  }, [requestedTier]);

  const effectiveTotal = Math.max(0, tokensTotal);
  const usagePct =
    effectiveTotal > 0 ? Math.min(100, Math.round((tokensUsed / effectiveTotal) * 100)) : 0;

  useEffect(() => {
    const t = setTimeout(() => setBarWidth(usagePct), 80);
    return () => clearTimeout(t);
  }, [usagePct]);

  const isAnnual = billingCycle === "annual";
  const currentPrice =
    currentPlan === "free"
      ? currency === "USD" ? "$0" : "₹0"
      : currentPlan === "pro"
        ? isAnnual
          ? currency === "USD" ? "$10.00" : "₹899"
          : currency === "USD" ? "$1.00" : "₹89"
        : currentPlan === "team"
          ? isAnnual
            ? currency === "USD" ? "$50.00" : "₹4,490"
            : currency === "USD" ? "$5.00" : "₹449"
          : "Custom";

  const currentPeriod =
    currentPlan === "enterprise" ? "" : isAnnual ? "/ year" : "/ month";

  const handleDowngradeFree = async () => {
    setIsCancelling(true);
    try {
      const res = await apiFetch(`${resolveApiV1Base()}/billing/cancel`, {
        method: "POST",
      });
      if (!res.ok) {
        setStatusMessage("Could not update your plan right now. Please try again.");
        return;
      }
      downgradePlan("free");
      setStatusMessage("Your plan has been changed to Scholar Free.");
    } catch {
      setStatusMessage("Unable to reach the billing server. Your plan was not changed.");
    } finally {
      setIsCancelling(false);
    }
  };

  const handleDownloadInvoice = (inv: InvoiceItem) => {
    const printWindow = window.open("", "_blank");
    if (!printWindow) return;
    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Receipt — ${inv.invoiceNumber}</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #FAF7F0; color: #202920; padding: 48px; }
            .card { max-width: 560px; margin: 0 auto; background: white; border: 1px solid #E4DCCB; border-radius: 16px; padding: 36px; }
            .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #E4DCCB; padding-bottom: 20px; margin-bottom: 20px; }
            .brand { font-size: 20px; font-weight: 600; color: #3E6248; font-family: Georgia, serif; }
            .mono { font-family: monospace; font-size: 12px; color: #62685E; }
            .row { display: flex; justify-content: space-between; margin: 12px 0; font-size: 14px; }
            .total { border-top: 1px solid #E4DCCB; padding-top: 16px; margin-top: 24px; font-size: 18px; font-weight: 600; }
            .status { display: inline-block; background: #DCE6D7; color: #2F523B; padding: 4px 12px; border-radius: 999px; font-size: 11px; font-weight: 600; }
          </style>
        </head>
        <body>
          <div class="card">
            <div class="header">
              <div class="brand">Cambium Research</div>
              <div class="status">${inv.status}</div>
            </div>
            <div class="mono">Invoice: ${inv.invoiceNumber}</div>
            <div class="mono">Date: ${inv.date}</div>
            <div style="height: 20px;"></div>
            <div class="row"><span>Plan</span><strong>${inv.plan}</strong></div>
            <div class="row"><span>Payment method</span><span>${inv.method}</span></div>
            <div class="row total"><span>Total</span><span>${inv.amount}</span></div>
          </div>
          <script>window.onload = function() { window.print(); }</script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  const handleAddTokens = (amount: number, costStr: string) => {
    addTokens(amount, costStr);
    setStatusMessage(`Added ${amount.toLocaleString()} AI credits to your usage balance.`);
    setShowTopupModal(false);
    setTimeout(() => setStatusMessage(""), 4000);
  };

  return (
    <div className="min-h-screen bg-[#FAF7F0] dark:bg-[#0E140F] text-[#202920] dark:text-[#EDEAE2] font-sans overflow-y-auto transition-colors duration-200">
      <div className="max-w-6xl mx-auto px-6 sm:px-8 py-10 space-y-12">

        {/* 1. Page Header */}
        <header className="pb-6 border-b border-[#E4DCCB] dark:border-[#233327] flex flex-col md:flex-row md:items-end justify-between gap-5">
          <div>
            <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.12em] text-[#3E6248] dark:text-[#4ADE80] m-0 mb-1.5">
              Billing & Plans
            </p>
            <h1 className="font-serif text-[32px] sm:text-[38px] font-normal tracking-[-0.02em] text-[#202920] dark:text-[#EDEAE2] leading-tight m-0">
              Billing & usage
            </h1>
            <p className="text-sm text-[#62685E] dark:text-[#A3B899] mt-1.5 m-0">
              Manage your plan, AI credit usage, and invoices.
            </p>
          </div>

          {/* Currency & Billing Cycle Controls */}
          <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto">
            <div className="inline-flex items-center bg-[#F2ECE0] dark:bg-[#18231B] p-1 rounded-full border border-[#E4DCCB] dark:border-[#233327]">
              {(["USD", "INR"] as Currency[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setCurrency(code)}
                  className={`px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                    currency === code
                      ? "bg-white dark:bg-[#233327] text-[#202920] dark:text-[#EDEAE2] shadow-2xs"
                      : "text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2]"
                  }`}
                >
                  {code === "USD" ? "USD ($)" : "INR (₹)"}
                </button>
              ))}
            </div>

            <div className="inline-flex items-center bg-[#F2ECE0] dark:bg-[#18231B] p-1 rounded-full border border-[#E4DCCB] dark:border-[#233327]">
              <button
                type="button"
                onClick={() => setBillingCycle("monthly")}
                className={`px-3.5 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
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
                className={`px-3.5 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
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
          </div>
        </header>

        {statusMessage && (
          <div
            role="status"
            className="p-3.5 rounded-xl bg-[#DCE6D7] dark:bg-[#1A281E] border border-[#66866A]/30 text-[#2F523B] dark:text-[#86EFAC] flex items-center gap-2 text-xs font-medium"
          >
            <Check size={15} aria-hidden="true" />
            <span>{statusMessage}</span>
          </div>
        )}

        {/* 2. Current Plan & Usage Summary (2-Column Bento) */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Card A — Current Plan */}
          <div className="bg-white dark:bg-[#162018] border border-[#E4DCCB] dark:border-[#233327] rounded-2xl p-6 sm:p-7 shadow-2xs flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#62685E] dark:text-[#A3B899]">
                    Current plan
                  </span>
                  <h2 className="text-2xl font-serif font-normal text-[#202920] dark:text-[#EDEAE2] mt-1 m-0">
                    {PLAN_NAMES[currentPlan]}
                  </h2>
                </div>
                <span className="text-[11px] font-medium bg-[#DCE6D7] dark:bg-[#1D2D21] text-[#2F523B] dark:text-[#86EFAC] py-1 px-3 rounded-full">
                  Active
                </span>
              </div>

              <div className="mt-4 flex items-baseline gap-1.5">
                <span className="text-4xl font-serif font-normal text-[#202920] dark:text-[#EDEAE2] leading-none">
                  {currentPrice}
                </span>
                {currentPeriod && (
                  <span className="text-sm text-[#62685E] dark:text-[#A3B899]">{currentPeriod}</span>
                )}
              </div>

              <dl className="mt-6 pt-4 border-t border-[#EAE3D5] dark:border-[#233327] flex flex-col gap-2.5 text-[13px] m-0">
                <div className="flex justify-between items-center gap-4">
                  <dt className="text-[#62685E] dark:text-[#A3B899]">Payment method</dt>
                  <dd className="font-medium text-[#202920] dark:text-[#EDEAE2] m-0">
                    {currentPlan !== "free" && paymentMethod
                      ? `${paymentMethod.label} (${paymentMethod.identifier})`
                      : "No payment method on file"}
                  </dd>
                </div>
                <div className="flex justify-between items-center gap-4">
                  <dt className="text-[#62685E] dark:text-[#A3B899]">Next billing date</dt>
                  <dd className="font-medium text-[#202920] dark:text-[#EDEAE2] m-0">
                    {currentPlan === "free" ? "Never expires" : renewalDate || "—"}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="mt-6 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setCheckoutPlan(currentPlan === "free" ? "pro" : currentPlan === "pro" ? "team" : "pro")}
                className="flex-1 text-[12px] font-semibold uppercase tracking-[0.08em] text-[#FAF7F0] dark:text-[#0E140F] bg-[#1E2620] dark:bg-[#4ADE80] hover:bg-[#3E6248] dark:hover:bg-[#22C55E] py-2.5 px-4 rounded-xl transition-colors cursor-pointer border-0"
              >
                {currentPlan === "free" ? "Upgrade to Pro" : "Change plan"}
              </button>
              {currentPlan !== "free" && (
                <button
                  type="button"
                  disabled={isCancelling}
                  onClick={handleDowngradeFree}
                  className="px-3 py-2 text-xs font-medium text-[#62685E] dark:text-[#A3B899] hover:text-[#B33D35] dark:hover:text-[#F87171] transition-colors cursor-pointer bg-transparent border-0"
                >
                  {isCancelling ? "Updating…" : "Cancel plan"}
                </button>
              )}
            </div>
          </div>

          {/* Card B — AI Credits */}
          <div className="bg-white dark:bg-[#162018] border border-[#E4DCCB] dark:border-[#233327] rounded-2xl p-6 sm:p-7 shadow-2xs flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#62685E] dark:text-[#A3B899]">
                    AI credits
                  </span>
                  <h2 className="text-2xl font-serif font-normal text-[#202920] dark:text-[#EDEAE2] mt-1 m-0">
                    Usage
                  </h2>
                </div>
                <span className="text-[11px] font-medium bg-[#DCE6D7] dark:bg-[#1D2D21] text-[#2F523B] dark:text-[#86EFAC] py-1 px-3 rounded-full">
                  {usagePct}% used
                </span>
              </div>

              <div className="mt-5 mb-2.5 h-2.5 bg-[#F2EBDD] dark:bg-[#1F2E23] rounded-full overflow-hidden border border-[#E4DCCB] dark:border-[#233327]">
                <div
                  className="h-full bg-[#2F523B] dark:bg-[#4ADE80] rounded-full"
                  style={{
                    width: `${barWidth}%`,
                    transition: "width 0.8s cubic-bezier(0.16, 1, 0.3, 1)",
                  }}
                />
              </div>

              <p className="text-[13px] text-[#62685E] dark:text-[#A3B899] m-0">
                <strong className="text-[#202920] dark:text-[#EDEAE2] font-semibold">
                  {tokensUsed.toLocaleString()}
                </strong>{" "}
                / {effectiveTotal.toLocaleString()} credits used
              </p>

              <dl className="mt-5 pt-4 border-t border-[#EAE3D5] dark:border-[#233327] flex flex-col gap-2.5 text-[13px] m-0">
                <div className="flex justify-between items-center gap-4">
                  <dt className="text-[#62685E] dark:text-[#A3B899]">Remaining</dt>
                  <dd className="font-medium text-[#202920] dark:text-[#EDEAE2] m-0">
                    {Math.max(0, effectiveTotal - tokensUsed).toLocaleString()} credits
                  </dd>
                </div>
                <div className="flex justify-between items-center gap-4">
                  <dt className="text-[#62685E] dark:text-[#A3B899]">Resets</dt>
                  <dd className="font-medium text-[#202920] dark:text-[#EDEAE2] m-0">
                    {renewalDate || "Monthly"}
                  </dd>
                </div>
              </dl>
            </div>

            <button
              type="button"
              onClick={() => setShowTopupModal(true)}
              className="mt-6 w-full text-[12px] font-semibold uppercase tracking-[0.08em] text-[#FAF7F0] bg-[#2F523B] dark:bg-[#3E6248] hover:bg-[#1E3A28] dark:hover:bg-[#2F523B] py-2.5 px-4 rounded-xl transition-colors cursor-pointer border-0 flex items-center justify-center gap-2"
            >
              <PlusCircle size={15} aria-hidden="true" />
              <span>Add 5,000 credits</span>
            </button>
          </div>
        </section>

        {/* 3. Plans & Pricing */}
        <section>
          <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-6 gap-2">
            <div>
              <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.12em] text-[#3E6248] dark:text-[#4ADE80] m-0 mb-1">
                Plans
              </p>
              <h2 className="font-serif text-2xl sm:text-3xl font-normal text-[#202920] dark:text-[#EDEAE2] m-0">
                Plans & pricing
              </h2>
              <p className="text-sm text-[#62685E] dark:text-[#A3B899] mt-1 m-0">
                Simple, transparent pricing for scholars, labs, and institutions.
              </p>
            </div>
            <span className="text-xs text-[#62685E] dark:text-[#A3B899]">
              Cancel anytime
            </span>
          </div>

          <PlansGrid
            currency={currency}
            billingCycle={billingCycle}
            mode="billing"
            currentPlan={currentPlan}
            isCancelling={isCancelling}
            onSelectPlan={(planId) => setCheckoutPlan(planId)}
            onDowngradeFree={handleDowngradeFree}
          />
        </section>

        {/* 4. Billing History */}
        <section>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="font-serif text-2xl font-normal text-[#202920] dark:text-[#EDEAE2] m-0">
                Billing history
              </h2>
              <p className="text-xs text-[#62685E] dark:text-[#A3B899] mt-1 m-0">
                Live checkout is not yet enabled in production. Invoices shown here reflect your account ledger.
              </p>
            </div>
            {invoices.length > 0 && (
              <button
                type="button"
                onClick={() => handleDownloadInvoice(invoices[0])}
                className="text-xs font-medium text-[#2F523B] dark:text-[#4ADE80] cursor-pointer hover:underline bg-transparent border-0 p-0"
              >
                Download latest PDF
              </button>
            )}
          </div>

          <div className="bg-white dark:bg-[#162018] border border-[#E4DCCB] dark:border-[#233327] rounded-2xl overflow-x-auto shadow-2xs">
            {invoices.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <p className="text-sm text-[#202920] dark:text-[#EDEAE2] font-medium m-0">
                  No invoices yet
                </p>
                <p className="text-xs text-[#62685E] dark:text-[#A3B899] mt-1 m-0">
                  Your receipts will appear here after you upgrade or purchase AI credits.
                </p>
              </div>
            ) : (
              <div className="min-w-[640px]">
                <div className="grid grid-cols-[1fr_140px_1fr_100px_100px_84px] px-6 py-3 bg-[#FAF7F0] dark:bg-[#131C15] border-b border-[#E4DCCB] dark:border-[#233327]">
                  {["Date", "Invoice", "Plan", "Amount", "Status", "Receipt"].map((col, i) => (
                    <span
                      key={col}
                      className={`text-[11px] font-medium uppercase tracking-[0.06em] text-[#62685E] dark:text-[#A3B899] ${
                        i === 5 ? "text-right" : "text-left"
                      }`}
                    >
                      {col}
                    </span>
                  ))}
                </div>

                {invoices.map((inv, idx) => (
                  <div
                    key={inv.id}
                    className={`grid grid-cols-[1fr_140px_1fr_100px_100px_84px] px-6 py-4 items-center text-xs ${
                      idx < invoices.length - 1 ? "border-b border-[#EAE3D5] dark:border-[#233327]" : ""
                    }`}
                  >
                    <span className="text-[#202920] dark:text-[#EDEAE2]">{inv.date}</span>
                    <span className="font-mono text-[#62685E] dark:text-[#A3B899]">{inv.invoiceNumber}</span>
                    <span className="text-[#202920] dark:text-[#EDEAE2] truncate pr-3">{inv.plan}</span>
                    <span className="font-medium text-[#202920] dark:text-[#EDEAE2]">{inv.amount}</span>
                    <span>
                      <span className="text-[11px] font-medium bg-[#DCE6D7] dark:bg-[#1D2D21] text-[#2F523B] dark:text-[#86EFAC] px-2.5 py-0.5 rounded-full">
                        {inv.status}
                      </span>
                    </span>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => handleDownloadInvoice(inv)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#62685E] dark:text-[#A3B899] bg-white dark:bg-[#162018] border border-[#E4DCCB] dark:border-[#233327] rounded-lg px-2.5 py-1 cursor-pointer hover:border-[#2F523B] dark:hover:border-[#4ADE80] hover:text-[#2F523B] dark:hover:text-[#4ADE80]"
                        title={`Download receipt ${inv.invoiceNumber}`}
                      >
                        <DownloadIcon />
                        <span>PDF</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Checkout Modal */}
      {checkoutPlan && (
        <PaymentCheckoutModal
          isOpen={Boolean(checkoutPlan)}
          onClose={() => setCheckoutPlan(null)}
          targetPlan={checkoutPlan}
          initialCycle={billingCycle}
          onSuccess={() => setCheckoutPlan(null)}
        />
      )}

      {/* Top-Up AI Credits Modal */}
      {showTopupModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="topup-dialog-title"
            className="bg-[#FAF7F0] dark:bg-[#131C15] border border-[#E4DCCB] dark:border-[#233327] rounded-2xl max-w-md w-full shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 id="topup-dialog-title" className="font-serif text-xl font-normal text-[#202920] dark:text-[#EDEAE2] m-0">
                  Add AI credits
                </h3>
                <p className="text-xs text-[#62685E] dark:text-[#A3B899] mt-1 m-0">
                  Sample top-up only. No charge will be made.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close AI credits dialog"
                onClick={() => setShowTopupModal(false)}
                className="text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] p-1 rounded-lg bg-transparent border-0 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => handleAddTokens(5000, currency === "USD" ? "$0.50" : "₹45.00")}
                className="w-full p-4 rounded-xl bg-white dark:bg-[#162018] border border-[#E4DCCB] dark:border-[#233327] hover:border-[#2F523B] dark:hover:border-[#4ADE80] flex items-center justify-between text-left transition-colors cursor-pointer"
              >
                <div>
                  <div className="text-sm font-medium text-[#202920] dark:text-[#EDEAE2]">5,000 AI credits</div>
                  <div className="text-xs text-[#62685E] dark:text-[#A3B899]">About 100 paper audits</div>
                </div>
                <span className="text-sm font-semibold text-[#2F523B] dark:text-[#4ADE80]">
                  {currency === "USD" ? "$0.50" : "₹45.00"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleAddTokens(20000, currency === "USD" ? "$1.50" : "₹130.00")}
                className="w-full p-4 rounded-xl bg-white dark:bg-[#162018] border border-[#E4DCCB] dark:border-[#233327] hover:border-[#2F523B] dark:hover:border-[#4ADE80] flex items-center justify-between text-left transition-colors cursor-pointer"
              >
                <div>
                  <div className="text-sm font-medium text-[#202920] dark:text-[#EDEAE2]">20,000 AI credits</div>
                  <div className="text-xs text-[#62685E] dark:text-[#A3B899]">About 400 paper audits</div>
                </div>
                <span className="text-sm font-semibold text-[#2F523B] dark:text-[#4ADE80]">
                  {currency === "USD" ? "$1.50" : "₹130.00"}
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowTopupModal(false)}
              className="w-full py-2 text-xs font-medium text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] bg-transparent border-0 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function BillingPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FAF7F0] dark:bg-[#0E140F] flex items-center justify-center text-xs text-[#62685E] dark:text-[#A3B899]">
          Loading billing…
        </div>
      }
    >
      <BillingPageContent />
    </Suspense>
  );
}
