import { create } from "zustand";
import { apiFetch, resolveApiV1Base } from "@/lib/http-client";

export type SubscriptionTier = "free" | "pro" | "team" | "enterprise";
export type BillingCycle = "monthly" | "annual";
export type Currency = "USD" | "INR";
export type SubscriptionStatus = "active" | "trialing" | "past_due" | "canceled" | "expired";

export interface ServerEntitlements {
  monthlyCredits: number;
  maxActiveDrafts: number | null;
  maxSeats: number | null;
  latexExport: boolean;
  deepRag: boolean;
  teamCollaboration: boolean;
  hashChainedAudit: boolean;
}

export interface ServerSubscriptionSnapshot {
  tier?: string;
  configuredTier?: string;
  cycle?: string;
  status?: string;
  isExpired?: boolean;
  currency?: string;
  entitlements?: ServerEntitlements;
  tokensUsed?: number;
  tokensTotal?: number;
  creditsUsed?: number;
  creditsAllowance?: number;
  creditsBonus?: number;
  creditsRemaining?: number;
  renewalDate?: string | null;
  paymentProviderConfigured?: boolean;
  checkoutMode?: string;
}

export interface InvoiceItem {
  id: string;
  date: string;
  amount: string;
  plan: string;
  status: "Paid" | "Processing" | "Refunded" | "Preview";
  method: string;
  invoiceNumber: string;
}

export interface PaymentMethodInfo {
  type: "card" | "upi" | "grant_po";
  label: string;
  identifier: string;
  expDate?: string;
}

export interface FeatureAccessResult {
  allowed: boolean;
  requiredTier: SubscriptionTier;
  title: string;
  reason: string;
}

export interface SubscriptionState {
  currentPlan: SubscriptionTier;
  configuredPlan: SubscriptionTier;
  status: SubscriptionStatus;
  isExpired: boolean;
  billingCycle: BillingCycle;
  currency: Currency;
  tokensUsed: number;
  tokensTotal: number;
  creditsRemaining: number;
  renewalDate: string;
  labName: string;
  activeLabMembers: number;
  maxLabMembers: number;
  paymentMethod: PaymentMethodInfo | null;
  paymentProviderConfigured: boolean;
  serverEntitlements: ServerEntitlements | null;
  invoices: InvoiceItem[];
  isHydratedFromServer: boolean;

  // Safe UI preference setters & server hydration only.
  // Entitlements, plan tier, invoices, and credit balances are strictly server-authoritative.
  setCurrency: (currency: Currency) => void;
  setBillingCycle: (cycle: BillingCycle) => void;
  setLabName: (name: string) => void;
  hydrateFromServer: (snapshot: ServerSubscriptionSnapshot) => void;
  setServerInvoices: (invoices: InvoiceItem[]) => void;
  refreshFromServer: () => Promise<void>;
  resetSubscriptionState: (removePersisted?: boolean) => void;
  checkFeatureAccess: (
    feature:
      | "unlimited_drafts"
      | "deep_rag"
      | "team_collaboration"
      | "latex_export"
      | "merkle_audit"
      | "multi_site_irb",
  ) => FeatureAccessResult;
}

// Store ONLY non-sensitive UI preferences (currency & cycle toggle) in localStorage.
// Never persist plan tier, credit balance, payment methods, or invoices client-side.
const PREFS_STORAGE_KEY = "cambium_billing_prefs_v1";
const LEGACY_STORAGE_PREFIX = "cambium_subscription_v2";

function loadUiPrefs(): { currency: Currency; billingCycle: BillingCycle } {
  if (typeof window === "undefined") return { currency: "USD", billingCycle: "monthly" };
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return { currency: "USD", billingCycle: "monthly" };
    const parsed = JSON.parse(raw);
    return {
      currency: parsed?.currency === "INR" ? "INR" : "USD",
      billingCycle: parsed?.billingCycle === "annual" ? "annual" : "monthly",
    };
  } catch {
    return { currency: "USD", billingCycle: "monthly" };
  }
}

function saveUiPrefs(currency: Currency, billingCycle: BillingCycle): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify({ currency, billingCycle }));
  } catch {
    // ignore storage quota errors
  }
}

function isValidTier(value: unknown): value is SubscriptionTier {
  return value === "free" || value === "pro" || value === "team" || value === "enterprise";
}

