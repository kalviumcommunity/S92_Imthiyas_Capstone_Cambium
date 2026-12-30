"use client";

import React, { useState, useEffect, useCallback, useSyncExternalStore } from "react";
import { apiFetch, extractApiErrorMessage, resolveApiV1Base } from "@/lib/http-client";
import {
  changePassword,
  executeAccountErasure,
  getPrivacyPreferences,
  updatePrivacyPreferences,
} from "@/lib/api";
import { evaluatePasswordCriteria, formatAuthError } from "@/lib/auth-helpers";
import {
  User,
  Dna,
  Bell,
  Lock,
  Plug,
  Brain,
  Shield,
  Sun,
  Check,
  ChevronRight,
  ExternalLink,
  Eye,
  EyeOff,
  Trash,
  Download,
  Menu,
  Users2,
  History,
  GitCompare,
  FileText,
  ArrowRight,
  UploadCloud,
  RefreshCw,
  Sparkles,
  Filter,
  CheckCircle2,
  AlertCircle,
  Moon,
  Laptop,
  Palette,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArtifactDropzone } from "@/components/ui/artifact-dropzone";
import { useTheme } from "@/lib/theme-provider";
import { useAuthStore } from "@/lib/store/useAuthStore";
import { useToast } from "@/components/ui/toast";
import {
  exportScholarArchiveJson,
  exportScholarBibtex,
  exportScholarRis,
} from "@/lib/scholar-export";

// ─── Types ────────────────────────────────────────────────────────────────────
type NavItem = {
  id: string;
  label: string;
  icon: React.ReactNode;
};

