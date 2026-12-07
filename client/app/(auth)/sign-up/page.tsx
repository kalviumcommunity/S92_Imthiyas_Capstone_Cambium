"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useGoogleLogin } from "@react-oauth/google";
import { GraduationCap } from "lucide-react";
import { GoogleIcon, OrcidIcon, ShieldIcon } from "@/components/auth/AuthIcons";
import { OrcidLoginModal } from "@/components/auth/OrcidLoginModal";
import { InstitutionalSsoModal } from "@/components/auth/InstitutionalSsoModal";
import { useAuthStore } from "@/lib/store/useAuthStore";
import { sanitizeInternalRedirect } from "@/lib/auth-redirect";
import {
  googleAuthenticate,
  registerUser,
  sanitizeUsernameFromEmail,
  warmUpBackend,
} from "@/lib/api";
import { isAbortOrTimeoutError } from "@/lib/http-client";

function EyeIcon({ open }: { open: boolean }) {
  return open ? (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  ) : (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
      <line x1="1" y1="1" x2="23" y2="23" />
    </svg>
  );
}

export default function SignUpPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const destination = sanitizeInternalRedirect(
    searchParams?.get("redirect") || searchParams?.get("returnTo"),
    "/welcome",
  );
  const setAuth = useAuthStore((state) => state.setAuth);
  const [showPassword, setShowPassword] = useState(false);
  const [showOrcidModal, setShowOrcidModal] = useState(false);
  const [showSsoModal, setShowSsoModal] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    warmUpBackend();
  }, []);

  const formatAuthError = (err: any, fallback: string) => {
    if (isAbortOrTimeoutError(err)) {
      return "Registration server took too long to respond (waking from sleep). Please try again.";
    }
    const msg = err?.response?.data?.message || err?.message;
    if (!msg || msg === "Failed to fetch" || String(msg).includes("Failed to fetch")) {
      return "Unable to reach the Cambium registration service. Check your connection and retry.";
    }
    return Array.isArray(msg) ? msg.join(" · ") : String(msg);
  };

  const loginWithGoogle = useGoogleLogin({
    onSuccess: async (tokenResponse) => {
      try {
        setError(null);
        setLoading(true);

        // Fetch verified userinfo from Google OAuth2 endpoint
        let gUser: any = null;
        try {
          const gRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
            headers: { Authorization: `Bearer ${tokenResponse.access_token}` },
          });
          if (gRes.ok) {
            gUser = await gRes.json();
          }
        } catch {
          // Backend will verify access_token directly against Google userinfo
        }

        const realEmail = gUser?.email;
        const realName =
          gUser?.name ||
          gUser?.given_name ||
          (gUser?.email ? gUser.email.split("@")[0] : undefined);
        const realPhoto = gUser?.picture;
        const googleId = gUser?.sub;

        const data = await googleAuthenticate({
          access_token: tokenResponse.access_token,
          email: realEmail,
          fullName: realName,
          name: realName,
          picture: realPhoto,
          googleId,
        });
        if (data?.success && data?.token && data?.user) {
          setAuth(data.user, data.token);
          router.push(destination);
          return;
        }
        setError("Google registration succeeded, but the server did not issue a valid session token.");
      } catch (err: any) {
        setError(
          formatAuthError(
            err,
            "Unable to verify your Google account with the registration service. Please try again.",
          ),
        );
      } finally {
        setLoading(false);
      }
    },
    onError: () => {
      setLoading(false);
      setError("Google authentication was cancelled or could not be completed.");
    },
    onNonOAuthError: () => {
      setLoading(false);
      setError("Google sign-up popup was closed or blocked by your browser.");
    },
  });

  const handleGoogleClick = () => {
    setError(null);
    setLoading(true);
    try {
      loginWithGoogle();
    } catch {
      setLoading(false);
      setError("Could not initialize Google authentication service.");
    }
  };

  const handleOrcidClick = () => {
    setShowOrcidModal(true);
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setError("Please fill in all fields.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const normalizedUsername = sanitizeUsernameFromEmail(email);
      const data = await registerUser({
        username: normalizedUsername,
        email: email.trim(),
        password,
        fullName: normalizedUsername,
      });
      if (data.token && data.user) {
        setAuth(data.user, data.token);
        router.push("/welcome");
      }
    } catch (err: any) {
      setError(formatAuthError(err, "Registration failed. Please try again."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 font-sans">
      {/* Institutional Auth Required Notice */}
      {searchParams?.get("notice") === "auth_required" && (
        <div className="p-3.5 rounded-xl border border-[#D97706]/40 bg-[#FEF3C7]/60 dark:bg-[#78350F]/20 text-[#8A5A12] dark:text-[#FDE68A] text-xs flex items-center gap-2.5 shadow-2xs">
          <div className="w-5 h-5 rounded-full bg-[#D97706]/20 flex items-center justify-center flex-shrink-0 text-[11px]">
            🔒
          </div>
          <span>
            <strong>Institutional Authentication Required:</strong> Create your scholar identity to access Cambium research workspaces.
          </span>
        </div>
      )}

      {/* Heading */}
      <div className="flex flex-col gap-1.5">
        <h1 className="font-serif text-[32px] font-normal leading-[1.14] tracking-[-0.02em] text-[#202920] dark:text-[#EDEAE2] m-0">
          Create your Cambium account
        </h1>
        <p className="text-[14px] text-[#62685E] dark:text-[#A3B899] font-sans m-0">
          Your verified research identity starts here.
        </p>
      </div>

      {/* OAuth Buttons */}
      <div className="flex flex-col gap-2">
        {/* Google */}
        <button
          type="button"
          onClick={handleGoogleClick}
          disabled={loading}
          className="auth-oauth-btn"
          aria-label="Sign up with Google"
        >
          <GoogleIcon />
          <span>{loading ? "Connecting with Google…" : "Sign up with Google"}</span>
        </button>

        {/* ORCID */}
        <button
          type="button"
          onClick={handleOrcidClick}
          className="auth-oauth-btn hover:border-[#A6CE39] dark:hover:border-[#A6CE39]"
          aria-label="Continue with ORCID"
        >
          <OrcidIcon />
          <span>Register with ORCID iD</span>
        </button>

        {/* Institutional SSO */}
        <button
          type="button"
          onClick={() => setShowSsoModal(true)}
          className="auth-oauth-btn border-[#3E6248]/30 dark:border-[#4ADE80]/30 hover:border-[#3E6248] dark:hover:border-[#4ADE80] hover:bg-[#DCE6D7]/30 dark:hover:bg-[#1F2E23]/40 transition-all text-[#202920] dark:text-[#EDEAE2]"
          aria-label="Sign up with University SSO"
        >
          <GraduationCap className="w-4 h-4 text-[#3E6248] dark:text-[#4ADE80]" />
          <span className="font-medium">University Portal (EduGAIN / SAML)</span>
        </button>
      </div>

      {/* Error message */}
      {error && (
        <div className="text-[13px] font-sans text-[#B33D35] dark:text-[#F87171] text-center m-0 p-3 bg-[#FBF1F0] dark:bg-[#2B1B1A] rounded-lg border border-[#B33D35]/30">
          {error}
        </div>
      )}

      {/* Divider */}
      <div className="relative flex items-center gap-3 my-0.5">
        <div className="flex-1 h-px bg-[#E4DCCB] dark:bg-[#233327]" />
        <span className="text-[12px] font-sans text-[#85877B] dark:text-[#7E8B7B] bg-[#FAF7F0] dark:bg-[#0E140F] px-3 shrink-0">
          or continue with email
        </span>
        <div className="flex-1 h-px bg-[#E4DCCB] dark:bg-[#233327]" />
      </div>

      {/* Email / Password Form */}
      <form
        onSubmit={handleEmailSubmit}
        noValidate
        className="flex flex-col gap-3"
      >
        {/* Email field */}
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="sign-up-email"
            className="text-[13px] font-sans font-medium text-[#202920] dark:text-[#EDEAE2]"
          >
            Email address
          </label>
          <input
            id="sign-up-email"
            type="email"
            autoComplete="email"
            placeholder="you@university.edu"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="auth-input"
            aria-label="Email address"
          />
        </div>

        {/* Password field */}
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="sign-up-password"
            className="text-[13px] font-sans font-medium text-[#202920] dark:text-[#EDEAE2]"
          >
            Password
          </label>
          <div className="relative">
            <input
              id="sign-up-password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Create a strong password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="auth-input pr-10"
              aria-label="Password"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-3 top-1/2 -translate-y-1/2 bg-transparent border-0 cursor-pointer text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] p-0 flex items-center transition-colors"
            >
              <EyeIcon open={showPassword} />
            </button>
          </div>
          <p className="text-[11.5px] font-sans text-[#62685E] dark:text-[#A3B899] mt-1 mb-0">
            Must be at least 8 characters. Institutional email recommended.
          </p>
        </div>

        {/* Submit */}
        <button
          type="submit"
          className="auth-submit-btn"
          disabled={loading}
          style={loading ? { opacity: 0.6, cursor: "not-allowed" } : undefined}
          aria-label="Create your Cambium account"
        >
          {loading ? "Creating account…" : "Create Cambium account"}
        </button>
      </form>

      {/* Footer */}
      <div className="flex flex-col gap-2.5 pt-2 border-t border-[#E4DCCB]/60 dark:border-[#233327]/60">
        <p className="text-[13px] text-center text-[#62685E] dark:text-[#A3B899] m-0 font-sans">
          Already have an account?{" "}
          <Link
            href="/sign-in"
            className="font-medium text-[#3E6248] dark:text-[#4ADE80] hover:text-[#293E30] dark:hover:text-[#22C55E] underline underline-offset-2 transition-colors"
          >
            Sign in
          </Link>
        </p>
        <p className="text-[12px] text-center flex items-center justify-center gap-1.5 text-[#85877B] dark:text-[#7E8B7B] m-0 font-sans">
          <ShieldIcon />
          <span>Institutional data privacy & verified ORCID encryption</span>
        </p>
        <p className="text-[11.5px] text-center leading-relaxed text-[#85877B] dark:text-[#7E8B7B] m-0 font-sans">
          By creating an account, you agree to Cambium&apos;s{" "}
          <Link href="/terms" className="text-[#62685E] dark:text-[#A3B899] underline hover:text-[#202920] dark:hover:text-[#EDEAE2]">
            Terms
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="text-[#62685E] dark:text-[#A3B899] underline hover:text-[#202920] dark:hover:text-[#EDEAE2]">
            Privacy Policy
          </Link>
          .
        </p>
      </div>

      {/* ORCID Researcher Registration Modal */}
      <OrcidLoginModal
        isOpen={showOrcidModal}
        onClose={() => setShowOrcidModal(false)}
        destination="/welcome"
      />

      {/* Institutional SSO Modal */}
      <InstitutionalSsoModal
        isOpen={showSsoModal}
        onClose={() => setShowSsoModal(false)}
      />
    </div>
  );
}
