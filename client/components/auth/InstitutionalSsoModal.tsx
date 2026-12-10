"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  GraduationCap,
  Search,
  ShieldCheck,
  Building2,
  X,
  ArrowRight,
  Info,
} from "lucide-react";
import { useAuthStore } from "@/lib/store/useAuthStore";
import { samlMockAuthenticate } from "@/lib/api";
import { sanitizeInternalRedirect } from "@/lib/auth-redirect";
import { isInstitutionalSsoSandboxEnabled } from "@/lib/auth-helpers";
import { useToast } from "@/components/ui/toast";
import { useHydrated } from "@/lib/hooks/use-hydrated";

export interface InstitutionalSsoModalProps {
  isOpen: boolean;
  onClose: () => void;
  destination?: string;
}

const FEDERATED_DIRECTORY = [
  { id: "stanford", name: "Stanford University", domain: "stanford.edu", protocol: "InCommon / SAML 2.0" },
  { id: "mit", name: "Massachusetts Institute of Technology", domain: "mit.edu", protocol: "Touchstone / SAML 2.0" },
  { id: "oxford", name: "University of Oxford", domain: "ox.ac.uk", protocol: "EduGAIN / Shibboleth" },
  { id: "ethz", name: "ETH Zürich", domain: "ethz.ch", protocol: "SWITCHaai / SAML 2.0" },
  { id: "maxplanck", name: "Max Planck Society", domain: "mpg.de", protocol: "DFN-AAI / EduGAIN" },
];