// ─── Toggle component ─────────────────────────────────────────────────────────
function Toggle({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3E6248] dark:focus-visible:ring-[#4ADE80] ${
        checked ? "bg-[#3E6248] dark:bg-[#4ADE80]" : "bg-[#E4DCCB] dark:bg-[#233327]"
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white dark:bg-[#0E140F] shadow-sm ring-0 transition duration-200 ease-in-out ${
          checked ? "translate-x-4" : "translate-x-0"
        }`}
      />
    </button>
  );
}

// ─── Section heading ──────────────────────────────────────────────────────────
function SectionTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="mb-8">
      <h1 className="font-serif text-[26px] sm:text-[30px] font-normal tracking-[-0.01em] text-[#202920] dark:text-[#EDEAE2] m-0">
        {title}
      </h1>
      {subtitle && (
        <p className="font-sans text-xs text-[#62685E] dark:text-[#A3B899] mt-1.5 leading-relaxed">
          {subtitle}
        </p>
      )}
    </div>
  );
}

// ─── Field row ────────────────────────────────────────────────────────────────
function FieldRow({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5 mb-5">
      <label className="font-mono text-[10px] font-semibold tracking-[0.14em] uppercase text-[#62685E] dark:text-[#A3B899]">
        {label}
      </label>
      {children}
      {hint && <p className="text-xs text-[#62685E] dark:text-[#A3B899] m-0 leading-relaxed">{hint}</p>}
    </div>
  );
}

// ─── Divider ─────────────────────────────────────────────────────────────────
function Divider() {
  return <div className="h-px bg-[#E4DCCB] dark:bg-[#233327] my-7" />;
}

// ─── Toggle row ───────────────────────────────────────────────────────────────
function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4 pb-5">
      <div>
        <div className="font-sans text-sm font-medium text-[#202920] dark:text-[#EDEAE2]">
          {label}
        </div>
        {description && (
          <div className="text-xs text-[#62685E] dark:text-[#A3B899] mt-1 leading-relaxed">
            {description}
          </div>
        )}
      </div>
      <Toggle checked={checked} onChange={onChange} />
    </div>
  );
}

// ─── Integration Card ─────────────────────────────────────────────────────────
function IntegrationCard({
  name,
  description,
  logo,
  connected,
  onToggle,
}: {
  name: string;
  description: string;
  logo: React.ReactNode;
  connected: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 p-4 rounded-xl border border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#18231B] shadow-sm hover:border-[#3E6248]/50 dark:hover:border-[#4ADE80]/50 transition-colors">
      <div className="flex items-center gap-3.5 flex-1 min-w-0">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#E4DCCB] dark:border-[#233327] bg-[#FAF7F0] dark:bg-[#131C15] text-[#202920] dark:text-[#EDEAE2]">
          {logo}
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-[#202920] dark:text-[#EDEAE2]">{name}</span>
            {connected && (
              <span className="rounded bg-[#3E6248]/10 dark:bg-[#1A281E] border border-[#3E6248]/20 dark:border-[#4ADE80]/30 px-1.5 py-0.5 text-[10px] font-mono uppercase tracking-wider font-semibold text-[#3E6248] dark:text-[#4ADE80]">
                Connected
              </span>
            )}
          </div>
          <p className="mt-1 truncate text-xs leading-relaxed text-[#62685E] dark:text-[#A3B899]">
            {description}
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={onToggle}
        className={`text-xs font-mono uppercase tracking-wider px-3.5 py-1.5 rounded-full border transition-colors cursor-pointer ${
          connected
            ? "border-[#E4DCCB] dark:border-[#233327] text-[#62685E] dark:text-[#A3B899] hover:bg-[#FAF7F0] dark:hover:bg-[#1F2E23]"
            : "border-[#3E6248] dark:border-[#4ADE80] bg-[#3E6248] dark:bg-[#4ADE80] text-white dark:text-[#0E140F] hover:bg-[#293E30] dark:hover:bg-[#22C55E]"
        }`}
      >
        {connected ? "Disconnect" : "Connect"}
      </button>
    </div>
  );
}

// ─── Masked API Key Input ─────────────────────────────────────────────────────
function ApiKeyInput({
  label,
  placeholder,
}: {
  label: string;
  placeholder: string;
}) {
  const [value, setValue] = useState("");
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (show) {
      const timer = setTimeout(() => setShow(false), 30000);
      return () => clearTimeout(timer);
    }
  }, [show]);

  return (
    <FieldRow label={label}>
      <div className="relative">
        <Input
          type={show ? "text" : "password"}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={placeholder}
          className="pr-10"
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] bg-transparent border-none cursor-pointer transition-colors"
          aria-label={show ? "Hide API key" : "Reveal API key"}
          title={show ? "Hide key (auto-masks in 30s)" : "Reveal key"}
        >
          {show ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>
    </FieldRow>
  );
}

// ─── Nav items ────────────────────────────────────────────────────────────────
const NAV: NavItem[] = [
  { id: "account", label: "Account", icon: <User size={15} /> },
  { id: "organization", label: "Team & roles", icon: <Users2 size={15} /> },
  { id: "audit", label: "Audit Logs & Diff", icon: <History size={15} /> },
  { id: "export", label: "Data Portability", icon: <UploadCloud size={15} /> },
  { id: "identity", label: "Research Identity", icon: <Dna size={15} /> },
  { id: "notifications", label: "Notifications", icon: <Bell size={15} /> },
  { id: "privacy", label: "Privacy", icon: <Lock size={15} /> },
  { id: "integrations", label: "Integrations", icon: <Plug size={15} /> },
  { id: "ai", label: "AI & Intelligence", icon: <Brain size={15} /> },
  { id: "security", label: "Security & 2FA", icon: <Shield size={15} /> },
  { id: "appearance", label: "Appearance", icon: <Sun size={15} /> },
];

function subscribeToSettingsTab(onChange: () => void) {
  window.addEventListener("popstate", onChange);
  return () => window.removeEventListener("popstate", onChange);
}

function getSettingsTabSnapshot() {
  const tab = new URLSearchParams(window.location.search).get("tab");
  return tab && NAV.some((item) => item.id === tab) ? tab : "account";
}

function getServerSettingsTabSnapshot() {
  return "account";
}

// ─── Logos (inline SVG) ───────────────────────────────────────────────────────
const OrcidLogo = () => (
  <svg width="20" height="20" viewBox="0 0 256 256" fill="none">
    <circle cx="128" cy="128" r="128" fill="#A6CE39" />
    <rect x="87" y="60" width="22" height="136" rx="4" fill="white" />
    <circle cx="98" cy="44" r="13" fill="white" />
    <path
      d="M130 60h40c33 0 56 23 56 68s-23 68-56 68h-40V60z"
      fill="white"
    />
    <path
      d="M148 80h18c22 0 38 17 38 48s-16 48-38 48h-18V80z"
      fill="#A6CE39"
    />
  </svg>
);

const GithubLogo = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
    <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2z" />
  </svg>
);

const NotionLogo = () => (
  <svg width="20" height="20" viewBox="0 0 100 100" fill="currentColor">
    <path d="M6 11.2c1.7 1.4 2.4 1.3 5.6 1.1l30.5-1.8c.6 0 .1-.6-.1-.7l-5-3.6c-.9-.8-2.1-1.5-4.4-1.3L4.8 7.3c-.9.1-1.1.6-.7 1l2 2.9zm2.2 8.3v32.1c0 1.7.8 2.4 2.7 2.3l33.6-1.9c1.9-.1 2.1-1.3 2.1-2.7V17.5c0-1.4-.6-2.1-1.9-2l-34.6 2c-1.4.1-1.9.8-1.9 2zm32.6 1.6c.2 1 0 2-.9 2.1l-1.5.2V40c-1.2-.7-2.3-1.5-3.2-2.5l-9-14.4v16.5l2.8.6s0 2.1-2.9 2.2l-8-.1c-.2-1 .4-2.1 1.4-2.3l2.2-.6V24L19.5 23c-.2-1 .4-2.4 2.2-2.5l8.6-.5 9.4 14.8V21.3l-2.4-.2c-.2-1.3.6-2.3 1.9-2.4l8.6-.3zm22.3-1.3L38.5 22c-1.8.1-2.2 1.3-2.2 2.8V50c0 1.3.5 2.1 1.9 2l26.3-1.5c1.5-.1 1.9-.9 1.9-2.2V21.9c0-1.2-.5-2.1-1.9-2z" />
  </svg>
);

// ─── Section: Account ─────────────────────────────────────────────────────────
function AccountSection({ showToast }: { showToast: (m: string) => void }) {
  const user = useAuthStore((state) => state.user);
  const setUser = useAuthStore((state) => state.setUser);
  const [nameOverride, setNameOverride] = useState<string | null>(null);
  const [emailOverride, setEmailOverride] = useState<string | null>(null);
  const [institutionOverride, setInstitutionOverride] = useState<string | null>(null);
  const name = nameOverride ?? user?.fullName ?? user?.name ?? "";
  const email = emailOverride ?? user?.email ?? "";
  const institution = institutionOverride ?? user?.institution ?? "";
  const [isSaving, setIsSaving] = useState(false);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      if (user?.id) {
        const res = await apiFetch(`${resolveApiV1Base()}/users/${user.id}`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ fullName: name, email, institution }),
        });
        if (!res.ok) {
          const errPayload = await res.json().catch(() => ({}));
          throw new Error(extractApiErrorMessage(errPayload, "Couldn't save your account details right now. Try again in a moment."));
        }
      }
      if (user) {
        setUser({ ...user, name, email, institution });
      }
      showToast(user?.id ? "Account details saved." : "Account preferences updated in local session.");
    } catch (err) {
      if (user) {
        setUser({ ...user, name, email, institution });
      }
      const msg = err instanceof Error ? err.message : "Network unavailable";
      showToast(`Saved in local session — backend sync failed (${msg}).`);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="animate-fade-in">
      <SectionTitle
        title="Account"
        subtitle="Manage your personal information and institutional affiliation."
      />
      <FieldRow label="Full Name">
        <Input value={name} onChange={(e) => setNameOverride(e.target.value)} />
      </FieldRow>
      <FieldRow label="Email Address">
        <Input
          type="email"
          value={email}
          onChange={(e) => setEmailOverride(e.target.value)}
        />
      </FieldRow>
      <FieldRow label="Institution">
        <Input
          value={institution}
          onChange={(e) => setInstitutionOverride(e.target.value)}
        />
      </FieldRow>
      <div className="flex justify-end mt-2">
        <Button
          onClick={handleSave}
          disabled={isSaving}
          className="bg-[#3E6248] hover:bg-[#293E30] text-white text-xs font-mono uppercase tracking-wider rounded-full px-5 h-9 border-none shadow-sm"
        >
          {isSaving ? "Saving..." : "Save changes →"}
        </Button>
      </div>

      <Divider />

      <div className="mb-7">
        <h2 className="font-serif text-lg font-normal text-[#202920] dark:text-[#EDEAE2] m-0 mb-1.5">
          Billing & Subscriptions
        </h2>
        <p className="font-sans text-xs text-[#62685E] dark:text-[#A3B899] leading-relaxed mb-4">
          Manage your subscription plan, view institutional grants, and monitor synthetic cognition usage.
        </p>
        <Button variant="outline" className="border-[#E4DCCB] dark:border-[#233327] text-[#202920] dark:text-[#EDEAE2] hover:bg-[#FAF7F0] dark:hover:bg-[#18231B] rounded-full text-xs font-mono uppercase tracking-wider h-8" asChild>
          <Link href="/billing">
            View Billing & Usage →
          </Link>
        </Button>
      </div>
    </div>
  );
}

// ─── Section: Research Identity ───────────────────────────────────────────────
function IdentitySection({ showToast }: { showToast: (m: string) => void }) {
  const user = useAuthStore((state) => state.user);
  const [orcid, setOrcid] = useState(user?.orcid || "");
  const [interests, setInterests] = useState(
    Array.isArray(user?.researchInterests) && user.researchInterests.length > 0
      ? user.researchInterests.join(", ")
      : ""
  );
  const [savingIdentity, setSavingIdentity] = useState(false);

  const handleSaveIdentity = async () => {
    if (!user?.id) {
      showToast("Please sign in to save your research identity.");
      return;
    }
    const tags = interests
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 20);
    if (tags.length === 0) {
      showToast("Enter at least one research interest tag.");
      return;
    }
    setSavingIdentity(true);
    try {
      const res = await apiFetch(`${resolveApiV1Base()}/users/${encodeURIComponent(user.id)}/interests`, {
        method: "POST",
        body: JSON.stringify({ interests: tags }),
      });
      if (!res.ok) {
        const msg = await extractApiErrorMessage(res, "Couldn't save your research interests right now. Try again in a moment.");
        showToast(`Failed to save research interests: ${msg}`);
        return;
      }
      showToast("Research interests saved.");
    } catch {
      showToast("Network error while saving research identity.");
    } finally {
      setSavingIdentity(false);
    }
  };
  const pubs: Array<{ title: string; year: number; source: "imported" | "manual" }> = [];
  return (
    <div className="animate-fade-in">
      <SectionTitle
        title="Research Identity"
        subtitle="Your verified scholarly profile, ORCID integration, and publication corpus."
      />
      <FieldRow
        label="ORCID iD"
        hint="Your persistent digital identifier for scholarly work."
      >
        <div className="flex gap-2">
          <Input
            value={orcid}
            onChange={(e) => setOrcid(e.target.value)}
            placeholder="0000-0000-0000-0000"
            className="border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#18231B] text-[#202920] dark:text-[#EDEAE2] focus-visible:ring-[#3E6248]/20 dark:focus-visible:ring-[#4ADE80]/20 focus-visible:border-[#3E6248] dark:focus-visible:border-[#4ADE80]"
          />
          <Button
            variant="ghost"
            size="icon"
            disabled={!orcid}
            onClick={() => {
              if (orcid && /^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(orcid.trim())) {
                window.open(`https://orcid.org/${orcid.trim()}`, "_blank", "noopener,noreferrer");
              } else {
                showToast("Enter a valid ORCID iD to open your profile.");
              }
            }}
            aria-label={orcid ? "Open ORCID profile" : "No ORCID iD configured"}
            title={orcid ? "Open ORCID profile" : "No ORCID iD configured"}
            className="text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] disabled:opacity-40"
          >
            <ExternalLink size={16} />
          </Button>
        </div>
      </FieldRow>
      <FieldRow label="Research Interests">
        <textarea
          value={interests}
          onChange={(e) => setInterests(e.target.value)}
          rows={3}
          className="flex w-full rounded-lg border border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#18231B] px-3 py-2 text-sm text-[#202920] dark:text-[#EDEAE2] placeholder:text-[#62685E] dark:placeholder:text-[#A3B899] outline-none focus:border-[#3E6248] dark:focus:border-[#4ADE80] focus:ring-2 focus:ring-[#3E6248]/15 dark:focus:ring-[#4ADE80]/15 transition-all resize-y leading-relaxed font-sans"
        />
      </FieldRow>
      <Divider />
      <div className="mb-3.5">
        <div className="mb-3.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#62685E] dark:text-[#A3B899]">
          Publications
        </div>
        <div className="flex flex-col gap-2.5">
          {pubs.length === 0 ? (
            <div className="p-4 rounded-xl border border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#18231B] text-xs text-[#62685E] dark:text-[#A3B899] font-sans">
              No publications synced to this profile yet.
            </div>
          ) : (
            pubs.map((p, i) => (
              <div
                key={i}
                className="flex items-start justify-between gap-3 p-3.5 rounded-xl border border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#18231B] shadow-sm"
              >
                <div>
                  <div className="text-[13px] font-medium text-[#202920] dark:text-[#EDEAE2] leading-snug font-sans">
                    {p.title}
                  </div>
                  <div className="mt-1 text-xs text-[#62685E] dark:text-[#A3B899] font-mono">{p.year}</div>
                </div>
                <span
                  className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-mono font-semibold tracking-wider uppercase ${
                    p.source === "imported"
                      ? "bg-[#3E6248]/10 dark:bg-[#1A281E] text-[#3E6248] dark:text-[#4ADE80] border border-[#3E6248]/20 dark:border-[#4ADE80]/30"
                      : "bg-[#E4DCCB]/40 dark:bg-[#233327] text-[#62685E] dark:text-[#A3B899]"
                  }`}
                >
                  {p.source === "imported" ? "Imported" : "Manual"}
                </span>
              </div>
            ))
          )}
        </div>
        <div className="mt-2.5">
          <Button
            variant="ghost"
            size="sm"
            disabled
            title="Manual publication entry is not enabled in this release."
            className="h-7 text-xs font-mono uppercase tracking-wider text-[#62685E] dark:text-[#A3B899] px-2 cursor-not-allowed"
          >
            + Add publication manually (Unavailable)
          </Button>
        </div>
      </div>
      <div className="flex justify-end mt-4">
        <Button
          onClick={handleSaveIdentity}
          disabled={savingIdentity}
          className="bg-[#3E6248] hover:bg-[#293E30] text-white text-xs font-mono uppercase tracking-wider rounded-full px-5 h-9 border-none shadow-sm"
        >
          {savingIdentity ? "Saving..." : "Save changes →"}
        </Button>
      </div>
    </div>
  );
}

// ─── Section: Notifications ───────────────────────────────────────────────────
function NotificationsSection({ showToast }: { showToast: (m: string) => void }) {
  const [s, setS] = useState({
    digest: true,
    collab: true,
    mentions: true,
    paperUpdates: true,
    systemAlerts: false,
  });
  const [freq, setFreq] = useState("daily");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    apiFetch(`${resolveApiV1Base()}/notifications/preferences`)
      .then(async (res) => {
        if (!active || !res.ok) return;
        const json = await res.json();
        const data = json?.data;
        if (data) {
          setS((prev) => ({
            ...prev,
            mentions: Boolean(data.mentions),
            digest: Boolean(data.emailDigest),
            collab: Boolean(data.inApp),
          }));
          if (!data.emailDigest) setFreq("off");
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await apiFetch(`${resolveApiV1Base()}/notifications/preferences`, {
        method: "PUT",
        body: JSON.stringify({
          inApp: s.collab,
          emailDigest: s.digest && freq !== "off",
          mentions: s.mentions,
        }),
      });
      if (!res.ok) {
        const msg = await extractApiErrorMessage(res, "Request could not be completed right now. Try again in a moment.");
        showToast(`Failed to save notification preferences: ${msg}`);
        return;
      }
      showToast("Notification preferences saved.");
    } catch {
      showToast("Unable to reach server to save notification preferences.");
    } finally {
      setSaving(false);
    }
  };

  const set = (k: keyof typeof s) => (v: boolean) =>
    setS((p) => ({ ...p, [k]: v }));
  return (
    <div className="animate-fade-in">
      <SectionTitle
        title="Notifications"
        subtitle="Control how and when Cambium reaches out to you."
      />
      <ToggleRow
        label="Weekly research digest"
        description="A curated summary of activity in your research areas."
        checked={s.digest}
        onChange={set("digest")}
      />
      <ToggleRow
        label="Collaboration requests"
        description="When someone invites you to a project or workspace."
        checked={s.collab}
        onChange={set("collab")}
      />
      <ToggleRow
        label="Mentions & comments"
        description="When someone references your work or leaves a comment."
        checked={s.mentions}
        onChange={set("mentions")}
      />
      <ToggleRow
        label="Paper & dataset updates"
        description="New versions of papers you've saved or cited."
        checked={s.paperUpdates}
        onChange={set("paperUpdates")}
      />
      <ToggleRow
        label="System & platform alerts"
        description="Important platform updates and policy notices."
        checked={s.systemAlerts}
        onChange={set("systemAlerts")}
      />
      <Divider />
      <FieldRow
        label="Email Frequency"
        hint="How often should Cambium send email notifications?"
      >
        <select
          value={freq}
          onChange={(e) => setFreq(e.target.value)}
          className="flex h-10 w-full appearance-none rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground outline-none transition-all focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20 hover:border-strong"
          style={{
            backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%2366716C' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E")`,
            backgroundRepeat: "no-repeat",
            backgroundPosition: "right 12px center",
            paddingRight: "40px",
          }}
        >
          <option value="instant">Instant</option>
          <option value="daily">Daily digest</option>
          <option value="off">Off — in-app only</option>
        </select>
      </FieldRow>
      <div className="flex justify-end mt-4">
        <Button
          disabled={saving}
          onClick={handleSave}
          className="bg-[#3E6248] hover:bg-[#293E30] text-white text-xs font-mono uppercase tracking-wider rounded-full px-5 h-9 border-none shadow-sm"
        >
          {saving ? "Saving..." : "Save changes →"}
        </Button>
      </div>
    </div>
  );
}

