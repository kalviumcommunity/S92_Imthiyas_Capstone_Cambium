"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import CambiumLogo from "@/components/CambiumLogo";
import {
  Building2,
  ShieldCheck,
  Search,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Lock,
  Globe,
  ExternalLink,
} from "lucide-react";
import { isInstitutionalSsoSandboxEnabled } from "@/lib/auth-helpers";
import { samlMockAuthenticate } from "@/lib/api";
import { useAuthStore } from "@/lib/store/useAuthStore";
import { ThemeToggle } from "@/components/ui/theme-toggle";

interface RORInstitution {
  id: string;
  rorId: string;
  name: string;
  country: string;
  city: string;
  federation: "InCommon" | "EduGAIN" | "Haka" | "SWITCHaai";
  idpType: "Shibboleth 4.x" | "Okta SAML 2.0" | "Azure AD / Entra" | "PingFederate";
  verifiedDomains: string[];
}

const ROR_DATABASE: RORInstitution[] = [
  {
    id: "mit",
    rorId: "https://ror.org/0420bx112",
    name: "Massachusetts Institute of Technology (MIT)",
    country: "United States",
    city: "Cambridge, MA",
    federation: "InCommon",
    idpType: "Shibboleth 4.x",
    verifiedDomains: ["mit.edu", "csail.mit.edu"],
  },
  {
    id: "stanford",
    rorId: "https://ror.org/00f54p054",
    name: "Stanford University & Stanford Medicine",
    country: "United States",
    city: "Stanford, CA",
    federation: "InCommon",
    idpType: "Okta SAML 2.0",
    verifiedDomains: ["stanford.edu", "stanfordchildrens.org"],
  },
  {
    id: "broad",
    rorId: "https://ror.org/05b225h94",
    name: "Broad Institute of MIT and Harvard",
    country: "United States",
    city: "Cambridge, MA",
    federation: "InCommon",
    idpType: "Okta SAML 2.0",
    verifiedDomains: ["broadinstitute.org"],
  },
  {
    id: "maxplanck",
    rorId: "https://ror.org/0168r3w48",
    name: "Max Planck Society for the Advancement of Science",
    country: "Germany",
    city: "Munich",
    federation: "EduGAIN",
    idpType: "Shibboleth 4.x",
    verifiedDomains: ["mpg.de", "mpi-inf.mpg.de"],
  },
  {
    id: "oxford",
    rorId: "https://ror.org/052gg0110",
    name: "University of Oxford",
    country: "United Kingdom",
    city: "Oxford",
    federation: "EduGAIN",
    idpType: "Azure AD / Entra",
    verifiedDomains: ["ox.ac.uk"],
  },
  {
    id: "ethz",
    rorId: "https://ror.org/05a28rw58",
    name: "ETH Zurich (Swiss Federal Institute of Technology)",
    country: "Switzerland",
    city: "Zurich",
    federation: "SWITCHaai",
    idpType: "Shibboleth 4.x",
    verifiedDomains: ["ethz.ch"],
  },
  {
    id: "amet",
    rorId: "https://ror.org/03x92k741",
    name: "AMET University & Maritime Computational Center",
    country: "India",
    city: "Chennai",
    federation: "EduGAIN",
    idpType: "Okta SAML 2.0",
    verifiedDomains: ["ametuniv.ac.in"],
  },
];

