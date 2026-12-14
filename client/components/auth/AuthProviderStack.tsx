"use client";

import { GraduationCap } from "lucide-react";
import { GitHubIcon, GoogleIcon, OrcidIcon } from "@/components/auth/AuthIcons";
import type { AuthProviderKey } from "@/lib/auth-helpers";

interface AuthProviderStackProps {
  mode: "sign-in" | "sign-up";
  loading: boolean;
  googleConfigured: boolean;
  githubConfigured: boolean;
  lastUsedProvider: AuthProviderKey | null;
  onGoogleClick: () => void;
  onOrcidClick: () => void;
  onGitHubClick: () => void;
  onSsoClick: () => void;
}

function LastUsedBadge() {
  return (
    <span className="ml-auto inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-mono font-medium bg-[#DCE6D7] dark:bg-[#1F2E23] text-[#3E6248] dark:text-[#4ADE80] border border-[#3E6248]/25 dark:border-[#4ADE80]/25">
      Last used
    </span>
  );
}

export function AuthProviderStack({
  mode,
  loading,
  googleConfigured,
  githubConfigured,
  lastUsedProvider,
  onGoogleClick,
  onOrcidClick,
  onGitHubClick,
  onSsoClick,
}: AuthProviderStackProps) {
  const isSignIn = mode === "sign-in";

  return (
    <div className="flex flex-col gap-2">
      {/* Tier 1: Primary Full-Width Research & Developer Stack */}
      {googleConfigured && (
        <button
          type="button"
          onClick={onGoogleClick}
          disabled={loading}
          className="auth-oauth-btn"
          aria-label={isSignIn ? "Sign in with Google" : "Continue with Google"}
        >
          <GoogleIcon />
          <span>
            {loading
              ? "Connecting with Google…"
              : isSignIn
                ? "Sign in with Google"
                : "Continue with Google"}
          </span>
          {lastUsedProvider === "google" && <LastUsedBadge />}
        </button>
      )}

      <button
        type="button"
        onClick={onOrcidClick}
        disabled={loading}
        className="auth-oauth-btn hover:border-[#A6CE39] dark:hover:border-[#A6CE39]"
        aria-label={isSignIn ? "Continue with ORCID iD" : "Register with ORCID iD"}
      >
        <OrcidIcon />
        <span>{isSignIn ? "Continue with ORCID iD" : "Register with ORCID iD"}</span>
        {lastUsedProvider === "orcid" && <LastUsedBadge />}
      </button>

      {githubConfigured && (
        <button
          type="button"
          onClick={onGitHubClick}
          disabled={loading}
          className="auth-oauth-btn"
          aria-label={isSignIn ? "Continue with GitHub" : "Register with GitHub"}
        >
          <GitHubIcon />
          <span>{isSignIn ? "Continue with GitHub" : "Register with GitHub"}</span>
          {lastUsedProvider === "github" && <LastUsedBadge />}
        </button>
      )}

      {/* Tier 2: Compact Institutional Federation Bar */}
      <button
        type="button"
        onClick={onSsoClick}
        disabled={loading}
        className="auth-oauth-btn border-[#3E6248]/30 dark:border-[#4ADE80]/30 hover:border-[#3E6248] dark:hover:border-[#4ADE80] hover:bg-[#DCE6D7]/30 dark:hover:bg-[#1F2E23]/40 transition-all text-[#202920] dark:text-[#EDEAE2]"
        aria-label={
          isSignIn
            ? "Sign in with University Portal (SSO / SAML)"
            : "University Portal (EduGAIN / SAML)"
        }
      >
        <GraduationCap className="w-4 h-4 text-[#3E6248] dark:text-[#4ADE80]" />
        <span className="font-medium">
          {isSignIn
            ? "Sign in with University Portal (SSO / SAML)"
            : "University Portal (EduGAIN / SAML)"}
        </span>
        {lastUsedProvider === "sso" && <LastUsedBadge />}
      </button>
    </div>
  );
}