function isValidStatus(value: unknown): value is SubscriptionStatus {
  return (
    value === "active" ||
    value === "trialing" ||
    value === "past_due" ||
    value === "canceled" ||
    value === "expired"
  );
}

export const useSubscriptionStore = create<SubscriptionState>((set, get) => {
  const prefs = loadUiPrefs();

  return {
    currentPlan: "free",
    configuredPlan: "free",
    status: "active",
    isExpired: false,
    billingCycle: prefs.billingCycle,
    currency: prefs.currency,
    tokensUsed: 0,
    tokensTotal: 1000,
    creditsRemaining: 1000,
    renewalDate: "—",
    labName: "Personal Workspace",
    activeLabMembers: 1,
    maxLabMembers: 1,
    paymentMethod: null,
    paymentProviderConfigured: false,
    serverEntitlements: null,
    invoices: [],
    isHydratedFromServer: false,

    resetSubscriptionState: (removePersisted = false) => {
      if (removePersisted && typeof window !== "undefined") {
        localStorage.removeItem(PREFS_STORAGE_KEY);
        // Clean up any legacy client-stored subscription snapshots
        Object.keys(localStorage)
          .filter((k) => k.startsWith(LEGACY_STORAGE_PREFIX))
          .forEach((k) => localStorage.removeItem(k));
      }
      set({
        currentPlan: "free",
        configuredPlan: "free",
        status: "active",
        isExpired: false,
        billingCycle: "monthly",
        currency: "USD",
        tokensUsed: 0,
        tokensTotal: 1000,
        creditsRemaining: 1000,
        renewalDate: "—",
        labName: "Personal Workspace",
        activeLabMembers: 1,
        maxLabMembers: 1,
        paymentMethod: null,
        paymentProviderConfigured: false,
        serverEntitlements: null,
        invoices: [],
        isHydratedFromServer: false,
      });
    },

    setCurrency: (currency) => {
      set({ currency });
      saveUiPrefs(currency, get().billingCycle);
    },

    setBillingCycle: (billingCycle) => {
      set({ billingCycle });
      saveUiPrefs(get().currency, billingCycle);
    },

    setLabName: (name) => {
      set({ labName: name });
    },

    hydrateFromServer: (snapshot) => {
      if (!snapshot || typeof snapshot !== "object") return;
      const tier: SubscriptionTier = isValidTier(snapshot.tier) ? snapshot.tier : "free";
      const configuredPlan: SubscriptionTier = isValidTier(snapshot.configuredTier)
        ? snapshot.configuredTier
        : tier;
      const status: SubscriptionStatus = isValidStatus(snapshot.status) ? snapshot.status : "active";
      const cycle: BillingCycle = snapshot.cycle === "annual" ? "annual" : "monthly";
      const currency: Currency =
        snapshot.currency === "INR" || snapshot.currency === "USD"
          ? snapshot.currency
          : get().currency;
      const tokensUsed =
        typeof snapshot.creditsUsed === "number"
          ? Math.max(0, snapshot.creditsUsed)
          : typeof snapshot.tokensUsed === "number"
            ? Math.max(0, snapshot.tokensUsed)
            : 0;
      const tokensTotal =
        typeof snapshot.tokensTotal === "number"
          ? Math.max(0, snapshot.tokensTotal)
          : typeof snapshot.entitlements?.monthlyCredits === "number"
            ? snapshot.entitlements.monthlyCredits
            : tier === "enterprise"
              ? 500000
              : tier === "team"
                ? 50000
                : tier === "pro"
                  ? 10000
                  : 1000;
      const creditsRemaining =
        typeof snapshot.creditsRemaining === "number"
          ? Math.max(0, snapshot.creditsRemaining)
          : Math.max(0, tokensTotal - tokensUsed);
      const maxLabMembers =
        snapshot.entitlements?.maxSeats ??
        (tier === "enterprise" ? 250 : tier === "team" ? 15 : 1);

      set({
        currentPlan: tier,
        configuredPlan,
        status,
        isExpired: Boolean(snapshot.isExpired),
        billingCycle: cycle,
        currency,
        tokensUsed,
        tokensTotal,
        creditsRemaining,
        maxLabMembers,
        renewalDate: snapshot.renewalDate ? String(snapshot.renewalDate) : "—",
        paymentMethod: null,
        paymentProviderConfigured: Boolean(snapshot.paymentProviderConfigured),
        serverEntitlements: snapshot.entitlements ?? null,
        isHydratedFromServer: true,
      });
    },

    setServerInvoices: (invoices) => {
      set({ invoices: Array.isArray(invoices) ? invoices : [] });
    },

    refreshFromServer: async () => {
      const [subRes, invRes] = await Promise.all([
        apiFetch(`${resolveApiV1Base()}/billing/subscription`).catch(() => null),
        apiFetch(`${resolveApiV1Base()}/billing/invoices`).catch(() => null),
      ]);

      if (subRes?.ok) {
        const subJson = await subRes.json().catch(() => null);
        const sub = subJson?.subscription || subJson?.data || subJson;
        if (sub && typeof sub === "object") {
          get().hydrateFromServer(sub);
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
        get().setServerInvoices(
          invRows.map((inv: any) => ({
            id: String(inv.id || inv.invoiceNumber),
            invoiceNumber: String(inv.invoiceNumber || inv.id),
            date: inv.createdAt ? new Date(inv.createdAt).toLocaleDateString() : "—",
            amount: `${inv.currency === "INR" ? "₹" : "$"}${Number(inv.amount || 0).toFixed(2)}`,
            plan: String(inv.planName || "Cambium Subscription"),
            status: (
              inv.status === "Refunded" ||
              inv.status === "Processing" ||
              inv.status === "Preview"
                ? inv.status
                : "Paid"
            ) as InvoiceItem["status"],
            method: String(inv.paymentMethod || "Card"),
          })),
        );
      }
    },

    checkFeatureAccess: (feature) => {
      const plan = get().currentPlan;
      const ent = get().serverEntitlements;
      switch (feature) {
        case "unlimited_drafts":
          if (ent ? ent.maxActiveDrafts !== null : plan === "free") {
            return {
              allowed: false,
              requiredTier: "pro",
              title: "Draft Paper Allowance Limit",
              reason:
                "Scholar Free includes up to 3 active workspace drafts. Upgrade to Scholar Pro ($1.00/mo, preview) for unlimited drafts.",
            };
          }
          return { allowed: true, requiredTier: "pro", title: "", reason: "" };

        case "deep_rag":
          if (ent ? !ent.deepRag && get().creditsRemaining <= 0 : plan === "free" && get().tokensUsed >= 1000) {
            return {
              allowed: false,
              requiredTier: "pro",
              title: "Monthly AI Credit Quota",
              reason:
                "You have reached your free monthly AI credit allowance (1,000 credits). Upgrade to Scholar Pro for 10,000 credits/mo.",
            };
          }
          return { allowed: true, requiredTier: "pro", title: "", reason: "" };

        case "team_collaboration":
          if (ent ? !ent.teamCollaboration : plan !== "team" && plan !== "enterprise") {
            return {
              allowed: false,
              requiredTier: "team",
              title: "Shared Lab Team Workspace",
              reason:
                "Multi-user proposal co-authoring and Contributor Roles Taxonomy (CRediT) tracking require a Lab Team plan ($5.00/mo per lab, preview).",
            };
          }
          return { allowed: true, requiredTier: "team", title: "", reason: "" };

        case "latex_export":
          if (ent ? !ent.latexExport : plan === "free") {
            return {
              allowed: false,
              requiredTier: "pro",
              title: "LaTeX & BibTeX Export",
              reason: "LaTeX and BibTeX export requires Scholar Pro ($1.00/mo, preview) or higher.",
            };
          }
          return { allowed: true, requiredTier: "pro", title: "", reason: "" };

        case "merkle_audit":
          if (ent ? !ent.hashChainedAudit : plan !== "enterprise") {
            return {
              allowed: false,
              requiredTier: "enterprise",
              title: "Hash-Chained Audit Log",
              reason: "Extended SHA-256 hash-chained audit logs are part of the Institutional Campus plan.",
            };
          }
          return { allowed: true, requiredTier: "enterprise", title: "", reason: "" };

        case "multi_site_irb":
          if (plan === "free") {
            return {
              allowed: false,
              requiredTier: "pro",
              title: "Protocol Workflow Checklist (Preview)",
              reason:
                "Internal ethics checklist workflows are part of the Pro or Lab Team preview tiers and do not constitute regulatory IRB certification.",
            };
          }
          return { allowed: true, requiredTier: "pro", title: "", reason: "" };

        default:
          return { allowed: true, requiredTier: "free", title: "", reason: "" };
      }
    },
  };
});