export default function InstitutionalSsoPage() {
  const router = useRouter();
  const setAuth = useAuthStore((state) => state.setAuth);
  const sandboxEnabled = isInstitutionalSsoSandboxEnabled();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedInst, setSelectedInst] = useState<RORInstitution | null>(ROR_DATABASE[0]);
  const [academicEmail, setAcademicEmail] = useState("");
  const [isHandshaking, setIsHandshaking] = useState(false);
  const [ssoNotice, setSsoNotice] = useState<string | null>(null);

  const filteredInstitutions = useMemo(() => {
    if (!searchQuery.trim()) return ROR_DATABASE;
    const q = searchQuery.toLowerCase();
    return ROR_DATABASE.filter(
      (inst) =>
        inst.name.toLowerCase().includes(q) ||
        inst.city.toLowerCase().includes(q) ||
        inst.country.toLowerCase().includes(q) ||
        inst.verifiedDomains.some((d) => d.toLowerCase().includes(q))
    );
  }, [searchQuery]);

  const handleInitiateSso = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInst) return;

    if (!sandboxEnabled) {
      setSsoNotice(
        `Direct SAML redirection for ${selectedInst.name} (${selectedInst.federation}) requires your institution's SAML metadata XML and certificate (SAML_IDP_CERT) to be configured by a Cambium administrator. In the meantime, sign in using your institutional email or Google account.`,
      );
      return;
    }

    setSsoNotice(null);
    setIsHandshaking(true);
    try {
      const normalizedEmail = academicEmail.trim() || `sandbox.scholar@${selectedInst.verifiedDomains[0]}`;
      const result = await samlMockAuthenticate({
        eppn: normalizedEmail,
        fullName: `${selectedInst.name} Sandbox Researcher`,
        affiliation: "faculty",
      });
      if (!result?.token || !result?.user) {
        throw new Error("Sandbox IdP endpoint did not return a valid session token.");
      }
      setAuth(result.user, result.token);
      router.push("/dashboard");
    } catch (err: unknown) {
      setSsoNotice(
        err instanceof Error
          ? err.message
          : "Unable to complete sandbox SAML authentication.",
      );
    } finally {
      setIsHandshaking(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF7F0] dark:bg-[#0E140F] text-[#202920] dark:text-[#EDEAE2] font-sans selection:bg-[#3E6248]/20 selection:text-[#173F35] transition-colors">
      {/* Top Header */}
      <header className="border-b border-[#E4DCCB] dark:border-[#233327] bg-[#FAF7F0]/90 dark:bg-[#0E140F]/90 backdrop-blur-md sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <CambiumLogo size="sm" href="/" />
            <div className="h-5 w-px bg-[#E4DCCB] dark:bg-[#233327] hidden sm:block" />
            <span className="font-mono text-xs uppercase tracking-wider text-[#62685E] dark:text-[#A3B899] hidden sm:inline">
              Institutional Gateway (SAML 2.0 & ROR)
            </span>
          </div>

          <div className="flex items-center gap-3">
            <ThemeToggle variant="minimal" />
            <Link
              href="/sign-in"
              className="inline-flex items-center gap-1.5 font-mono text-xs text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] transition-colors no-underline"
            >
              <ArrowLeft size={13} className="text-[#3E6248] dark:text-[#4ADE80]" />
              <span>Individual Sign In</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main id="main-content" tabIndex={-1} className="max-w-5xl mx-auto px-6 py-12 sm:py-16 outline-none">
        {/* Page Heading */}
        <div className="max-w-2xl mb-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#DCE6D7]/60 dark:bg-[#1F2E23] border border-[#66866A]/30 dark:border-[#233327] mb-4">
            <ShieldCheck size={13} className="text-[#3E6248] dark:text-[#4ADE80]" />
            <span className="font-mono text-xs uppercase tracking-widest text-[#3E6248] dark:text-[#4ADE80] font-semibold">
              Research Organization Registry // Single Sign-On
            </span>
          </div>
          <h1 className="font-serif text-3xl sm:text-5xl font-normal text-[#202920] dark:text-[#EDEAE2] tracking-tight mb-3">
            Institutional Access & <br />
            <span className="italic text-[#3E6248] dark:text-[#4ADE80]">Federated Identity</span>
          </h1>
          <p className="font-serif text-base sm:text-lg text-[#62685E] dark:text-[#A3B899] leading-relaxed">
            Connect via your university, hospital laboratory, or research foundation identity provider using SAML 2.0 through InCommon, EduGAIN, and ROR registry metadata.
          </p>
        </div>

        {/* Two-Column Selector Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: ROR Search and Directory (7 cols) */}
          <div className="lg:col-span-7 space-y-4">
            <div className="p-5 rounded-2xl bg-white dark:bg-[#131C15] border border-[#E4DCCB] dark:border-[#233327] shadow-2xs">
              <label htmlFor="ror-search-input" className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#62685E] dark:text-[#A3B899] block mb-2">
                1. Search Institutional Registry (ROR Typeahead)
              </label>
              <div className="relative">
                <Search size={16} aria-hidden="true" className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#62685E] dark:text-[#A3B899]" />
                <input
                  id="ror-search-input"
                  type="text"
                  aria-label="Search institutional registry"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Type university, hospital, or institute name..."
                  className="w-full h-11 pl-10 pr-4 rounded-xl bg-[#FAF7F0] dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327] text-xs font-sans text-[#202920] dark:text-[#EDEAE2] focus-visible:border-[#3E6248] dark:focus-visible:border-[#4ADE80] transition-all placeholder:text-[#62685E] dark:placeholder:text-[#A3B899]"
                />
              </div>
            </div>

            {/* Institutions List */}
            <div
              role="region"
              aria-label="Matching institutions"
              tabIndex={0}
              className="space-y-2 max-h-[360px] overflow-y-auto pr-1"
            >
              {filteredInstitutions.map((inst) => {
                const isSelected = selectedInst?.id === inst.id;
                return (
                  <button
                    key={inst.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedInst(inst)}
                    className={`w-full text-left p-4 rounded-xl border transition-all cursor-pointer ${
                      isSelected
                        ? "bg-[#DCE6D7]/40 dark:bg-[#1F2E23]/60 border-[#3E6248] dark:border-[#4ADE80] shadow-xs"
                        : "bg-white dark:bg-[#131C15] border-[#E4DCCB] dark:border-[#233327] hover:border-[#3E6248]/40 dark:hover:border-[#4ADE80]/40 hover:bg-[#FAF7F0] dark:hover:bg-[#18231B]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border ${
                            isSelected
                              ? "bg-[#3E6248] dark:bg-[#4ADE80] text-[#FAF7F0] dark:text-[#0E140F] border-[#3E6248] dark:border-[#4ADE80]"
                              : "bg-[#FAF7F0] dark:bg-[#18231B] text-[#3E6248] dark:text-[#4ADE80] border-[#E4DCCB] dark:border-[#233327]"
                          }`}
                        >
                          <Building2 size={16} aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <span className="block font-serif text-sm font-medium text-[#202920] dark:text-[#EDEAE2] m-0 truncate">
                            {inst.name}
                          </span>
                          <div className="flex items-center gap-2 mt-1">
                            <span className="font-mono text-[10px] text-[#62685E] dark:text-[#A3B899]">
                              {inst.city}, {inst.country}
                            </span>
                            <span className="text-[#62685E] dark:text-[#A3B899] text-[10px]" aria-hidden="true">·</span>
                            <span className="font-mono text-[10px] text-[#3E6248] dark:text-[#4ADE80]">
                              {inst.federation}
                            </span>
                          </div>
                        </div>
                      </div>

                      {isSelected && (
                        <CheckCircle2 size={16} aria-hidden="true" className="text-[#3E6248] dark:text-[#4ADE80] shrink-0 mt-0.5" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Column: SAML Handshake Gateway Card (5 cols) */}
          <div className="lg:col-span-5">
            <div className="p-6 rounded-3xl bg-white dark:bg-[#131C15] border border-[#E4DCCB] dark:border-[#233327] shadow-sm space-y-6">
              <div className="border-b border-[#E4DCCB] dark:border-[#233327] pb-4">
                <span className="font-mono text-[10.5px] uppercase tracking-wider font-bold text-[#3E6248] dark:text-[#4ADE80] block mb-1">
                  2. Federated Identity Dispatch
                </span>
                <h2 className="font-serif text-lg font-normal text-[#202920] dark:text-[#EDEAE2] m-0">
                  {selectedInst ? selectedInst.name : "Select an institution"}
                </h2>
              </div>

              {selectedInst && (
                <div className="space-y-4">
                  {/* Registry Provenance Tag */}
                  <div className="p-3.5 rounded-xl bg-[#FAF7F0] dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327] space-y-2 text-xs">
                    <div className="flex items-center justify-between text-[#62685E] dark:text-[#A3B899]">
                      <span className="font-mono text-[10.5px] uppercase">ROR Identifier:</span>
                      <a
                        href={selectedInst.rorId}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-mono text-[10.5px] text-[#3E6248] dark:text-[#4ADE80] hover:underline flex items-center gap-1 no-underline"
                      >
                        <span>{selectedInst.rorId.replace("https://", "")}</span>
                        <span className="sr-only"> (opens in a new tab)</span>
                        <ExternalLink size={10} aria-hidden="true" />
                      </a>
                    </div>
                    <div className="flex items-center justify-between text-[#62685E] dark:text-[#A3B899]">
                      <span className="font-mono text-[10.5px] uppercase">Identity Provider:</span>
                      <span className="font-mono text-[10.5px] font-semibold text-[#202920] dark:text-[#EDEAE2]">
                        {selectedInst.idpType}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[#62685E] dark:text-[#A3B899]">
                      <span className="font-mono text-[10.5px] uppercase">Trust Federation:</span>
                      <span className="font-mono text-[10.5px] text-[#3E6248] dark:text-[#4ADE80] bg-[#DCE6D7] dark:bg-[#1F2E23] px-2 py-0.5 rounded">
                        {selectedInst.federation}
                      </span>
                    </div>
                  </div>

                  <form onSubmit={handleInitiateSso} className="space-y-4 pt-2">
                    <div className="space-y-1.5">
                      <label htmlFor="sso-academic-email" className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-[#62685E] dark:text-[#A3B899]">
                        Institutional Email Address
                      </label>
                      <input
                        id="sso-academic-email"
                        type="email"
                        required
                        aria-required="true"
                        aria-label="Institutional email address"
                        value={academicEmail}
                        onChange={(e) => setAcademicEmail(e.target.value)}
                        placeholder={`scholar@${selectedInst.verifiedDomains[0]}`}
                        className="w-full h-11 px-3.5 rounded-xl bg-[#FAF7F0] dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327] text-xs font-sans text-[#202920] dark:text-[#EDEAE2] focus-visible:border-[#3E6248] dark:focus-visible:border-[#4ADE80] transition-all placeholder:text-[#62685E] dark:placeholder:text-[#A3B899]"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={isHandshaking}
                      className="w-full h-12 rounded-full bg-[#3E6248] hover:bg-[#293E30] dark:bg-[#4ADE80] dark:hover:bg-[#22C55E] text-[#FAF7F0] dark:text-[#0E140F] font-sans text-xs font-semibold uppercase tracking-wider transition-all duration-200 border border-[#66866A]/30 shadow-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed"
                    >
                      {isHandshaking ? (
                        <span>Connecting SAML 2.0...</span>
                      ) : (
                        <>
                          <span>
                            {sandboxEnabled
                              ? `Authenticate via ${selectedInst.federation} Sandbox`
                              : `Check ${selectedInst.federation} SAML Status`}
                          </span>
                          <ArrowRight size={14} />
                        </>
                      )}
                    </button>
                  </form>

                  {ssoNotice && (
                    <div
                      role="status"
                      className="p-3.5 rounded-xl bg-[#F2EBDD] dark:bg-[#18231B] text-[#202920] dark:text-[#EDEAE2] text-xs leading-relaxed border border-[#E4DCCB] dark:border-[#233327]"
                    >
                      {ssoNotice}
                    </div>
                  )}

                  <div className="pt-2 border-t border-[#E4DCCB] dark:border-[#233327] text-center">
                    <p className="text-[11px] font-mono text-[#62685E] dark:text-[#A3B899] m-0">
                      SP Metadata XML: /api/v1/auth/saml/metadata
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
