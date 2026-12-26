"use client";

import React, { useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { PublicHeader } from "@/components/PublicHeader";
import Footer from "@/components/Footer";
import { useAuthStore } from "@/lib/store/useAuthStore";
import {
  Mail,
  Send,
  CheckCircle2,
  AlertCircle,
  ShieldAlert,
  ArrowRight,
  Sparkles,
  Building,
  HelpCircle,
  MessageSquare,
  Database,
  Briefcase,
} from "lucide-react";

const INQUIRY_TYPES = [
  "General inquiry",
  "Product feedback",
  "Data correction or source issue",
  "Partnership or institutional inquiry",
  "Careers or contribution",
  "Other",
];

function ContactContent() {
  const searchParams = useSearchParams();
  const preselectedType = searchParams.get("type");
  const user = useAuthStore((s) => s.user);

  const [fullNameInput, setFullNameInput] = useState<string | null>(null);
  const [emailInput, setEmailInput] = useState<string | null>(null);
  const [inquiryType, setInquiryType] = useState(
    preselectedType === "careers"
      ? "Careers or contribution"
      : preselectedType === "data"
      ? "Data correction or source issue"
      : "General inquiry"
  );
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [organizationInput, setOrganizationInput] = useState<string | null>(null);
  const fullName = fullNameInput ?? user?.fullName ?? "";
  const email = emailInput ?? user?.email ?? "";
  const organization = organizationInput ?? user?.institution ?? "";

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedMessageId, setSubmittedMessageId] = useState<string | null>(null);
  const [copiedDraft, setCopiedDraft] = useState(false);

  const getRecipientEmail = (type: string) => {
    switch (type) {
      case "Product feedback":
        return "feedback@cambium.research";
      case "Data correction or source issue":
        return "data@cambium.research";
      case "Partnership or institutional inquiry":
        return "partnerships@cambium.research";
      case "Careers or contribution":
        return "careers@cambium.research";
      default:
        return "hello@cambium.research";
    }
  };

  const buildDraftText = () =>
    [
      `To: ${getRecipientEmail(inquiryType)}`,
      `Subject: [${inquiryType}] ${subject}`,
      `From: ${fullName} <${email}>`,
      organization ? `Organization: ${organization}` : "",
      "",
      message,
    ]
      .filter(Boolean)
      .join("\n");

  const handleCopyDraft = async () => {
    try {
      await navigator.clipboard.writeText(buildDraftText());
      setCopiedDraft(true);
      setTimeout(() => setCopiedDraft(false), 2500);
    } catch {
      setCopiedDraft(false);
    }
  };

  const mailtoHref = `mailto:${getRecipientEmail(inquiryType)}?subject=${encodeURIComponent(
    `[${inquiryType}] ${subject}`
  )}&body=${encodeURIComponent(
    `Name: ${fullName}\nEmail: ${email}${organization ? `\nOrganization: ${organization}` : ""}\n\n${message}`
  )}`;

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!fullName.trim()) errs.fullName = "Full name is required";
    if (!email.trim()) {
      errs.email = "Email address is required";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errs.email = "Please enter a valid academic or professional email";
    }
    if (!subject.trim()) errs.subject = "Subject is required";
    if (!message.trim()) {
      errs.message = "Message cannot be empty";
    } else if (message.trim().length < 15) {
      errs.message = "Please provide at least 15 characters of detail";
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setIsSubmitting(true);
    const referenceId = `DRAFT-${Date.now().toString().slice(-6)}`;
    setSubmittedMessageId(referenceId);
    setCopiedDraft(false);
    setIsSubmitting(false);
  };

  const handleReset = () => {
    setFullNameInput(null);
    setEmailInput(null);
    setSubject("");
    setMessage("");
    setOrganizationInput(null);
    setSubmittedMessageId(null);
    setErrors({});
  };

  return (
    <div className="min-h-dvh bg-[#FAF7F0] dark:bg-[#0E140F] text-[#202920] dark:text-[#EDEAE2] selection:bg-[#3E6248]/20 selection:text-[#173F35] dark:selection:bg-[#4ADE80]/25 dark:selection:text-[#EDEAE2] transition-colors">
      <PublicHeader />

      <main id="main-content" tabIndex={-1} className="outline-none">
      {/* ─── SECTION 01: HERO ─── */}
      <section className="relative overflow-hidden pt-16 sm:pt-24 pb-16 border-b border-[#E4DCCB] dark:border-[#233327]">
        <div className="max-w-7xl mx-auto px-6 sm:px-10 relative z-10">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#DCE6D7]/60 dark:bg-[#1A281E] border border-[#66866A]/30 dark:border-[#4ADE80]/30 mb-6">
              <span className="w-1.5 h-1.5 rounded-full bg-[#3E6248] dark:bg-[#4ADE80] animate-pulse" aria-hidden="true" />
              <span className="font-mono text-xs uppercase tracking-widest text-[#3E6248] dark:text-[#4ADE80] font-semibold">
                Contact Cambium
              </span>
            </div>

            <h1 className="font-serif text-4xl sm:text-5xl lg:text-[56px] font-normal leading-[1.12] tracking-tight text-[#202920] dark:text-[#EDEAE2] mb-6">
              Let&apos;s talk <span className="italic text-[#3E6248] dark:text-[#4ADE80]">research</span>.
            </h1>

            <p className="font-serif text-lg sm:text-xl leading-relaxed text-[#62685E] dark:text-[#A3B899] mb-4">
              Questions, feedback, ideas, or a potential collaboration? We&apos;d like to hear from you.
            </p>

            <p className="font-serif text-base leading-relaxed text-[#62685E] dark:text-[#A3B899]">
              Cambium is being built to make research discovery more connected and useful. Your feedback can help us understand what researchers need, where discovery breaks down, and what we should build next.
            </p>
          </div>
        </div>
      </section>

      {/* ─── SECTION 02: CONTACT CATEGORIES ─── */}
      <section className="py-16 sm:py-20 border-b border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#131C15]">
        <div className="max-w-7xl mx-auto px-6 sm:px-10">
          <div className="max-w-2xl mb-12">
            <span className="font-mono text-xs uppercase tracking-widest text-[#3E6248] dark:text-[#4ADE80] font-semibold">
              Direct Channels
            </span>
            <h2 className="font-serif text-3xl sm:text-4xl font-normal text-[#202920] dark:text-[#EDEAE2] mt-2">
              How can we help?
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {/* 1. General inquiries */}
            <div className="p-6 rounded-2xl bg-[#FAF7F0] dark:bg-[#0E140F] border border-[#E4DCCB] dark:border-[#233327] flex flex-col justify-between hover:border-[#3E6248]/50 dark:hover:border-[#4ADE80]/50 transition-colors">
              <div>
                <div className="flex items-center gap-2 mb-3 text-[#3E6248] dark:text-[#4ADE80]">
                  <HelpCircle size={18} />
                  <span className="font-sans font-semibold text-sm text-[#202920] dark:text-[#EDEAE2]">General inquiries</span>
                </div>
                <p className="font-serif text-xs text-[#62685E] dark:text-[#A3B899] leading-relaxed mb-4">
                  Questions about Cambium, its features, availability, or direction.
                </p>
              </div>
              <div className="pt-3 border-t border-[#E4DCCB]/60 dark:border-[#233327]">
                <a
                  href="mailto:hello@cambium.research"
                  className="font-mono text-xs text-[#3E6248] dark:text-[#4ADE80] font-medium hover:underline flex items-center gap-1.5"
                >
                  <Mail size={12} />
                  <span>hello@cambium.research</span>
                </a>
              </div>
            </div>

            {/* 2. Product feedback */}
            <div className="p-6 rounded-2xl bg-[#FAF7F0] dark:bg-[#0E140F] border border-[#E4DCCB] dark:border-[#233327] flex flex-col justify-between hover:border-[#3E6248]/50 dark:hover:border-[#4ADE80]/50 transition-colors">
              <div>
                <div className="flex items-center gap-2 mb-3 text-[#3E6248] dark:text-[#4ADE80]">
                  <MessageSquare size={18} />
                  <span className="font-sans font-semibold text-sm text-[#202920] dark:text-[#EDEAE2]">Product feedback</span>
                </div>
                <p className="font-serif text-xs text-[#62685E] dark:text-[#A3B899] leading-relaxed mb-4">
                  Found something confusing, have an idea, or want to suggest a feature? Tell us what would make your research workflow better.
                </p>
              </div>
              <div className="pt-3 border-t border-[#E4DCCB]/60 dark:border-[#233327]">
                <a
                  href="mailto:feedback@cambium.research"
                  className="font-mono text-xs text-[#3E6248] dark:text-[#4ADE80] font-medium hover:underline flex items-center gap-1.5"
                >
                  <Mail size={12} />
                  <span>feedback@cambium.research</span>
                </a>
              </div>
            </div>

            {/* 3. Data corrections and source issues */}
            <div className="p-6 rounded-2xl bg-[#FAF7F0] dark:bg-[#0E140F] border border-[#E4DCCB] dark:border-[#233327] flex flex-col justify-between hover:border-[#3E6248]/50 dark:hover:border-[#4ADE80]/50 transition-colors">
              <div>
                <div className="flex items-center gap-2 mb-3 text-[#3E6248] dark:text-[#4ADE80]">
                  <Database size={18} />
                  <span className="font-sans font-semibold text-sm text-[#202920] dark:text-[#EDEAE2]">Data corrections & source issues</span>
                </div>
                <p className="font-serif text-xs text-[#62685E] dark:text-[#A3B899] leading-relaxed mb-4">
                  Found an incorrect opportunity, outdated deadline, broken link, or duplicate record? Please include URLs and a short explanation.
                </p>
              </div>
              <div className="pt-3 border-t border-[#E4DCCB]/60 dark:border-[#233327]">
                <a
                  href="mailto:data@cambium.research"
                  className="font-mono text-xs text-[#3E6248] dark:text-[#4ADE80] font-medium hover:underline flex items-center gap-1.5"
                >
                  <Mail size={12} />
                  <span>data@cambium.research</span>
                </a>
              </div>
            </div>

            {/* 4. Partnerships and institutions */}
            <div className="p-6 rounded-2xl bg-[#FAF7F0] dark:bg-[#0E140F] border border-[#E4DCCB] dark:border-[#233327] flex flex-col justify-between hover:border-[#3E6248]/50 dark:hover:border-[#4ADE80]/50 transition-colors">
              <div>
                <div className="flex items-center gap-2 mb-3 text-[#3E6248] dark:text-[#4ADE80]">
                  <Building size={18} />
                  <span className="font-sans font-semibold text-sm text-[#202920] dark:text-[#EDEAE2]">Partnerships & institutions</span>
                </div>
                <p className="font-serif text-xs text-[#62685E] dark:text-[#A3B899] leading-relaxed mb-4">
                  Interested in research collaboration, institutional use, data integrations, or exploring a partnership with Cambium?
                </p>
              </div>
              <div className="pt-3 border-t border-[#E4DCCB]/60 dark:border-[#233327]">
                <a
                  href="mailto:partnerships@cambium.research"
                  className="font-mono text-xs text-[#3E6248] dark:text-[#4ADE80] font-medium hover:underline flex items-center gap-1.5"
                >
                  <Mail size={12} />
                  <span>partnerships@cambium.research</span>
                </a>
              </div>
            </div>

            {/* 5. Careers and contributing */}
            <div className="p-6 rounded-2xl bg-[#FAF7F0] dark:bg-[#0E140F] border border-[#E4DCCB] dark:border-[#233327] flex flex-col justify-between hover:border-[#3E6248]/50 dark:hover:border-[#4ADE80]/50 transition-colors md:col-span-2 lg:col-span-2">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2 text-[#3E6248] dark:text-[#4ADE80]">
                    <Briefcase size={18} />
                    <span className="font-sans font-semibold text-sm text-[#202920] dark:text-[#EDEAE2]">Careers and contributing</span>
                  </div>
                  <Link
                    href="/careers"
                    className="font-mono text-[11px] text-[#3E6248] dark:text-[#4ADE80] hover:underline uppercase tracking-wider"
                  >
                    View Careers Page →
                  </Link>
                </div>
                <p className="font-serif text-xs text-[#62685E] dark:text-[#A3B899] leading-relaxed mb-4">
                  Interested in helping build Cambium or contributing your skills to the project? Explore our open contribution framework or write to us with a short introduction.
                </p>
              </div>
              <div className="pt-3 border-t border-[#E4DCCB]/60 dark:border-[#233327]">
                <a
                  href="mailto:careers@cambium.research"
                  className="font-mono text-xs text-[#3E6248] dark:text-[#4ADE80] font-medium hover:underline flex items-center gap-1.5"
                >
                  <Mail size={12} />
                  <span>careers@cambium.research</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── SECTION 03 & 04: MESSAGE FORM & PRIVACY NOTE ─── */}
      <section className="py-20 sm:py-28 border-b border-[#E4DCCB] dark:border-[#233327] bg-[#FAF7F0] dark:bg-[#0E140F]">
        <div className="max-w-5xl mx-auto px-6 sm:px-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
            {/* Left Guidance & Privacy Note */}
            <div className="lg:col-span-5 space-y-6">
              <div>
                <span className="font-mono text-xs uppercase tracking-widest text-[#3E6248] dark:text-[#4ADE80] font-semibold">
                  Send a Dispatch
                </span>
                <h2 className="font-serif text-3xl sm:text-4xl font-normal text-[#202920] dark:text-[#EDEAE2] mt-2 mb-4">
                  Send us a message.
                </h2>
                <p className="font-serif text-[16px] leading-relaxed text-[#62685E] dark:text-[#A3B899]">
                  We welcome thoughtful questions, constructive feedback, and ideas grounded in real research needs.
                </p>
              </div>

              {/* Section 04: A note before you write */}
              <div className="p-6 rounded-2xl bg-white dark:bg-[#131C15] border border-[#E4DCCB] dark:border-[#233327] shadow-2xs space-y-2">
                <div className="flex items-center gap-2 text-[#8A5A12] dark:text-[#FCD34D]">
                  <ShieldAlert size={18} />
                  <span className="font-sans font-semibold text-xs uppercase tracking-wider text-[#202920] dark:text-[#EDEAE2]">
                    A Note Before You Write
                  </span>
                </div>
                <p className="font-serif text-xs leading-relaxed text-[#62685E] dark:text-[#A3B899]">
                  Please do not include passwords, confidential unpublished research, sensitive personal information, or restricted documents unless we have explicitly established a suitable process for receiving them.
                </p>
              </div>

              {/* Research Protocol Badge */}
              <div className="p-4 rounded-xl bg-[#FAF7F0] dark:bg-[#131C15] border border-[#E4DCCB] dark:border-[#233327] text-[11px] font-mono text-[#62685E] dark:text-[#A3B899] space-y-1">
                <div>Cambium Research Desk</div>
                <div>Standard response window: within 24-48 business hours</div>
              </div>
            </div>

            {/* Right Interactive Form */}
            <div className="lg:col-span-7">
              <div className="bg-white dark:bg-[#131C15] rounded-2xl p-8 sm:p-10 border border-[#E4DCCB] dark:border-[#233327] shadow-sm">
                {submittedMessageId ? (
                  <div className="py-10 text-center space-y-5 animate-in fade-in duration-300">
                    <div className="w-14 h-14 rounded-full bg-[#DCE6D7] dark:bg-[#1A281E] text-[#3E6248] dark:text-[#4ADE80] flex items-center justify-center mx-auto">
                      <AlertCircle size={30} />
                    </div>
                    <div className="space-y-2">
                      <h3 className="font-serif text-2xl font-normal text-[#202920] dark:text-[#EDEAE2]">
                        Draft prepared locally — not yet sent.
                      </h3>
                      <p className="font-serif text-sm text-[#62685E] dark:text-[#A3B899] max-w-md mx-auto">
                        Direct backend contact submission is not connected in this release, so nothing was transmitted to Cambium servers. Send your draft ({submittedMessageId}) using your email client or copy it below.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                      <a
                        href={mailtoHref}
                        className="px-6 py-2.5 rounded-full text-xs font-mono uppercase tracking-wider bg-[#3E6248] dark:bg-[#4ADE80] hover:bg-[#293E30] dark:hover:bg-[#22C55E] text-[#FAF7F0] dark:text-[#0E140F] transition-colors inline-flex items-center gap-2 no-underline"
                      >
                        <Mail size={13} />
                        <span>Open in Email Client</span>
                      </a>
                      <button
                        type="button"
                        onClick={handleCopyDraft}
                        className="px-6 py-2.5 rounded-full text-xs font-mono uppercase tracking-wider text-[#202920] dark:text-[#EDEAE2] bg-white dark:bg-[#131C15] border border-[#E4DCCB] dark:border-[#233327] hover:bg-[#F2EBDD] dark:hover:bg-[#1F2E23] transition-colors cursor-pointer"
                      >
                        {copiedDraft ? "Copied Draft" : "Copy Draft"}
                      </button>
                      <button
                        type="button"
                        onClick={handleReset}
                        className="px-6 py-2.5 rounded-full text-xs font-mono uppercase tracking-wider text-[#3E6248] dark:text-[#4ADE80] bg-[#FAF7F0] dark:bg-[#0E140F] border border-[#E4DCCB] dark:border-[#233327] hover:bg-[#DCE6D7] dark:hover:bg-[#1F2E23] transition-colors cursor-pointer"
                      >
                        Edit Another Draft
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit} className="space-y-5" noValidate>
                    {/* Full Name */}
                    <div>
                      <label
                        htmlFor="contact-full-name"
                        className="block font-mono text-xs uppercase tracking-wider text-[#62685E] dark:text-[#A3B899] mb-2 font-semibold"
                      >
                        Full Name <span className="text-[#B33D35] dark:text-[#F87171]" aria-hidden="true">*</span>
                      </label>
                      <input
                        id="contact-full-name"
                        type="text"
                        required
                        aria-required="true"
                        aria-invalid={Boolean(errors.fullName)}
                        aria-describedby={errors.fullName ? "contact-full-name-error" : undefined}
                        value={fullName}
                        onChange={(e) => {
                          setFullNameInput(e.target.value);
                          if (errors.fullName) setErrors({ ...errors, fullName: "" });
                        }}
                        placeholder="e.g. Dr. Miriam Osei"
                        className={`w-full px-4 py-2.5 rounded-xl border text-sm font-sans bg-[#FAF7F0]/60 dark:bg-[#18231B] text-[#202920] dark:text-[#EDEAE2] placeholder-[#62685E] dark:placeholder-[#A3B899] transition-all ${
                          errors.fullName ? "border-[#B33D35] dark:border-[#F87171] bg-[#FBF1F0]/40 dark:bg-[#2B1B1A]" : "border-[#E4DCCB] dark:border-[#233327]"
                        }`}
                      />
                      {errors.fullName && (
                        <p id="contact-full-name-error" role="alert" className="text-xs text-[#B33D35] dark:text-[#F87171] mt-1 font-sans">
                          {errors.fullName}
                        </p>
                      )}
                    </div>

                    {/* Email Address */}
                    <div>
                      <label
                        htmlFor="contact-email"
                        className="block font-mono text-xs uppercase tracking-wider text-[#62685E] dark:text-[#A3B899] mb-2 font-semibold"
                      >
                        Email Address <span className="text-[#B33D35] dark:text-[#F87171]" aria-hidden="true">*</span>
                      </label>
                      <input
                        id="contact-email"
                        type="email"
                        required
                        aria-required="true"
                        aria-invalid={Boolean(errors.email)}
                        aria-describedby={errors.email ? "contact-email-error" : undefined}
                        value={email}
                        onChange={(e) => {
                          setEmailInput(e.target.value);
                          if (errors.email) setErrors({ ...errors, email: "" });
                        }}
                        placeholder="e.g. m.osei@princeton.edu"
                        className={`w-full px-4 py-2.5 rounded-xl border text-sm font-sans bg-[#FAF7F0]/60 dark:bg-[#18231B] text-[#202920] dark:text-[#EDEAE2] placeholder-[#62685E] dark:placeholder-[#A3B899] transition-all ${
                          errors.email ? "border-[#B33D35] dark:border-[#F87171] bg-[#FBF1F0]/40 dark:bg-[#2B1B1A]" : "border-[#E4DCCB] dark:border-[#233327]"
                        }`}
                      />
                      {errors.email && (
                        <p id="contact-email-error" role="alert" className="text-xs text-[#B33D35] dark:text-[#F87171] mt-1 font-sans">
                          {errors.email}
                        </p>
                      )}
                    </div>

                    {/* Inquiry Type */}
                    <div>
                      <label
                        htmlFor="contact-inquiry-type"
                        className="block font-mono text-xs uppercase tracking-wider text-[#62685E] dark:text-[#A3B899] mb-2 font-semibold"
                      >
                        Inquiry Type <span className="text-[#B33D35] dark:text-[#F87171]" aria-hidden="true">*</span>
                      </label>
                      <select
                        id="contact-inquiry-type"
                        required
                        aria-required="true"
                        value={inquiryType}
                        onChange={(e) => setInquiryType(e.target.value)}
                        className="w-full px-4 py-2.5 rounded-xl border border-[#E4DCCB] dark:border-[#233327] text-sm font-sans bg-[#FAF7F0]/60 dark:bg-[#18231B] text-[#202920] dark:text-[#EDEAE2]"
                      >
                        {INQUIRY_TYPES.map((type) => (
                          <option key={type} value={type}>
                            {type}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Website or Organization (Optional) */}
                    <div>
                      <label
                        htmlFor="contact-organization"
                        className="block font-mono text-xs uppercase tracking-wider text-[#62685E] dark:text-[#A3B899] mb-2"
                      >
                        Website or Organization <span className="text-xs text-[#62685E] dark:text-[#A3B899] normal-case">(optional)</span>
                      </label>
                      <input
                        id="contact-organization"
                        type="text"
                        value={organization}
                        onChange={(e) => setOrganizationInput(e.target.value)}
                        placeholder="e.g. Institute for Quantitative Biology"
                        className="w-full px-4 py-2.5 rounded-xl border border-[#E4DCCB] dark:border-[#233327] text-sm font-sans bg-[#FAF7F0]/60 dark:bg-[#18231B] text-[#202920] dark:text-[#EDEAE2] placeholder-[#62685E] dark:placeholder-[#A3B899]"
                      />
                    </div>

                    {/* Subject */}
                    <div>
                      <label
                        htmlFor="contact-subject"
                        className="block font-mono text-xs uppercase tracking-wider text-[#62685E] dark:text-[#A3B899] mb-2 font-semibold"
                      >
                        Subject <span className="text-[#B33D35] dark:text-[#F87171]" aria-hidden="true">*</span>
                      </label>
                      <input
                        id="contact-subject"
                        type="text"
                        required
                        aria-required="true"
                        aria-invalid={Boolean(errors.subject)}
                        aria-describedby={errors.subject ? "contact-subject-error" : undefined}
                        value={subject}
                        onChange={(e) => {
                          setSubject(e.target.value);
                          if (errors.subject) setErrors({ ...errors, subject: "" });
                        }}
                        placeholder="Brief summary of your inquiry"
                        className={`w-full px-4 py-2.5 rounded-xl border text-sm font-sans bg-[#FAF7F0]/60 dark:bg-[#18231B] text-[#202920] dark:text-[#EDEAE2] placeholder-[#62685E] dark:placeholder-[#A3B899] transition-all ${
                          errors.subject ? "border-[#B33D35] dark:border-[#F87171] bg-[#FBF1F0]/40 dark:bg-[#2B1B1A]" : "border-[#E4DCCB] dark:border-[#233327]"
                        }`}
                      />
                      {errors.subject && (
                        <p id="contact-subject-error" role="alert" className="text-xs text-[#B33D35] dark:text-[#F87171] mt-1 font-sans">
                          {errors.subject}
                        </p>
                      )}
                    </div>

                    {/* Message Body */}
                    <div>
                      <label
                        htmlFor="contact-message"
                        className="block font-mono text-xs uppercase tracking-wider text-[#62685E] dark:text-[#A3B899] mb-2 font-semibold"
                      >
                        Message <span className="text-[#B33D35] dark:text-[#F87171]" aria-hidden="true">*</span>
                      </label>
                      <textarea
                        id="contact-message"
                        rows={5}
                        required
                        aria-required="true"
                        aria-invalid={Boolean(errors.message)}
                        aria-describedby={errors.message ? "contact-message-error" : undefined}
                        value={message}
                        onChange={(e) => {
                          setMessage(e.target.value);
                          if (errors.message) setErrors({ ...errors, message: "" });
                        }}
                        placeholder="Please write your detailed feedback, inquiry, or correction..."
                        className={`w-full px-4 py-3 rounded-xl border text-sm font-sans bg-[#FAF7F0]/60 dark:bg-[#18231B] text-[#202920] dark:text-[#EDEAE2] placeholder-[#62685E] dark:placeholder-[#A3B899] transition-all resize-y ${
                          errors.message ? "border-[#B33D35] dark:border-[#F87171] bg-[#FBF1F0]/40 dark:bg-[#2B1B1A]" : "border-[#E4DCCB] dark:border-[#233327]"
                        }`}
                      />
                      {errors.message && (
                        <p id="contact-message-error" role="alert" className="text-xs text-[#B33D35] dark:text-[#F87171] mt-1 font-sans">
                          {errors.message}
                        </p>
                      )}
                    </div>

                    {/* Preview Notice */}
                    <div className="pt-2 text-xs font-serif text-[#62685E] dark:text-[#A3B899] leading-relaxed">
                      This form prepares a local email draft in your browser (it does not submit to a backend server). Use the direct email links above or open your draft in your email client. See our{" "}
                      <Link href="/privacy" className="text-[#3E6248] dark:text-[#4ADE80] underline font-medium">
                        Privacy Policy
                      </Link>
                      .
                    </div>

                    {/* Submit Button */}
                    <div className="pt-3">
                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="w-full bg-[#3E6248] dark:bg-[#4ADE80] hover:bg-[#293E30] dark:hover:bg-[#22C55E] text-[#FAF7F0] dark:text-[#0E140F] py-3.5 px-6 rounded-full font-sans text-xs font-semibold uppercase tracking-wider shadow-sm transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 border border-[#66866A]/30 dark:border-[#4ADE80]/30"
                      >
                        {isSubmitting ? (
                          <span>Preparing Draft...</span>
                        ) : (
                          <>
                            <span>Prepare Email Draft</span>
                            <Send size={13} aria-hidden="true" />
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── SECTION 05: STAY CONNECTED ─── */}
      <section className="py-20 sm:py-24 border-b border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#131C15] text-center">
        <div className="max-w-2xl mx-auto px-6 sm:px-10 space-y-4">
          <span className="font-mono text-xs uppercase tracking-widest text-[#3E6248] dark:text-[#4ADE80] font-semibold">
            The Living Platform
          </span>
          <h2 className="font-serif text-3xl sm:text-4xl font-normal text-[#202920] dark:text-[#EDEAE2]">
            Cambium is evolving.
          </h2>
          <p className="font-serif text-[17px] text-[#62685E] dark:text-[#A3B899] leading-relaxed">
            As the platform develops, we aim to share meaningful product updates, research-discovery improvements, and opportunities to participate.
          </p>
          <div className="pt-4">
            <Link
              href="/opportunities"
              className="bg-[#FAF7F0] dark:bg-[#0E140F] hover:bg-[#DCE6D7] dark:hover:bg-[#1F2E23] text-[#202920] dark:text-[#EDEAE2] px-7 py-3 rounded-full font-sans text-xs font-semibold uppercase tracking-wider border border-[#E4DCCB] dark:border-[#233327] transition-colors inline-flex items-center gap-2 no-underline"
            >
              <span>Explore CAMBIUM RESEARCH</span>
              <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      </section>

      </main>

      {/* ─── SECTION 06: FOOTER ─── */}
      <Footer />
    </div>
  );
}

export default function ContactPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#FAF7F0] dark:bg-[#0E140F]" />}>
      <ContactContent />
    </Suspense>
  );
}