export function InstitutionalSsoModal({
  isOpen,
  onClose,
  destination = "/dashboard",
}: InstitutionalSsoModalProps) {
  const router = useRouter();
  const setAuth = useAuthStore((state) => state.setAuth);
  const { toast } = useToast();
  const mounted = useHydrated();
  const sandboxEnabled = isInstitutionalSsoSandboxEnabled();

  const [query, setQuery] = useState("");
  const [selectedInst, setSelectedInst] = useState<(typeof FEDERATED_DIRECTORY)[0] | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [ssoError, setSsoError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !mounted) return null;

  const filtered = FEDERATED_DIRECTORY.filter(
    (inst) =>
      inst.name.toLowerCase().includes(query.toLowerCase()) ||
      inst.domain.toLowerCase().includes(query.toLowerCase()),
  );

  const handleSandboxSignIn = async () => {
    if (!selectedInst) return;
    setSsoError(null);
    setIsVerifying(true);

    try {
      const result = await samlMockAuthenticate({
        eppn: `sandbox.scholar@${selectedInst.domain}`,
        fullName: `${selectedInst.name} Sandbox User`,
        affiliation: "faculty",
      });

      if (!result?.token || !result?.user) {
        throw new Error("Institutional SSO sandbox endpoint did not issue a session token.");
      }

      setAuth(result.user, result.token);
      onClose();
      toast({
        title: "Sandbox SAML Session Active",
        description: `Signed in under test directory ${selectedInst.name}.`,
        variant: "success",
      });
      router.push(sanitizeInternalRedirect(destination, "/dashboard"));
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Unable to complete institutional SAML authentication.";
      setSsoError(msg);
    } finally {
      setIsVerifying(false);
    }
  };

  return createPortal(
    <div
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="sso-modal-title"
      className="fixed inset-0 w-screen h-screen z-[9999] flex items-center justify-center p-4 sm:p-6 bg-[#141A14]/75 dark:bg-[#070B08]/85 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-[#FAF7F0] dark:bg-[#131C15] border border-[#E4DCCB] dark:border-[#233327] rounded-2xl shadow-2xl overflow-hidden font-sans relative z-10"
      >
        <div className="px-6 py-5 border-b border-[#E4DCCB] dark:border-[#233327] bg-[#F2EBDD]/40 dark:bg-[#18231B]/50 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#DCE6D7] dark:bg-[#1F2E23] border border-[#E4DCCB] dark:border-[#233327] text-[#3E6248] dark:text-[#4ADE80] flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10.5px] font-mono uppercase tracking-wider text-[#3E6248] dark:text-[#4ADE80] font-semibold">
                Institutional SAML 2.0
              </span>
              <h2
                id="sso-modal-title"
                className="font-serif text-[18px] font-semibold text-[#202920] dark:text-[#EDEAE2] m-0 mt-0.5"
              >
                University Portal Access
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="w-8 h-8 rounded-lg border border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#18231B] text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {!sandboxEnabled ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-[#F2EBDD]/60 dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327] flex items-start gap-3">
                <Info className="w-4 h-4 text-[#3E6248] dark:text-[#4ADE80] shrink-0 mt-0.5" />
                <div className="space-y-1.5 text-[13px] leading-relaxed text-[#202920] dark:text-[#EDEAE2]">
                  <p className="font-semibold m-0">
                    University SSO requires tenant SAML metadata onboarding
                  </p>
                  <p className="text-[#62685E] dark:text-[#A3B899] m-0">
                    No external university Identity Provider is currently bound to this deployment (`SAML_IDP_CERT` / institution metadata pending). Use your institutional email with password sign-in or Google Workspace, or review federation setup details.
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <Link
                  href="/institution-sso"
                  onClick={onClose}
                  className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#18231B] text-[#202920] dark:text-[#EDEAE2] hover:border-[#3E6248] dark:hover:border-[#4ADE80] text-xs font-medium no-underline transition-colors"
                >
                  <span>Inspect SAML SP Gateway</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
                <button
                  type="button"
                  onClick={onClose}
                  className="py-2.5 px-4 rounded-xl bg-[#3E6248] hover:bg-[#293E30] dark:bg-[#4ADE80] dark:hover:bg-[#22C55E] text-[#FAF7F0] dark:text-[#0E140F] text-xs font-semibold cursor-pointer border-0 transition-colors"
                >
                  Continue with Email or Google
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="p-3 rounded-xl bg-[#FEF3C7]/60 dark:bg-[#78350F]/20 border border-[#D97706]/30 text-[12px] text-[#8A5A12] dark:text-[#FDE68A]">
                <strong>Sandbox IdP Enabled:</strong> Selecting an institution below signs in via the local test SAML assertion endpoint (`NEXT_PUBLIC_ENABLE_MOCK_SAML=true`).
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-[#85877B] dark:text-[#7E8B7B] absolute left-3 top-3 pointer-events-none" />
                <input
                  type="text"
                  autoFocus
                  placeholder="Filter sandbox directory by name or domain..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-2.5 bg-white dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327] rounded-lg text-[13px] text-[#202920] dark:text-[#EDEAE2] placeholder-[#85877B] outline-none focus:border-[#3E6248] dark:focus:border-[#4ADE80] transition-colors"
                />
              </div>

              <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1">
                {filtered.map((inst) => {
                  const active = selectedInst?.id === inst.id;
                  return (
                    <button
                      key={inst.id}
                      type="button"
                      onClick={() => {
                        setSelectedInst(inst);
                        setSsoError(null);
                      }}
                      className={`w-full flex items-center justify-between p-3 rounded-xl border text-left cursor-pointer transition-all ${
                        active
                          ? "border-[#3E6248] dark:border-[#4ADE80] bg-[#DCE6D7]/40 dark:bg-[#1F2E23]/60"
                          : "border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#18231B] hover:border-[#3E6248]"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Building2 className="w-4 h-4 text-[#3E6248] dark:text-[#4ADE80] shrink-0" />
                        <div className="min-w-0">
                          <div className="text-[13px] font-semibold text-[#202920] dark:text-[#EDEAE2] truncate">
                            {inst.name}
                          </div>
                          <div className="text-[11px] text-[#62685E] dark:text-[#A3B899] font-mono">
                            {inst.domain} · {inst.protocol}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {ssoError && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-[#FBF1F0] dark:bg-[#2B1B1A] border border-[#B33D35]/30 text-[12px] text-[#B33D35] dark:text-[#F87171]"
                >
                  {ssoError}
                </div>
              )}

              <button
                type="button"
                disabled={!selectedInst || isVerifying}
                onClick={handleSandboxSignIn}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-[#3E6248] hover:bg-[#293E30] dark:bg-[#4ADE80] dark:hover:bg-[#22C55E] text-[#FAF7F0] dark:text-[#0E140F] font-medium text-[13px] rounded-lg transition-colors cursor-pointer disabled:opacity-50 border-0"
              >
                <span>{isVerifying ? "Issuing Sandbox Session..." : "Continue with Sandbox SAML IdP"}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}

          <div className="pt-3 border-t border-[#E4DCCB] dark:border-[#233327] flex items-center justify-between text-[11px] text-[#62685E] dark:text-[#A3B899]">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#3E6248] dark:text-[#4ADE80]" />
              SP Metadata: /api/v1/auth/saml/metadata
            </span>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
