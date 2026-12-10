"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useGoogleLogin } from "@react-oauth/google";
import { Eye, EyeOff, GraduationCap, Info, Lock } from "lucide-react";
import { m } from "framer-motion";
import { GoogleIcon, OrcidIcon } from "@/components/auth/AuthIcons";
import { InstitutionalSsoModal } from "@/components/auth/InstitutionalSsoModal";
import { OrcidLoginModal } from "@/components/auth/OrcidLoginModal";
import { useAuthStore } from "@/lib/store/useAuthStore";
import { sanitizeInternalRedirect } from "@/lib/auth-redirect";
import { googleAuthenticate, loginUser, warmUpBackend } from "@/lib/api";
import {
  buildAuthSwitchHref,
  formatAuthError,
  isGoogleAuthConfigured,
  validateEmailInput,
} from "@/lib/auth-helpers";
import { fadeUpVariants } from "@/lib/motion/variants";

export default function SignInPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawRedirect = searchParams.get("redirect") || searchParams.get("returnTo");
  const destination = sanitizeInternalRedirect(rawRedirect, "/dashboard");
  const hasCustomDestination = Boolean(rawRedirect && destination !== "/dashboard");
  const googleConfigured = isGoogleAuthConfigured();

  const setAuth = useAuthStore((state) => state.setAuth);
  const [showPassword, setShowPassword] = useState(false);
  const [showSsoModal, setShowSsoModal] = useState(false);
  const [showOrcidModal, setShowOrcidModal] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    warmUpBackend();
  }, []);

  const loginWithGoogle = useGoogleLogin({
    onSuccess: async (tokenResponse) => {
      try {
        setError(null);
        setLoading(true);

        let gUser: any = null;
        try {
          const gRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
            headers: { Authorization: `Bearer ${tokenResponse.access_token}` },
          });
          if (gRes.ok) {
            gUser = await gRes.json();
          }
        } catch {
          // Backend verifies access_token directly against Google userinfo
        }

        const realEmail = gUser?.email;
        const realName =
          gUser?.name ||
          gUser?.given_name ||
          (gUser?.email ? gUser.email.split("@")[0] : undefined);

        const data = await googleAuthenticate({
          access_token: tokenResponse.access_token,
          email: realEmail,
          fullName: realName,
          name: realName,
          picture: gUser?.picture,
          googleId: gUser?.sub,
        });
        if (data?.success && data?.token && data?.user) {
          setAuth(data.user, data.token);
          router.push(destination);
          return;
        }
        setError("Google authentication succeeded, but the server did not issue a valid session token.");
      } catch (err: unknown) {
        setError(
          formatAuthError(
            err,
            "sign-in",
            "Unable to verify your Google session with the authentication server. Please try again.",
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
      setError("Google sign-in popup was closed or blocked by your browser.");
    },
  });

  const handleGoogleClick = () => {
    if (!googleConfigured) {
      setError("Google OAuth is not configured for this environment. Use email sign-in or ORCID iD.");
      return;
    }
    if (loading) return;
    setError(null);
    setLoading(true);
    try {
      loginWithGoogle();
    } catch {
      setLoading(false);
      setError("Could not initialize Google authentication service.");
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    const nextFieldErrors: { email?: string; password?: string } = {};
    const emailErr = validateEmailInput(email);
    if (emailErr) nextFieldErrors.email = emailErr;
    if (!password) nextFieldErrors.password = "Enter your password.";

    if (nextFieldErrors.email || nextFieldErrors.password) {
      setFieldErrors(nextFieldErrors);
      setError("Please check the highlighted fields before continuing.");
      return;
    }

    setFieldErrors({});
    setError(null);
    setLoading(true);
    try {
      const data = await loginUser({ usernameOrEmail: email, password });
      if (data.token && data.user) {
        setAuth(data.user, data.token);
        router.push(destination);
      }
    } catch (err: unknown) {
      setError(
        formatAuthError(
          err,
          "sign-in",
          "Sign-in failed. Please verify your credentials and try again.",
        ),
      );
    } finally {
      setLoading(false);
    }
  };

  const createAccountHref = buildAuthSwitchHref("/sign-up", searchParams);

  return (
    <m.div
      variants={fadeUpVariants}
      initial="hidden"
      animate="visible"
      className="flex flex-col gap-4 font-sans"
    >
      {/* Contextual Institutional Access Notice */}
      {searchParams.get("notice") === "auth_required" && (
        <div
          role="status"
          className="p-3.5 rounded-xl border border-[#E4DCCB] dark:border-[#233327] bg-[#F2EBDD]/80 dark:bg-[#131C15] text-[#202920] dark:text-[#EDEAE2] text-xs flex items-start gap-2.5 shadow-2xs"
        >
          <div className="w-6 h-6 rounded-full bg-[#3E6248]/12 dark:bg-[#4ADE80]/15 text-[#3E6248] dark:text-[#4ADE80] flex items-center justify-center shrink-0 mt-0.5">
            <Lock size={13} aria-hidden="true" />
          </div>
          <div className="flex flex-col gap-1">
            <strong className="font-semibold text-[#202920] dark:text-[#EDEAE2]">
              Access to institutional workspaces
            </strong>
            <span className="text-[#62685E] dark:text-[#A3B899] leading-relaxed">
              Sign in or create an account to continue. Some research workspaces require an active institutional membership.
            </span>
            {hasCustomDestination && (
              <span className="font-mono text-[11px] text-[#3E6248] dark:text-[#4ADE80]">
                Destination after sign-in: {destination}
              </span>
            )}
          </div>
        </div>
      )}

      {searchParams.get("notice") !== "auth_required" && hasCustomDestination && (
        <div className="px-3.5 py-2.5 rounded-xl border border-[#E4DCCB] dark:border-[#233327] bg-[#F2EBDD]/60 dark:bg-[#131C15] text-xs text-[#62685E] dark:text-[#A3B899] flex items-center gap-2">
          <Info size={14} className="text-[#3E6248] dark:text-[#4ADE80] shrink-0" />
          <span>
            After signing in, you will return to{" "}
            <strong className="font-mono text-[#202920] dark:text-[#EDEAE2]">
              {destination}
            </strong>
            .
          </span>
        </div>
      )}

      {/* Heading */}
      <div className="flex flex-col gap-1.5">
        <h1 className="font-serif text-[30px] sm:text-[32px] font-normal leading-[1.14] tracking-[-0.02em] text-[#202920] dark:text-[#EDEAE2] m-0">
          Sign in to your account
        </h1>
        <p className="text-[14px] text-[#62685E] dark:text-[#A3B899] font-sans m-0">
          Continue to your research opportunities and workspaces.
        </p>
      </div>

      {/* OAuth / Identity Provider Buttons */}
      <div className="flex flex-col gap-2">
        {googleConfigured && (
          <button
            type="button"
            onClick={handleGoogleClick}
            disabled={loading}
            className="auth-oauth-btn"
            aria-label="Sign in with Google"
          >
            <GoogleIcon />
            <span>{loading ? "Connecting with Google…" : "Sign in with Google"}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setShowOrcidModal(true)}
          disabled={loading}
          className="auth-oauth-btn hover:border-[#A6CE39] dark:hover:border-[#A6CE39]"
          aria-label="Continue with ORCID iD"
        >
          <OrcidIcon />
          <span>Continue with ORCID iD</span>
        </button>

        <button
          type="button"
          onClick={() => setShowSsoModal(true)}
          disabled={loading}
          className="auth-oauth-btn border-[#3E6248]/30 dark:border-[#4ADE80]/30 hover:border-[#3E6248] dark:hover:border-[#4ADE80] hover:bg-[#DCE6D7]/30 dark:hover:bg-[#1F2E23]/40 transition-all text-[#202920] dark:text-[#EDEAE2]"
          aria-label="Sign in with University Portal (SSO / SAML)"
        >
          <GraduationCap className="w-4 h-4 text-[#3E6248] dark:text-[#4ADE80]" />
          <span className="font-medium">Sign in with University Portal (SSO / SAML)</span>
        </button>
      </div>

      {/* Server / Summary Error */}
      {error && (
        <div
          role="alert"
          className="text-[13px] font-sans text-[#B33D35] dark:text-[#F87171] m-0 p-3 bg-[#FBF1F0] dark:bg-[#2B1B1A] rounded-lg border border-[#B33D35]/30 flex flex-col gap-1.5"
        >
          <span>{error}</span>
          {error.toLowerCase().includes("invalid credentials") && (
            <span className="text-[12px] text-[#62685E] dark:text-[#A3B899]">
              New to Cambium or signed up via Google?{" "}
              <Link
                href={createAccountHref}
                className="font-medium text-[#3E6248] dark:text-[#4ADE80] underline underline-offset-2"
              >
                Create an account
              </Link>
              {googleConfigured ? (
                <>
                  {" "}
                  or use <strong>Sign in with Google</strong> above.
                </>
              ) : null}
            </span>
          )}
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
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="sign-in-email"
            className="text-[13px] font-sans font-medium text-[#202920] dark:text-[#EDEAE2]"
          >
            Email address
          </label>
          <input
            id="sign-in-email"
            type="email"
            autoComplete="email"
            placeholder="you@university.edu"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (fieldErrors.email) {
                setFieldErrors((prev) => ({ ...prev, email: undefined }));
              }
            }}
            aria-invalid={Boolean(fieldErrors.email)}
            aria-describedby={fieldErrors.email ? "sign-in-email-error" : undefined}
            className={`auth-input ${fieldErrors.email ? "!border-[#B33D35] dark:!border-[#F87171]" : ""}`}
            aria-label="Email address"
          />
          {fieldErrors.email && (
            <p
              id="sign-in-email-error"
              className="text-[12px] text-[#B33D35] dark:text-[#F87171] m-0"
            >
              {fieldErrors.email}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex justify-between items-center">
            <label
              htmlFor="sign-in-password"
              className="text-[13px] font-sans font-medium text-[#202920] dark:text-[#EDEAE2]"
            >
              Password
            </label>
            <Link
              href="/forgot-password"
              className="text-[12px] font-sans font-medium text-[#3E6248] dark:text-[#4ADE80] hover:text-[#293E30] dark:hover:text-[#22C55E] underline underline-offset-2 transition-colors"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <input
              id="sign-in-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (fieldErrors.password) {
                  setFieldErrors((prev) => ({ ...prev, password: undefined }));
                }
              }}
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={fieldErrors.password ? "sign-in-password-error" : undefined}
              className={`auth-input pr-10 ${fieldErrors.password ? "!border-[#B33D35] dark:!border-[#F87171]" : ""}`}
              aria-label="Password"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
              className="absolute right-3 top-1/2 -translate-y-1/2 bg-transparent border-0 cursor-pointer text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] p-1 flex items-center transition-colors"
            >
              {showPassword ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
            </button>
          </div>
          {fieldErrors.password && (
            <p
              id="sign-in-password-error"
              className="text-[12px] text-[#B33D35] dark:text-[#F87171] m-0"
            >
              {fieldErrors.password}
            </p>
          )}
        </div>

        <button
          type="submit"
          className="auth-submit-btn"
          disabled={loading}
          style={loading ? { opacity: 0.6, cursor: "not-allowed" } : undefined}
          aria-label="Sign in"
        >
          {loading ? "Signing in…" : "Sign in to Cambium"}
        </button>
      </form>

      {/* Footer links */}
      <div className="flex flex-col gap-2 pt-2 border-t border-[#E4DCCB]/60 dark:border-[#233327]/60">
        <p className="text-[13px] text-center text-[#62685E] dark:text-[#A3B899] m-0 font-sans">
          Don&apos;t have an account?{" "}
          <Link
            href={createAccountHref}
            className="font-medium text-[#3E6248] dark:text-[#4ADE80] hover:text-[#293E30] dark:hover:text-[#22C55E] underline underline-offset-2 transition-colors"
          >
            Create account
          </Link>
        </p>
      </div>

      <OrcidLoginModal
        isOpen={showOrcidModal}
        onClose={() => setShowOrcidModal(false)}
        destination={destination}
      />

      <InstitutionalSsoModal
        isOpen={showSsoModal}
        onClose={() => setShowSsoModal(false)}
        destination={destination}
      />
    </m.div>
  );
}