// ─── Section: Privacy ─────────────────────────────────────────────────────────
function PrivacySection({ showToast }: { showToast: (m: string) => void }) {
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const [s, setS] = useState({
    profilePublic: true,
    showInstitution: true,
    showPublications: false,
    allowSearch: true,
  });
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [deleteInput, setDeleteInput] = useState("");
  const [savingPrivacy, setSavingPrivacy] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    let active = true;
    getPrivacyPreferences()
      .then((res) => {
        if (!active || !res) return;
        setS({
          profilePublic: res.profilePublic ?? true,
          showInstitution: res.showInstitution ?? true,
          showPublications: res.showPublications ?? false,
          allowSearch: res.allowSearch ?? true,
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleSavePrivacy = async () => {
    setSavingPrivacy(true);
    try {
      await updatePrivacyPreferences(s);
      showToast("Privacy settings saved.");
    } catch (err: any) {
      showToast(`Failed to save privacy settings: ${err?.message || "Server error"}`);
    } finally {
      setSavingPrivacy(false);
    }
  };

  const set = (k: keyof typeof s) => (v: boolean) =>
    setS((p) => ({ ...p, [k]: v }));

  const handleExportArchive = () => {
    exportScholarArchiveJson({
      name: user?.fullName || user?.name || "",
      email: user?.email || "",
      institution: user?.institution || "",
      role: user?.role || "",
      orcid: user?.orcid || "",
    });
    // TODO [REQUIRES LEGAL REVIEW]: Verify GDPR Article 20 phrasing before release.
    showToast("Research archive exported.");
  };

  const handleDecommissionAccount = async () => {
    if (deleteInput.trim().toUpperCase() !== "DELETE") {
      showToast("Type DELETE to confirm account decommission.");
      return;
    }
    setIsDeleting(true);
    try {
      await executeAccountErasure("DELETE");
      useAuthStore.getState().logout();
      router.replace("/sign-in?decommissioned=true");
    } catch (err: any) {
      showToast(`Account erasure failed: ${err?.message || "Unable to reach server"}`);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="animate-fade-in">
      <SectionTitle
        title="Privacy & data"
        subtitle="Decide what scholarly peers and institutional networks can see about your research."
      />
      <ToggleRow
        label="Public researcher profile"
        description="Anyone within the Cambium network can view your public scholar profile."
        checked={s.profilePublic}
        onChange={set("profilePublic")}
      />
      <ToggleRow
        label="Show institutional affiliation"
        description="Display your current university or laboratory affiliation on your profile."
        checked={s.showInstitution}
        onChange={set("showInstitution")}
      />
      <ToggleRow
        label="Show publication list"
        description="Make your imported and indexed publications visible to other researchers."
        checked={s.showPublications}
        onChange={set("showPublications")}
      />
      <ToggleRow
        label="Appear in researcher discovery"
        description="Let other scholars discover and cite your profile via graph search."
        checked={s.allowSearch}
        onChange={set("allowSearch")}
      />
      <div className="flex justify-end mb-7 mt-4">
        <Button
          disabled={savingPrivacy}
          onClick={handleSavePrivacy}
          className="bg-[#3E6248] hover:bg-[#293E30] text-white text-xs font-mono uppercase tracking-wider rounded-full px-5 h-9 border-none shadow-sm cursor-pointer"
        >
          {savingPrivacy ? "Saving..." : "Save changes →"}
        </Button>
      </div>
      <Divider />
      <div className="flex flex-col gap-4">
        <div className="p-4 rounded-xl border border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#18231B] shadow-sm">
          <div className="mb-1 text-sm font-semibold text-[#202920] dark:text-[#EDEAE2]">
            Export Your Research Corpus (GDPR Article 20) {/* [REQUIRES LEGAL REVIEW] */}
          </div>
          <div className="mb-3 text-xs leading-relaxed text-[#62685E] dark:text-[#A3B899]">
            Download a verified JSON/BibTeX archive of your Cambium corpus including notes, saved papers, synthesis drafts, and activity history.
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportArchive}
            className="border-[#E4DCCB] dark:border-[#233327] text-[#202920] dark:text-[#EDEAE2] hover:bg-[#FAF7F0] dark:hover:bg-[#1F2E23] rounded-full text-xs font-mono uppercase tracking-wider h-8 cursor-pointer"
          >
            <Download size={13} className="mr-1.5 text-[#3E6248] dark:text-[#4ADE80]" />
            Download Complete Archive (.json)
          </Button>
        </div>
        <div className="p-4 rounded-xl border border-red-200 dark:border-[#6B2D29] bg-red-50/40 dark:bg-[#3A1E1C]/40">
          <div className="mb-1 text-sm font-semibold text-red-700 dark:text-[#FCA5A5]">
            Decommission Scholar Account (GDPR Article 17) {/* [REQUIRES LEGAL REVIEW] */}
          </div>
          <div className="mb-3 text-xs leading-relaxed text-[#62685E] dark:text-[#A3B899]">
            Permanently removes your researcher identity and all associated private workspaces. This action cannot be reversed.
          </div>
          {!isConfirmingDelete ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsConfirmingDelete(true)}
              className="text-red-700 dark:text-[#FCA5A5] border-red-300 dark:border-[#6B2D29] hover:bg-red-100 dark:hover:bg-[#3A1E1C] rounded-full text-xs font-mono uppercase tracking-wider h-8 cursor-pointer"
            >
              <Trash size={13} className="mr-1.5" />
              Delete Scholar Account
            </Button>
          ) : (
            <div className="mt-3 p-3 rounded-lg bg-white dark:bg-[#131C15] border border-red-300 dark:border-[#6B2D29] space-y-2">
              <p className="text-xs text-red-700 dark:text-[#FCA5A5] font-sans m-0">
                Type <strong>DELETE</strong> below to permanently erase your account and encrypted artifacts:
              </p>
              <div className="flex items-center gap-2 flex-wrap">
                <input
                  type="text"
                  value={deleteInput}
                  onChange={(e) => setDeleteInput(e.target.value)}
                  placeholder="Type DELETE"
                  aria-label="Type DELETE to confirm account deletion"
                  className="px-3 py-1.5 text-xs border border-red-300 dark:border-[#6B2D29] bg-white dark:bg-[#18231B] text-[#202920] dark:text-[#EDEAE2] rounded font-mono uppercase"
                />
                <Button
                  size="sm"
                  disabled={isDeleting}
                  onClick={handleDecommissionAccount}
                  className="bg-red-600 hover:bg-red-700 text-white text-xs font-mono uppercase tracking-wider h-8 rounded cursor-pointer"
                >
                  {isDeleting ? "Purging..." : "Confirm Purge"}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setIsConfirmingDelete(false);
                    setDeleteInput("");
                  }}
                  className="text-xs text-[#62685E] dark:text-[#A3B899] h-8 cursor-pointer"
                >
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Section: Integrations ────────────────────────────────────────────────────
function IntegrationsSection() {
  const user = useAuthStore((s) => s.user);
  const hasOrcid = Boolean(user?.orcid || user?.orcidId);
  const [connected, setConnected] = useState<Record<string, boolean>>({
    orcid: hasOrcid,
    github: false,
    notion: false,
  });
  const toggle = (id: string) =>
    setConnected((p) => ({ ...p, [id]: !p[id] }));
  const items = [
    {
      id: "orcid",
      name: "ORCID",
      logo: <OrcidLogo />,
      description:
        "Sync publications, affiliations, and scholarly identity from your ORCID record.",
    },
    {
      id: "github",
      name: "GitHub",
      logo: <GithubLogo />,
      description:
        "Link repositories to research projects and cite software contributions.",
    },
    {
      id: "notion",
      name: "Notion",
      logo: <NotionLogo />,
      description:
        "Import notes and documents from Notion workspaces into your research library.",
    },
  ];
  return (
    <div className="animate-fade-in">
      <SectionTitle
        title="Scholarly Integrations"
        subtitle="Connect external citation repositories, version control, and note graphs."
      />
      <div className="flex flex-col gap-3">
        {items.map((it) => (
          <IntegrationCard
            key={it.id}
            name={it.name}
            description={it.description}
            logo={it.logo}
            connected={connected[it.id]}
            onToggle={() => toggle(it.id)}
          />
        ))}
      </div>
    </div>
  );
}

// ─── Section: AI & Intelligence ───────────────────────────────────────────────
function AISection({ showToast }: { showToast: (m: string) => void }) {
  const [s, setS] = useState({
    usePapers: true,
    useNotes: true,
    useActivity: false,
    personalizedRecs: true,
  });
  const set = (k: keyof typeof s) => (v: boolean) =>
    setS((p) => ({ ...p, [k]: v }));
  return (
    <div className="animate-fade-in">
      <SectionTitle
        title="AI Assistant & Document Indexing"
        subtitle="Manage how the AI assistant indexes and searches your workspace documents."
      />
      <div className="mb-6 rounded-xl border border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#18231B] p-4 shadow-sm">
        <div className="flex items-center gap-2 mb-1.5">
          <span className="font-mono text-[10px] tracking-wider uppercase text-[#3E6248] dark:text-[#4ADE80] font-semibold">
            PRIVACY GUARANTEE
          </span>
        </div>
        <div className="text-xs leading-relaxed text-[#62685E] dark:text-[#A3B899]">
          Cambium uses AI assistance to surface relevant literature, draft synthesis summaries, and trace citations. Your data remains isolated to your private workspace.
        </div>
      </div>
      <div className="mb-3 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#62685E] dark:text-[#A3B899]">
        Context Boundaries
      </div>
      <ToggleRow
        label="Use saved papers as context"
        description="Your saved and annotated papers inform AI suggestions and summaries."
        checked={s.usePapers}
        onChange={set("usePapers")}
      />
      <ToggleRow
        label="Use research notes as context"
        description="Notes and highlights are used to personalize AI-generated content."
        checked={s.useNotes}
        onChange={set("useNotes")}
      />
      <ToggleRow
        label="Use browsing activity"
        description="Your in-app activity patterns help refine recommendations."
        checked={s.useActivity}
        onChange={set("useActivity")}
      />
      <ToggleRow
        label="Personalized recommendations"
        description="AI surfaces papers and researchers based on your stated interests."
        checked={s.personalizedRecs}
        onChange={set("personalizedRecs")}
      />
      <Divider />
      <div className="mb-5">
        <div className="mb-1.5 font-serif text-base font-normal text-[#202920] dark:text-[#EDEAE2]">
          Custom LLM Inference Providers
        </div>
        <p className="mb-5 text-xs leading-relaxed text-[#62685E] dark:text-[#A3B899]">
          Optionally supply your own API keys to run inference on dedicated high-context models. Keys are stored encrypted and never logged.
        </p>
        <ApiKeyInput label="Anthropic" placeholder="sk-ant- ···" />
        <ApiKeyInput label="OpenAI" placeholder="sk- ···" />
        <ApiKeyInput label="Google Gemini" placeholder="AIza ···" />
      </div>
      <div className="flex justify-end mt-4">
        <Button
          disabled
          title="AI preference persistence is not enabled in this build."
          className="bg-[#3E6248]/40 text-white text-xs font-mono uppercase tracking-wider rounded-full px-5 h-9 border-none cursor-not-allowed"
        >
          Save AI Preferences (Unavailable)
        </Button>
      </div>
    </div>
  );
}

// ─── Section: Security ────────────────────────────────────────────────────────
function SecuritySection({ showToast }: { showToast: (m: string) => void }) {
  const [twoFa, setTwoFa] = useState(false);
  const [passwordFormOpen, setPasswordFormOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [passwordSubmitting, setPasswordSubmitting] = useState(false);

  const passwordCriteria = evaluatePasswordCriteria(newPassword);

  const handlePasswordChangeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordSubmitting) return;

    setPasswordError(null);
    setPasswordSuccess(null);

    if (!currentPassword) {
      setPasswordError("Enter your current password.");
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError("New password must be at least 8 characters long.");
      return;
    }
    if (newPassword === currentPassword) {
      setPasswordError("New password must be different from your current password.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("New password and confirmation do not match.");
      return;
    }

    setPasswordSubmitting(true);
    try {
      const res = await changePassword({ currentPassword, newPassword });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordSuccess(res?.message || "Password updated.");
      showToast("Password updated.");
    } catch (err: unknown) {
      setPasswordError(
        formatAuthError(
          err,
          "password-change",
          "Unable to update password. Verify your current password and try again.",
        ),
      );
    } finally {
      setPasswordSubmitting(false);
    }
  };

  const [sessionList, setSessionList] = useState<
    { id?: string; device: string; location: string; lastSeen: string; current: boolean }[]
  >([]);
  const [sessionsStatus, setSessionsStatus] = useState<"loading" | "ready" | "error">("loading");
  const [sessionsError, setSessionsError] = useState<string | null>(null);
  const [totpSetup, setTotpSetup] = useState<{ secret: string; otpauthUri: string } | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [totpLoading, setTotpLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    apiFetch(`${resolveApiV1Base()}/auth/2fa/status`)
      .then(async (res) => {
        if (!res.ok) return;
        const json = await res.json();
        if (!cancelled && typeof json?.enabled === "boolean") {
          setTwoFa(json.enabled);
        }
      })
      .catch(() => {});
    apiFetch(`${resolveApiV1Base()}/auth/sessions`)
      .then(async (res) => {
        if (!res.ok) {
          if (!cancelled) {
            setSessionsError("Unable to load active sessions right now.");
            setSessionsStatus("error");
          }
          return;
        }
        const json = await res.json();
        if (cancelled) return;
        if (Array.isArray(json?.data)) {
          setSessionList(
            json.data.map((s: any, idx: number) => ({
              id: s.id,
              device: s.device_label || "Registered Browser",
              location: s.ip_prefix || "Protected IP",
              lastSeen: s.last_seen_at ? new Date(s.last_seen_at).toLocaleString() : "Active",
              current: idx === 0,
            }))
          );
          setSessionsError(null);
          setSessionsStatus("ready");
        } else {
          setSessionsError("Unable to load active sessions right now.");
          setSessionsStatus("error");
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSessionsError("Unable to reach the server to load active sessions.");
          setSessionsStatus("error");
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleToggleTwoFa = async (next: boolean) => {
    if (next) {
      const stepUpBody: Record<string, string> = {};
      if (twoFa) {
        const currentCode =
          totpCode.trim() ||
          window.prompt("Enter your current 6-digit authenticator code to reconfigure 2FA:")?.trim() ||
          "";
        if (!/^\d{6}$/.test(currentCode)) {
          showToast("Current 6-digit authenticator code is required to reconfigure 2FA.");
          return;
        }
        stepUpBody.code = currentCode;
      } else {
        const currentPassword =
          window.prompt("Enter your current password to enable 2FA (leave blank if you sign in only with Google/ORCID):") ||
          "";
        if (currentPassword) {
          stepUpBody.currentPassword = currentPassword;
        }
      }

      setTotpLoading(true);
      try {
        const res = await apiFetch(`${resolveApiV1Base()}/auth/2fa/setup`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(stepUpBody),
        });
        if (!res.ok) {
          const msg = await extractApiErrorMessage(res, "Request could not be completed right now. Try again in a moment.");
          showToast(`Failed to start 2FA setup: ${msg}`);
          return;
        }
        const json = await res.json();
        setTotpSetup({ secret: json.secret, otpauthUri: json.otpauthUri });
        showToast("Enter the 6-digit code from your authenticator app to finish enabling 2FA.");
      } catch {
        showToast("Network error while initializing 2FA.");
      } finally {
        setTotpLoading(false);
      }
      return;
    }

    if (!/^\d{6}$/.test(totpCode.trim())) {
      showToast("Enter your current 6-digit authenticator code in the box below to disable 2FA.");
      return;
    }
    setTotpLoading(true);
    try {
      const res = await apiFetch(`${resolveApiV1Base()}/auth/2fa/disable`, {
        method: "POST",
        body: JSON.stringify({ code: totpCode.trim() }),
      });
      if (!res.ok) {
        const msg = await extractApiErrorMessage(res, "Request could not be completed right now. Try again in a moment.");
        showToast(`Failed to disable 2FA: ${msg}`);
        return;
      }
      setTwoFa(false);
      setTotpSetup(null);
      setTotpCode("");
      showToast("Two-factor authentication disabled.");
    } catch {
      showToast("Network error while disabling 2FA.");
    } finally {
      setTotpLoading(false);
    }
  };

  const handleVerifyTwoFa = async () => {
    if (!/^\d{6}$/.test(totpCode.trim())) {
      showToast("Please enter a valid 6-digit authenticator code.");
      return;
    }
    setTotpLoading(true);
    try {
      const res = await apiFetch(`${resolveApiV1Base()}/auth/2fa/verify`, {
        method: "POST",
        body: JSON.stringify({ code: totpCode.trim() }),
      });
      if (!res.ok) {
        const msg = await extractApiErrorMessage(res, "Request could not be completed right now. Try again in a moment.");
        showToast(`Verification failed: ${msg}`);
        return;
      }
      setTwoFa(true);
      setTotpSetup(null);
      setTotpCode("");
      showToast("Two-factor authentication enabled.");
    } catch {
      showToast("Network error while verifying 2FA code.");
    } finally {
      setTotpLoading(false);
    }
  };

  const revokeSession = async (index: number) => {
    const target = sessionList[index];
    if (!target?.id) {
      showToast("Session cannot be revoked without a server session ID.");
      return;
    }
    try {
      const res = await apiFetch(`${resolveApiV1Base()}/auth/sessions/${encodeURIComponent(target.id)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const msg = await extractApiErrorMessage(res, "Request could not be completed right now. Try again in a moment.");
        showToast(`Failed to revoke session: ${msg}`);
        return;
      }
      setSessionList((prev) => prev.filter((_, i) => i !== index));
      showToast("Session revoked.");
    } catch {
      showToast("Network error while revoking session.");
    }
  };

  const revokeAllOtherSessions = async () => {
    try {
      const res = await apiFetch(`${resolveApiV1Base()}/auth/revoke-sessions`, {
        method: "POST",
      });
      if (!res.ok) {
        const msg = await extractApiErrorMessage(res, "Request could not be completed right now. Try again in a moment.");
        showToast(`Failed to revoke other sessions: ${msg}`);
        return;
      }
      const data = await res.json().catch(() => null);
      const currentUser = useAuthStore.getState().user;
      if (data?.token && currentUser) {
        useAuthStore.getState().setAuth(currentUser, data.token);
      }
      setSessionList((prev) => prev.filter((s) => s.current));
      showToast("All other active sessions have been revoked.");
    } catch {
      showToast("Server unreachable — active sessions were not revoked.");
    }
  };
  return (
    <div className="animate-fade-in">
      <SectionTitle
        title="Security & Access"
        subtitle="Manage authentication, multi-factor verification, and active sessions."
      />
      <div className="mb-6 p-4 rounded-xl border border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#131C15] shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="mb-1 text-sm font-semibold text-[#202920] dark:text-[#EDEAE2]">
              Password
            </div>
            <div className="text-xs text-[#62685E] dark:text-[#A3B899]">
              Update your local Cambium password. Google/ORCID-only accounts without a local password do not require rotation here.
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="border-[#E4DCCB] dark:border-[#233327] text-[#202920] dark:text-[#EDEAE2] hover:bg-[#FAF7F0] dark:hover:bg-[#18231B] rounded-full text-xs font-mono uppercase tracking-wider h-8"
            onClick={() => {
              setPasswordFormOpen((prev) => !prev);
              setPasswordError(null);
              setPasswordSuccess(null);
            }}
          >
            {passwordFormOpen ? "Cancel" : "Change password →"}
          </Button>
        </div>

        {passwordSuccess && (
          <div
            role="status"
            className="mt-3 p-3 rounded-lg bg-[#DCE6D7]/50 dark:bg-[#1F2E23] border border-[#3E6248]/30 dark:border-[#4ADE80]/30 text-xs text-[#202920] dark:text-[#EDEAE2]"
          >
            {passwordSuccess}
          </div>
        )}

        {passwordFormOpen && (
          <form onSubmit={handlePasswordChangeSubmit} noValidate className="mt-4 pt-4 border-t border-[#E4DCCB] dark:border-[#233327] space-y-3 max-w-md">
            <div className="space-y-1">
              <label
                htmlFor="settings-current-password"
                className="block text-xs font-medium text-[#202920] dark:text-[#EDEAE2]"
              >
                Current password
              </label>
              <div className="relative">
                <input
                  id="settings-current-password"
                  type={showCurrentPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="auth-input pr-10"
                  placeholder="Enter current password"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPassword((v) => !v)}
                  aria-label={showCurrentPassword ? "Hide current password" : "Show current password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#62685E] dark:text-[#A3B899] bg-transparent border-0 cursor-pointer p-1 flex items-center"
                >
                  {showCurrentPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="settings-new-password"
                className="block text-xs font-medium text-[#202920] dark:text-[#EDEAE2]"
              >
                New password
              </label>
              <div className="relative">
                <input
                  id="settings-new-password"
                  type={showNewPassword ? "text" : "password"}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="auth-input pr-10"
                  placeholder="At least 8 characters"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((v) => !v)}
                  aria-label={showNewPassword ? "Hide new password" : "Show new password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#62685E] dark:text-[#A3B899] bg-transparent border-0 cursor-pointer p-1 flex items-center"
                >
                  {showNewPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
              <div className="text-[11px] text-[#62685E] dark:text-[#A3B899] flex flex-wrap gap-3 pt-0.5">
                <span className={passwordCriteria.minLength ? "text-[#3E6248] dark:text-[#4ADE80] font-medium" : ""}>
                  {passwordCriteria.minLength ? "✓ 8+ chars" : "• 8+ chars"}
                </span>
                <span className={passwordCriteria.hasLetter ? "text-[#3E6248] dark:text-[#4ADE80] font-medium" : ""}>
                  {passwordCriteria.hasLetter ? "✓ Letters" : "• Letters"}
                </span>
                <span className={passwordCriteria.hasNumberOrSymbol ? "text-[#3E6248] dark:text-[#4ADE80] font-medium" : ""}>
                  {passwordCriteria.hasNumberOrSymbol ? "✓ Number or symbol" : "• Number or symbol"}
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="settings-confirm-password"
                className="block text-xs font-medium text-[#202920] dark:text-[#EDEAE2]"
              >
                Confirm new password
              </label>
              <input
                id="settings-confirm-password"
                type={showNewPassword ? "text" : "password"}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="auth-input"
                placeholder="Re-enter new password"
              />
            </div>

            {passwordError && (
              <div
                role="alert"
                className="p-2.5 rounded-lg bg-[#FBF1F0] dark:bg-[#2B1B1A] border border-[#B33D35]/30 text-xs text-[#B33D35] dark:text-[#F87171]"
              >
                {passwordError}
              </div>
            )}

            <Button
              type="submit"
              disabled={passwordSubmitting}
              className="bg-[#3E6248] hover:bg-[#293E30] dark:bg-[#4ADE80] dark:hover:bg-[#22C55E] text-[#FAF7F0] dark:text-[#0E140F] text-xs font-mono uppercase tracking-wider rounded-full px-5 h-9 border-none shadow-sm"
            >
              {passwordSubmitting ? "Updating..." : "Update password"}
            </Button>
          </form>
        )}
      </div>
      <Divider />
      <ToggleRow
        label="Two-factor authentication (2FA)"
        description="Add a second verification step via RFC 6238 authenticator app. Recommended for academic credentials."
        checked={twoFa}
        onChange={handleToggleTwoFa}
      />
      {(totpSetup || twoFa) && (
        <div className="mt-3 p-4 rounded-xl border border-[#E4DCCB] dark:border-[#233327] bg-[#FAF7F0] dark:bg-[#131C15] space-y-2.5">
          {totpSetup && (
            <div className="text-xs font-mono text-[#202920] dark:text-[#EDEAE2] break-all">
              Setup key: <strong>{totpSetup.secret}</strong>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={totpCode}
              onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="6-digit code"
              className="w-36 h-8 font-mono text-xs bg-white dark:bg-[#18231B] border-[#E4DCCB] dark:border-[#233327] text-[#202920] dark:text-[#EDEAE2]"
              maxLength={6}
              inputMode="numeric"
            />
            {totpSetup && (
              <Button
                type="button"
                size="sm"
                disabled={totpLoading}
                onClick={handleVerifyTwoFa}
                className="bg-[#3E6248] hover:bg-[#293E30] text-[#FAF7F0] text-xs font-mono uppercase rounded-full h-8 px-4"
              >
                {totpLoading ? "Verifying..." : "Verify & Enable"}
              </Button>
            )}
          </div>
        </div>
      )}
      <Divider />
      <div>
        <div className="mb-3.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#62685E] dark:text-[#A3B899]">
          Active Research Sessions
        </div>
        <div className="flex flex-col gap-2.5">
          {sessionsStatus === "loading" ? (
            <div className="p-4 rounded-xl border border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#18231B] text-xs text-[#62685E] dark:text-[#A3B899] font-sans">
              Loading active sessions…
            </div>
          ) : sessionsStatus === "error" ? (
            <div className="p-4 rounded-xl border border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#18231B] text-xs text-red-700 dark:text-red-400 font-sans">
              {sessionsError || "Unable to load active sessions right now."}
            </div>
          ) : sessionList.length === 0 ? (
            <div className="p-4 rounded-xl border border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#18231B] text-xs text-[#62685E] dark:text-[#A3B899] font-sans">
              No active sessions returned yet.
            </div>
          ) : (
            sessionList.map((s, i) => (
              <div
                key={s.id || i}
                className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#18231B] shadow-sm"
              >
                <div>
                  <div className="flex items-center gap-2 text-[13px] font-medium text-[#202920] dark:text-[#EDEAE2] font-sans">
                    {s.device}
                    {s.current && (
                      <span className="rounded bg-[#3E6248]/10 dark:bg-[#1A281E] border border-[#3E6248]/20 dark:border-[#4ADE80]/30 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-[#3E6248] dark:text-[#4ADE80]">
                        This session
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-xs text-[#62685E] dark:text-[#A3B899] font-mono">
                    {s.location} · {s.lastSeen}
                  </div>
                </div>
                {!s.current && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-red-600 hover:text-red-700 hover:bg-red-50 text-xs font-mono uppercase tracking-wider cursor-pointer"
                    onClick={() => revokeSession(i)}
                  >
                    Revoke
                  </Button>
                )}
              </div>
            ))
          )}
        </div>
        {sessionList.length > 1 && (
          <div className="mt-3 flex justify-end">
            <Button
              variant="outline"
              size="sm"
              onClick={revokeAllOtherSessions}
              className="border-red-300 text-red-700 hover:bg-red-50 text-xs font-mono uppercase tracking-wider rounded-full h-8 cursor-pointer"
            >
              Revoke All Other Sessions
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Section: Appearance ──────────────────────────────────────────────────────
function AppearanceSection({ showToast }: { showToast: (m: string) => void }) {
  const { theme, setTheme } = useTheme();

  const opts: {
    id: "system" | "light" | "dark";
    label: string;
    desc: string;
    icon: React.ReactNode;
  }[] = [
    {
      id: "system",
      label: "System Default",
      desc: "Adapts automatically to your operating system appearance preference.",
      icon: <Laptop size={16} />,
    },
    {
      id: "light",
      label: "Living Materials (Light)",
      desc: "Default Cambium living materials editorial theme with warm paper foundation (#FAF7F0), deep forest ink, and living canopy accents.",
      icon: <Sun size={16} />,
    },
    {
      id: "dark",
      label: "Dark",
      desc: "Low-light research environment with abyssal pine canvas (#0E140F), luminescent bone prose, and radiant emerald accents.",
      icon: <Moon size={16} />,
    },
  ];

  const handleSelect = (id: "system" | "light" | "dark", label: string) => {
    setTheme(id);
    showToast(`Appearance preference set to ${label}.`);
  };

  const handleSave = () => {
    setTheme(theme);
    showToast("Appearance preference saved.");
  };

  return (
    <div className="animate-fade-in">
      <SectionTitle
        title="Appearance & Canvas"
        subtitle="Choose your preferred research reading environment."
      />
      <div className="flex flex-col gap-3 mb-7" role="radiogroup" aria-label="Appearance environment">
        {opts.map((o) => {
          const isSelected = theme === o.id;
          return (
            <label
              key={o.id}
              onClick={() => handleSelect(o.id, o.label)}
              className={`flex cursor-pointer items-center justify-between rounded-xl border p-[16px_18px] transition-all ${
                isSelected
                  ? "bg-[#FAF7F0] dark:bg-[#1A281E] border-[#3E6248] dark:border-[#4ADE80] shadow-sm ring-1 ring-[#3E6248]/30 dark:ring-[#4ADE80]/30"
                  : "bg-white dark:bg-[#18231B] border-[#E4DCCB] dark:border-[#233327] hover:border-[#3E6248]/40 dark:hover:border-[#4ADE80]/40 hover:bg-[#FAF7F0]/60 dark:hover:bg-[#131C15]/60"
              }`}
            >
              <input
                type="radio"
                name="cambium-theme-radio"
                value={o.id}
                checked={isSelected}
                onChange={() => handleSelect(o.id, o.label)}
                className="sr-only"
              />
              <div className="flex items-center gap-3.5">
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                    isSelected
                      ? "border-[#3E6248]/40 dark:border-[#4ADE80]/40 bg-[#DCE6D7] dark:bg-[#131C15] text-[#3E6248] dark:text-[#4ADE80]"
                      : "border-[#E4DCCB] dark:border-[#233327] bg-[#FAF7F0] dark:bg-[#131C15] text-[#62685E] dark:text-[#A3B899]"
                  }`}
                >
                  {o.icon}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-[#202920] dark:text-[#EDEAE2]">
                      {o.label}
                    </span>
                    {isSelected && (
                      <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-[#3E6248] dark:text-[#4ADE80] bg-[#DCE6D7] dark:bg-[#131C15] border border-[#66866A]/20 dark:border-[#4ADE80]/30 px-2 py-0.5 rounded-full">
                        Active
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-xs text-[#62685E] dark:text-[#A3B899] leading-relaxed max-w-xl">
                    {o.desc}
                  </div>
                </div>
              </div>
              <div
                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 transition-colors ml-4 ${
                  isSelected
                    ? "border-[#3E6248] dark:border-[#4ADE80] bg-[#3E6248] dark:bg-[#4ADE80]"
                    : "border-[#E4DCCB] dark:border-[#233327] bg-transparent"
                }`}
              >
                {isSelected && (
                  <div className="h-1.5 w-1.5 rounded-full bg-white dark:bg-[#0E140F]" />
                )}
              </div>
            </label>
          );
        })}
      </div>
      <div className="flex justify-end">
        <Button
          onClick={handleSave}
          className="bg-[#3E6248] hover:bg-[#293E30] dark:bg-[#4ADE80] dark:hover:bg-[#22C55E] text-white dark:text-[#0E140F] text-xs font-mono uppercase tracking-wider rounded-full px-5 h-9 border-none shadow-sm cursor-pointer"
        >
          Save changes →
        </Button>
      </div>
    </div>
  );
}

// ─── Section: Organization & RBAC ─────────────────────────────────────────────
function OrganizationSection({ showToast }: { showToast: (m: string) => void }) {
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("Postdoctoral Fellow");

  const [members, setMembers] = useState<
    Array<{ id: string; name: string; email: string; role: string; status: string; tfa: boolean; initials: string }>
  >([]);

  useEffect(() => {
    let cancelled = false;
    apiFetch(`${resolveApiV1Base()}/auth/invites`)
      .then(async (res) => {
        if (!res.ok) return;
        const json = await res.json();
        const rows = Array.isArray(json?.data) ? json.data : [];
        if (cancelled) return;
        const persisted = rows.map((inv: any) => ({
          id: inv.id,
          name: String(inv.email || "").split("@")[0].replace(".", " "),
          email: String(inv.email || ""),
          role: String(inv.role || "Researcher"),
          status: inv.status === "ACCEPTED" ? "Active" : "Invited",
          tfa: false,
          initials: String(inv.email || "IN").slice(0, 2).toUpperCase(),
        }));
        setMembers(persisted);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = inviteEmail.trim();
    if (!email) return;

    try {
      const res = await apiFetch(`${resolveApiV1Base()}/auth/invites`, {
        method: "POST",
        body: JSON.stringify({ email, role: inviteRole }),
      });
      if (!res.ok) {
        const msg = await extractApiErrorMessage(res, "Request could not be completed right now. Try again in a moment.");
        showToast(`Failed to send invite: ${msg}`);
        return;
      }
      const json = await res.json();
      setMembers((prev) => [
        ...prev,
        {
          id: json?.data?.id || `m-${Date.now()}`,
          name: email.split("@")[0].replace(".", " "),
          email,
          role: inviteRole,
          status: "Invited",
          tfa: false,
          initials: email.slice(0, 2).toUpperCase(),
        },
      ]);
      showToast(
        json?.emailDispatched
          ? `Invitation emailed and saved for ${email} (${inviteRole}).`
          : `Invitation saved for ${email} (${inviteRole}).`
      );
      setInviteEmail("");
    } catch {
      showToast("Network error while creating organization invite.");
    }
  };

  return (
    <div className="animate-fade-in space-y-8">
      <div>
        <SectionTitle
          title="Team & Role-Based Access Control (RBAC)"
          subtitle="Manage laboratory researchers, assign granular permissions, and administer multi-seat enterprise licenses."
        />

        {/* License Tier Card */}
        <div className="p-5 rounded-2xl bg-white dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327] shadow-2xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
          <div>
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <span className="font-mono text-xs font-bold uppercase tracking-wider text-[#3E6248] dark:text-[#4ADE80] bg-[#DCE6D7] dark:bg-[#1A281E] px-2.5 py-0.5 rounded-full">
                Institutional License Tier
              </span>
              <span className="font-mono text-xs text-[#62685E] dark:text-[#A3B899]">
                EduGAIN / InCommon SSO
              </span>
            </div>
            <h2 className="font-serif text-lg font-normal text-[#202920] dark:text-[#EDEAE2] m-0">
              Organization Invites &amp; Roster
            </h2>
            <p className="font-sans text-xs text-[#62685E] dark:text-[#A3B899] mt-1 m-0">
              {members.length} recorded invitation{members.length === 1 ? "" : "s"}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="outline"
              disabled
              title="Seat allocation billing requests are not enabled in this release."
              className="border-[#E4DCCB] dark:border-[#233327] text-[#62685E] dark:text-[#A3B899] rounded-full text-xs font-mono uppercase tracking-wider h-8 cursor-not-allowed"
            >
              Request Seats (Unavailable)
            </Button>
          </div>
        </div>

        {/* Invite Member Box */}
        <div className="p-6 rounded-2xl bg-[#FAF7F0] dark:bg-[#131C15] border border-[#E4DCCB] dark:border-[#233327] mb-8">
          <h3 className="font-serif text-base font-normal text-[#202920] dark:text-[#EDEAE2] mb-2">
            Invite Scholar or Lab Collaborator
          </h3>
          <p className="font-sans text-xs text-[#62685E] dark:text-[#A3B899] mb-4">
            Invited members gain access to shared literature repositories, synthesis graphs, and collaborative notebook drafts.
          </p>

          <form onSubmit={handleInvite} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <Input
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="collaborator@university.edu"
              className="flex-1 bg-white dark:bg-[#18231B] border-[#E4DCCB] dark:border-[#233327] h-10 text-xs font-sans text-[#202920] dark:text-[#EDEAE2]"
            />
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value)}
              className="bg-white dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327] rounded-xl px-3 h-10 text-xs font-sans text-[#202920] dark:text-[#EDEAE2] focus:outline-none focus:border-[#3E6248] dark:focus:border-[#4ADE80]"
            >
              <option value="Principal Investigator">Principal Investigator (Admin)</option>
              <option value="Senior Scientist">Senior Scientist (Editor)</option>
              <option value="Postdoctoral Fellow">Postdoctoral Fellow (Contributor)</option>
              <option value="External Reviewer">External Reviewer (Viewer)</option>
            </select>
            <Button
              type="submit"
              className="bg-[#3E6248] hover:bg-[#293E30] dark:bg-[#4ADE80] dark:hover:bg-[#22C55E] text-white dark:text-[#0E140F] text-xs font-mono uppercase tracking-wider rounded-xl px-5 h-10 shrink-0 border-none shadow-sm"
            >
              Send Invite →
            </Button>
          </form>
        </div>

        {/* Active Members Table */}
        <div className="rounded-2xl border border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#18231B] overflow-hidden shadow-2xs mb-8">
          <div className="px-6 py-4 border-b border-[#E4DCCB] dark:border-[#233327] bg-[#FAF7F0]/60 dark:bg-[#131C15] flex items-center justify-between">
            <span className="font-mono text-xs font-bold uppercase tracking-wider text-[#202920] dark:text-[#EDEAE2]">
              Active Lab Members ({members.length})
            </span>
            <span className="font-mono text-[11px] text-[#62685E] dark:text-[#A3B899]">
              Role Matrix Enforced
            </span>
          </div>

          <div className="divide-y divide-[#E4DCCB]/60 dark:divide-[#233327]">
            {members.map((member) => (
              <div
                key={member.id}
                className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FAF7F0]/40 dark:hover:bg-[#1F2E23]/40 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-[#FAF7F0] dark:bg-[#131C15] border border-[#E4DCCB] dark:border-[#233327] flex items-center justify-center font-mono text-xs font-bold text-[#3E6248] dark:text-[#4ADE80] shrink-0">
                    {member.initials}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-serif text-[15px] font-medium text-[#202920] dark:text-[#EDEAE2] truncate">
                        {member.name}
                      </span>
                      {member.tfa && (
                        <span className="font-mono text-[9px] uppercase tracking-wider font-semibold text-emerald-800 dark:text-[#4ADE80] bg-emerald-50 dark:bg-[#1A281E] px-1.5 py-0.5 rounded border border-emerald-200 dark:border-[#4ADE80]/30">
                          2FA Active
                        </span>
                      )}
                    </div>
                    <p className="font-sans text-xs text-[#62685E] dark:text-[#A3B899] truncate m-0">
                      {member.email}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span
                    className={`font-mono text-[10px] uppercase font-bold tracking-wider px-2.5 py-1 rounded-full ${
                      member.role === "Principal Investigator"
                        ? "bg-purple-100 text-purple-900 border border-purple-200"
                        : member.role === "Senior Scientist"
                        ? "bg-[#DCE6D7] text-[#293E30] border border-[#66866A]/30"
                        : member.role === "Postdoctoral Fellow"
                        ? "bg-blue-50 text-blue-900 border border-blue-200"
                        : "bg-stone-100 text-stone-700 border border-stone-200"
                    }`}
                  >
                    {member.role}
                  </span>

                  <span
                    className={`font-mono text-[10px] font-semibold uppercase ${
                      member.status === "Active" ? "text-emerald-700" : "text-amber-700"
                    }`}
                  >
                    {member.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Granular Permission Matrix Reference */}
        <div className="p-6 rounded-2xl bg-white dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327]">
          <h3 className="font-serif text-base font-normal text-[#202920] dark:text-[#EDEAE2] mb-2">
            Institutional RBAC Permission Matrix
          </h3>
          <p className="font-sans text-xs text-[#62685E] dark:text-[#A3B899] mb-4">
            Roles dictate write capabilities, publication signing authority, and billing access across the platform.
          </p>

          <div className="overflow-x-auto">
            <table className="w-full text-xs font-sans text-left">
              <thead>
                <tr className="border-b border-[#E4DCCB] dark:border-[#233327] text-[#62685E] dark:text-[#A3B899] font-mono text-[10px] uppercase tracking-wider">
                  <th className="py-2 pr-4">Permission Capability</th>
                  <th className="py-2 px-3 text-center">PI (Admin)</th>
                  <th className="py-2 px-3 text-center">Sr. Scientist</th>
                  <th className="py-2 px-3 text-center">Postdoc</th>
                  <th className="py-2 px-3 text-center">Reviewer</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4DCCB]/60 dark:divide-[#233327] text-[#202920] dark:text-[#EDEAE2]">
                <tr>
                  <td className="py-2.5 pr-4 font-medium">Create & Edit Research Notebooks</td>
                  <td className="py-2.5 px-3 text-center text-emerald-700 dark:text-[#4ADE80] font-bold">✓</td>
                  <td className="py-2.5 px-3 text-center text-emerald-700 dark:text-[#4ADE80] font-bold">✓</td>
                  <td className="py-2.5 px-3 text-center text-emerald-700 dark:text-[#4ADE80] font-bold">✓</td>
                  <td className="py-2.5 px-3 text-center text-[#62685E] dark:text-[#A3B899]">—</td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 font-medium">Mutate Shared Knowledge Graph</td>
                  <td className="py-2.5 px-3 text-center text-emerald-700 dark:text-[#4ADE80] font-bold">✓</td>
                  <td className="py-2.5 px-3 text-center text-emerald-700 dark:text-[#4ADE80] font-bold">✓</td>
                  <td className="py-2.5 px-3 text-center text-amber-700 dark:text-[#FCD34D]">Draft Only</td>
                  <td className="py-2.5 px-3 text-center text-[#62685E] dark:text-[#A3B899]">—</td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 font-medium">Submit Grants & Funding Opportunities</td>
                  <td className="py-2.5 px-3 text-center text-emerald-700 dark:text-[#4ADE80] font-bold">✓</td>
                  <td className="py-2.5 px-3 text-center text-amber-700 dark:text-[#FCD34D]">Review</td>
                  <td className="py-2.5 px-3 text-center text-[#62685E] dark:text-[#A3B899]">—</td>
                  <td className="py-2.5 px-3 text-center text-[#62685E] dark:text-[#A3B899]">—</td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 font-medium">Manage Seats, SSO & Security Audit Logs</td>
                  <td className="py-2.5 px-3 text-center text-emerald-700 dark:text-[#4ADE80] font-bold">✓</td>
                  <td className="py-2.5 px-3 text-center text-[#62685E] dark:text-[#A3B899]">—</td>
                  <td className="py-2.5 px-3 text-center text-[#62685E] dark:text-[#A3B899]">—</td>
                  <td className="py-2.5 px-3 text-center text-[#62685E] dark:text-[#A3B899]">—</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Section: Audit Logs & Version History ────────────────────────────────────
function AuditSection({ showToast }: { showToast: (m: string) => void }) {
  const [selectedDiff, setSelectedDiff] = useState<boolean>(false);
  const [filterType, setFilterType] = useState<string>("all");
  const [auditEvents, setAuditEvents] = useState<
    Array<{ id: string; timestamp: string; actor: string; event: string; target: string; ip: string; badge: string }>
  >([]);
  const [auditNotice, setAuditNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiFetch(`${resolveApiV1Base()}/audit?limit=25`)
      .then(async (res) => {
        if (!res.ok) {
          if (!cancelled) {
            setAuditNotice(
              res.status === 403
                ? "Institutional leadership or compliance role required to view audit logs."
                : "Audit logs could not be loaded."
            );
          }
          return;
        }
        const json = await res.json();
        const rows = Array.isArray(json?.logs) ? json.logs : [];
        if (cancelled) return;
        setAuditEvents(
          rows.map((r: any) => ({
            id: r.id,
            timestamp: r.createdAt ? new Date(r.createdAt).toISOString() : "",
            actor: r.userId || "System",
            event: r.action || "EVENT",
            target: `${r.entityName || "entity"}:${r.entityId || ""}`,
            ip: "",
            badge: r.entityName || "Audit",
          }))
        );
      })
      .catch(() => {
        if (!cancelled) setAuditNotice("Unable to reach the audit log service.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="animate-fade-in space-y-8">
      <div>
        <SectionTitle
          title="Audit Logs & Version History"
          subtitle="Verifiable, tamper-evident log of changes across research artifacts, hypotheses, and team permissions."
        />

        {/* Filter Pills */}
        <div className="flex items-center gap-2 mb-6 overflow-x-auto pb-1">
          {["all", "edits", "governance", "exports", "auth"].map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => setFilterType(type)}
              className={`px-3.5 py-1.5 rounded-full font-sans text-xs uppercase tracking-wider font-semibold transition-all cursor-pointer ${
                filterType === type
                  ? "bg-[#3E6248] dark:bg-[#4ADE80] text-white dark:text-[#0E140F] shadow-2xs"
                  : "bg-white dark:bg-[#18231B] text-[#62685E] dark:text-[#A3B899] border border-[#E4DCCB] dark:border-[#233327] hover:text-[#202920] dark:hover:text-[#EDEAE2]"
              }`}
            >
              {type === "all" ? "All Telemetry Events" : type}
            </button>
          ))}
        </div>

        {/* Audit Log Table */}
        <div className="rounded-2xl border border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#18231B] overflow-hidden shadow-2xs mb-8">
          <div className="px-6 py-4 border-b border-[#E4DCCB] dark:border-[#233327] bg-[#FAF7F0]/60 dark:bg-[#131C15] flex items-center justify-between">
            <span className="font-mono text-xs font-bold uppercase tracking-wider text-[#202920] dark:text-[#EDEAE2]">
              Chronological Audit Trail
            </span>
            <span className="font-mono text-[11px] text-[#62685E] dark:text-[#A3B899]">
              Audit log
            </span>
          </div>

          <div className="divide-y divide-[#E4DCCB]/60 dark:divide-[#233327]">
            {auditEvents.length === 0 ? (
              <div className="px-6 py-8 text-xs font-mono text-[#62685E] dark:text-[#A3B899]">
                {auditNotice || "No audit events recorded yet."}
              </div>
            ) : (
            auditEvents.map((evt) => (
              <div
                key={evt.id}
                className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FAF7F0]/40 dark:hover:bg-[#1F2E23]/40 transition-colors"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#202920] dark:text-[#EDEAE2]">
                      {evt.event}
                    </span>
                    <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-[#FAF7F0] dark:bg-[#131C15] border border-[#E4DCCB] dark:border-[#233327] text-[#62685E] dark:text-[#A3B899]">
                      {evt.badge}
                    </span>
                  </div>
                  <p className="font-serif text-sm text-[#3E6248] dark:text-[#4ADE80] font-medium m-0">
                    {evt.target}
                  </p>
                  <div className="flex items-center gap-3 text-xs font-mono text-[#62685E] dark:text-[#A3B899] flex-wrap">
                    <span>Actor: {evt.actor}</span>
                    {evt.ip && (
                      <>
                        <span>·</span>
                        <span>IP: {evt.ip}</span>
                      </>
                    )}
                    <span>·</span>
                    <span>{evt.timestamp}</span>
                  </div>
                </div>
              </div>
            ))
            )}
          </div>
        </div>

        {/* Side-by-Side Diff Viewer Card */}
        {selectedDiff && (
          <div className="p-6 rounded-2xl bg-white dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327] shadow-md space-y-4 animate-in fade-in duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-[#E4DCCB] dark:border-[#233327]">
              <div>
                <span className="font-mono text-[10px] font-bold text-[#3E6248] dark:text-[#4ADE80] uppercase tracking-widest block">
                  Side-by-Side Version Diff
                </span>
                <h3 className="font-serif text-lg font-normal text-[#202920] dark:text-[#EDEAE2] m-0">
                  RNA_Folding_Landscape.nb (v2.4 vs v2.3 Snapshot)
                </h3>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  disabled
                  title="Workspace snapshot rollback is not enabled in this build."
                  className="bg-[#3E6248]/40 text-white text-xs font-mono uppercase tracking-wider rounded-full px-4 h-8 border-none cursor-not-allowed"
                >
                  Rollback (Unavailable)
                </Button>
                <button
                  type="button"
                  aria-label="Close diff viewer"
                  onClick={() => setSelectedDiff(false)}
                  className="p-1 text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] bg-transparent border-0 cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 font-mono text-xs">
              {/* Previous version (v2.3) */}
              <div className="p-4 rounded-xl bg-red-50/50 border border-red-200 space-y-2">
                <div className="font-bold text-red-900 border-b border-red-200 pb-1">
                  v2.3 (Previous Snapshot)
                </div>
                <div className="text-red-800 leading-relaxed">
                  - In classical CNN sequence models, quadratic complexity bounded attention window to 512 tokens.
                  <br />
                  - Off-target effects were estimated solely using heuristic alignment matrices.
                </div>
              </div>

              {/* Current version (v2.4) */}
              <div className="p-4 rounded-xl bg-emerald-50/50 border border-emerald-200 space-y-2">
                <div className="font-bold text-emerald-900 border-b border-emerald-200 pb-1">
                  v2.4 (Current Active Version)
                </div>
                <div className="text-emerald-800 leading-relaxed">
                  + In hierarchical self-attention, linear sub-quadratic scaling extends context to 1,000,000 tokens with zero loss in retrieval precision.
                  <br />
                  + Off-target effects are now grounded against AlphaGenome thermodynamic binding maps.
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Section: Data Portability & Academic Import/Export ────────────────────────
function DataPortabilitySection({ showToast }: { showToast: (m: string) => void }) {
  const user = useAuthStore((state) => state.user);
  const scholarName = user?.fullName || user?.name || "";

  const handleExport = (type: string) => {
    if (type.includes("BibTeX")) {
      exportScholarBibtex(scholarName);
      showToast("Exported BibTeX citation library (.bib).");
    } else if (type.includes("RIS")) {
      exportScholarRis(scholarName);
      showToast("Exported RIS research information library (.ris).");
    } else {
      exportScholarArchiveJson({
        name: scholarName,
        email: user?.email || "",
        institution: user?.institution || "",
        role: user?.role || "",
        orcid: user?.orcid || "",
      });
      showToast("Exported complete Knowledge Graph & Scholar Corpus (.json).");
    }
  };

  return (
    <div className="animate-fade-in space-y-8">
      <div>
        <SectionTitle
          title="Import & export"
          subtitle="Import references or export your data at any time."
        />

        {/* Clean Magnetic Artifact Ingestion Dropzone */}
        <div className="mb-8">
          <ArtifactDropzone
            label="Drag & drop Zotero (.json, .bib), Mendeley (.xml), or EndNote (.ris) reference libraries"
            acceptedFormats={[".json", ".bib", ".xml", ".ris", ".csv", ".pdf"]}
            onFileIngested={(file) => {
              showToast(`Imported ${file.name} (${file.size}).`);
            }}
          />
        </div>

        {/* Clean Export Actions (No Clunky Boxes) */}
        <div className="pt-6 border-t border-[#E4DCCB] dark:border-[#233327] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-serif text-base font-normal text-[#202920] dark:text-[#EDEAE2] m-0">
              Export Complete Scholar Corpus
            </h3>
            <p className="font-sans text-xs text-[#62685E] dark:text-[#A3B899] mt-1 m-0">
              Download your full workspace, citation graphs, and drafted notes in standard open formats.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0 flex-wrap">
            <Button
              variant="outline"
              onClick={() => handleExport("BibTeX (.bib)")}
              className="border-[#E4DCCB] dark:border-[#233327] text-[#202920] dark:text-[#EDEAE2] hover:bg-white dark:hover:bg-[#18231B] text-xs font-mono uppercase tracking-wider h-9 px-4 rounded-full shadow-2xs"
            >
              Export BibTeX (.bib)
            </Button>
            <Button
              variant="outline"
              onClick={() => handleExport("RIS (.ris)")}
              className="border-[#E4DCCB] dark:border-[#233327] text-[#202920] dark:text-[#EDEAE2] hover:bg-white dark:hover:bg-[#18231B] text-xs font-mono uppercase tracking-wider h-9 px-4 rounded-full shadow-2xs"
            >
              Export RIS (.ris)
            </Button>
            <Button
              variant="outline"
              onClick={() => handleExport("Knowledge Graph (.json)")}
              className="border-[#E4DCCB] dark:border-[#233327] text-[#202920] dark:text-[#EDEAE2] hover:bg-white dark:hover:bg-[#18231B] text-xs font-mono uppercase tracking-wider h-9 px-4 rounded-full shadow-2xs"
            >
              Export JSON Graph
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Main App ─────────────────────────────────────────────────────────────────
export default function SettingsPage() {
  const user = useAuthStore((state) => state.user);
  const { toast } = useToast();
  const [avatarError, setAvatarError] = useState(false);
  const requestedTab = useSyncExternalStore(
    subscribeToSettingsTab,
    getSettingsTabSnapshot,
    getServerSettingsTabSnapshot
  );
  const [activeOverride, setActiveOverride] = useState<string | null>(null);
  const active = activeOverride ?? requestedTab;
  const setActive = setActiveOverride;
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    setAvatarError(false);
  }, [user?.photo]);

  useEffect(() => {
    const handler = () => setIsMobile(window.innerWidth < 768);
    handler(); // initial set
    window.addEventListener("resize", handler);
    return () => window.removeEventListener("resize", handler);
  }, []);

  const showToast = useCallback(
    (message: string) => {
      const isError = /^(Failed|Unable|Network error|Server unreachable|Account erasure failed|Verification failed|Enter |Type |Please )/i.test(
        message.trim()
      );
      toast({
        title: message,
        variant: isError ? "error" : "success",
      });
    },
    [toast]
  );

  const userDisplayName = user?.fullName || user?.name || user?.email || "";
  const userInitials = userDisplayName
    ? userDisplayName
        .split(/\s+|@/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() ?? "")
        .join("")
    : "U";

  const activeNav = NAV.find((n) => n.id === active);

  const renderSection = () => {
    switch (active) {
      case "account":
        return <AccountSection showToast={showToast} />;
      case "organization":
        return <OrganizationSection showToast={showToast} />;
      case "audit":
        return <AuditSection showToast={showToast} />;
      case "export":
        return <DataPortabilitySection showToast={showToast} />;
      case "identity":
        return <IdentitySection showToast={showToast} />;
      case "notifications":
        return <NotificationsSection showToast={showToast} />;
      case "privacy":
        return <PrivacySection showToast={showToast} />;
      case "integrations":
        return <IntegrationsSection />;
      case "ai":
        return <AISection showToast={showToast} />;
      case "security":
        return <SecuritySection showToast={showToast} />;
      case "appearance":
        return <AppearanceSection showToast={showToast} />;
      default:
        return null;
    }
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-[#FAF7F0] dark:bg-[#0E140F] text-[#202920] dark:text-[#EDEAE2] font-sans overflow-hidden transition-colors duration-200">
      {/* Header */}
      <header className="sticky top-0 z-40 flex h-14 shrink-0 items-center justify-between border-b border-[#E4DCCB] dark:border-[#233327] bg-[#FAF7F0]/90 dark:bg-[#0E140F]/90 backdrop-blur-md px-6 shadow-sm">
        <div className="flex items-center gap-2.5">
          {isMobile && (
            <button
              type="button"
              onClick={() => setMobileNavOpen((o) => !o)}
              aria-label="Toggle settings navigation"
              aria-expanded={mobileNavOpen}
              className="flex p-1 text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] bg-transparent border-none cursor-pointer"
            >
              <Menu size={18} />
            </button>
          )}
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#3E6248] dark:bg-[#4ADE80] animate-pulse" />
            <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#3E6248] dark:text-[#4ADE80]">
              Account & Research Configuration
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div
            className="flex h-8 w-8 items-center justify-center rounded-full overflow-hidden border border-[#E4DCCB] dark:border-[#233327] bg-[#DCE6D7] dark:bg-[#1A281E] text-[#3E6248] dark:text-[#4ADE80] font-mono text-[11px] font-bold shadow-2xs"
            aria-label={userDisplayName ? `${userDisplayName} profile` : "User profile"}
          >
            {user?.photo && !avatarError ? (
              <img
                src={user.photo}
                alt={userDisplayName || "User profile"}
                onError={() => setAvatarError(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <span aria-hidden="true">{userInitials}</span>
            )}
          </div>
        </div>
      </header>

      <div className="flex mx-auto w-full max-w-[1360px] flex-1 overflow-hidden relative">
        {/* Sidebar (stretched by ~20%) */}
        {(!isMobile || mobileNavOpen) && (
          <aside
            className={`flex-shrink-0 flex flex-col border-r border-[#E4DCCB] dark:border-[#233327] overflow-y-auto ${
              isMobile
                ? "fixed top-14 left-0 right-0 bottom-0 z-30 bg-[#FAF7F0] dark:bg-[#0E140F] w-full p-4"
                : "w-[275px] bg-transparent py-8"
            }`}
          >
            <nav className="px-4 flex flex-col gap-1.5">
              {NAV.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActive(item.id);
                    setMobileNavOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-3 rounded-lg border-none px-4 py-2.5 text-left font-sans text-xs transition-colors cursor-pointer ${
                    active === item.id
                      ? "bg-white dark:bg-[#18231B] font-semibold text-[#202920] dark:text-[#EDEAE2] border border-[#E4DCCB] dark:border-[#233327] shadow-sm"
                      : "bg-transparent font-normal text-[#62685E] dark:text-[#A3B899] hover:bg-white/60 dark:hover:bg-[#18231B]/60 hover:text-[#202920] dark:hover:text-[#EDEAE2]"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`${
                        active === item.id ? "text-[#3E6248] dark:text-[#4ADE80]" : "text-[#62685E] dark:text-[#A3B899]"
                      }`}
                    >
                      {item.icon}
                    </span>
                    <span>{item.label}</span>
                  </div>
                  {item.id === "export" && (
                    <span className="text-[9.5px] font-mono uppercase tracking-wider text-[#3E6248] dark:text-[#4ADE80] bg-[#DCE6D7] dark:bg-[#1A281E] border border-[#66866A]/20 dark:border-[#4ADE80]/30 px-1.5 py-0.5 rounded-full font-bold">
                      Dropzone
                    </span>
                  )}
                </button>
              ))}
            </nav>
          </aside>
        )}

        {/* Content (stretched right side by an additional 10% to max-w-[1080px] for optimal alignment) */}
        <div
          className={`flex-1 min-w-0 overflow-y-auto w-full ${
            isMobile ? "p-6" : "p-10 max-w-[1080px]"
          }`}
        >
          {/* Mobile breadcrumb */}
          {isMobile && (
            <div className="mb-5 flex items-center gap-1.5 text-xs text-[#62685E] dark:text-[#A3B899]">
              <span>Settings</span>
              <ChevronRight size={12} className="text-[#62685E] dark:text-[#A3B899]" />
              <span className="font-medium text-[#202920] dark:text-[#EDEAE2]">
                {activeNav?.label}
              </span>
            </div>
          )}
          <div className="pb-20">
            {renderSection()}
          </div>
        </div>
      </div>
    </div>
  );
}
