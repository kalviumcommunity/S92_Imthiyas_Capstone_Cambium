"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useGoogleLogin } from "@react-oauth/google";
import { Check, Circle, Eye, EyeOff, Lock } from "lucide-react";
import { m } from "framer-motion";
import { ShieldIcon } from "@/components/auth/AuthIcons";
import { AuthProviderStack } from "@/components/auth/AuthProviderStack";
import { OrcidLoginModal } from "@/components/auth/OrcidLoginModal";
import { InstitutionalSsoModal } from "@/components/auth/InstitutionalSsoModal";
import { useAuthStore } from "@/lib/store/useAuthStore";
import { sanitizeInternalRedirect } from "@/lib/auth-redirect";
import {
  githubAuthenticate,
  googleAuthenticate,
  registerUser,
  sanitizeUsernameFromEmail,
  warmUpBackend,
} from "@/lib/api";
import {
  type AuthProviderKey,
  buildAuthSwitchHref,
  buildGitHubAuthorizeUrl,
  evaluatePasswordCriteria,
  formatAuthError,
  getLastUsedAuthProvider,
  isGitHubAuthConfigured,
  isGoogleAuthConfigured,
  setLastUsedAuthProvider,
  validateEmailInput,
} from "@/lib/auth-helpers";
import { fadeUpVariants } from "@/lib/motion/variants";

export default function SignUpPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawRedirect = searchParams?.get("redirect") || searchParams?.get("returnTo");
  const destination = sanitizeInternalRedirect(rawRedirect, "/welcome");
  const hasCustomDestination = Boolean(rawRedirect && destination !== "/welcome");
  const googleConfigured = isGoogleAuthConfigured();
  const githubConfigured = isGitHubAuthConfigured();

  const setAuth = useAuthStore((state) => state.setAuth);
  const [showPassword, setShowPassword] = useState(false);
  const [showOrcidModal, setShowOrcidModal] = useState(false);
  const [showSsoModal, setShowSsoModal] = useState(false);
  const [lastUsedProvider, setLastUsedProvider] = useState<AuthProviderKey | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const passwordCriteria = evaluatePasswordCriteria(password);

  useEffect(() => {
    warmUpBackend();
    setLastUsedProvider(getLastUsedAuthProvider());
  }, []);

  useEffect(() => {
    const code = searchParams?.get("code");
    if (!code || !githubConfigured) return;
    let cancelled = false;
    const exchangeCode = async () => {
      setLoading(true);
      setError(null);
      try {
        const redirectUri = `${window.location.origin}/sign-up`;
        const data = await githubAuthenticate({ code, redirectUri });
        if (!cancelled && data?.token && data?.user) {
          setLastUsedAuthProvider("github");
          setAuth(data.user, data.token);
          router.push(hasCustomDestination ? destination : "/welcome");
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setError(formatAuthError(err, "sign-up", "GitHub registration failed. Please try again."));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void exchangeCode();
    return () => {
      cancelled = true;
    };
  }, [searchParams, githubConfigured, setAuth, router, hasCustomDestination, destination]);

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
        setError("Google registration succeeded, but the server did not issue a valid session token.");
      } catch (err: unknown) {
        setError(
          formatAuthError(
            err,
            "sign-up",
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
    if (!googleConfigured) {
      setError("Google OAuth is not configured for this environment. Create an account with email or ORCID iD.");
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

    if (!password) {
      nextFieldErrors.password = "Create a password (minimum 8 characters).";
    } else if (password.length < 8) {
      nextFieldErrors.password = "Password must be at least 8 characters.";
    }

    if (nextFieldErrors.email || nextFieldErrors.password) {
      setFieldErrors(nextFieldErrors);
      setError(nextFieldErrors.password || nextFieldErrors.email || "Please check the highlighted fields.");
      return;
    }

    setFieldErrors({});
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
        router.push(hasCustomDestination ? destination : "/welcome");
      }
    } catch (err: unknown) {
      setError(formatAuthError(err, "sign-up", "Registration failed. Please try again."));
    } finally {
      setLoading(false);
    }
  };

  const signInHref = buildAuthSwitchHref("/sign-in", searchParams);

  return (
    <m.div
      variants={fadeUpVariants}
      initial="hidden"
      animate="visible"
      className="flex flex-col gap-4 font-sans"
    >
      {/* Contextual Institutional Access Notice */}
      {searchParams?.get("notice") === "auth_required" && (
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
          </div>
        </div>
      )}

      {/* Heading */}
      <div className="flex flex-col gap-1.5">
        <h1 className="font-serif text-[30px] sm:text-[32px] font-normal leading-[1.14] tracking-[-0.02em] text-[#202920] dark:text-[#EDEAE2] m-0">
          Create your Cambium account
        </h1>
        <p className="text-[14px] text-[#62685E] dark:text-[#A3B899] font-sans m-0">
          Set up your personal researcher profile and saved workspace access.
        </p>
      </div>

      {/* OAuth Buttons */}
      <AuthProviderStack
        mode="sign-up"
        loading={loading}
        googleConfigured={googleConfigured}
        githubConfigured={githubConfigured}
        lastUsedProvider={lastUsedProvider}
        onGoogleClick={handleGoogleClick}
        onOrcidClick={() => {
          setLastUsedAuthProvider("orcid");
          setShowOrcidModal(true);
        }}
        onGitHubClick={() => {
          const authUrl = buildGitHubAuthorizeUrl("/sign-up");
          if (!authUrl) {
            setError("GitHub OAuth is not configured for this environment.");
            return;
          }
          setLastUsedAuthProvider("github");
          window.location.href = authUrl;
        }}
        onSsoClick={() => {
          setLastUsedAuthProvider("sso");
          setShowSsoModal(true);
        }}
      />

      {/* Error alert */}
      {error && (
        <div
          role="alert"
          className="text-[13px] font-sans text-[#B33D35] dark:text-[#F87171] text-center m-0 p-3 bg-[#FBF1F0] dark:bg-[#2B1B1A] rounded-lg border border-[#B33D35]/30"
        >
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
            onChange={(e) => {
              setEmail(e.target.value);
              if (fieldErrors.email) {
                setFieldErrors((prev) => ({ ...prev, email: undefined }));
              }
            }}
            aria-invalid={Boolean(fieldErrors.email)}
            aria-describedby={fieldErrors.email ? "sign-up-email-error" : undefined}
            className={`auth-input ${fieldErrors.email ? "!border-[#B33D35] dark:!border-[#F87171]" : ""}`}
            aria-label="Email address"
          />
          {fieldErrors.email && (
            <p
              id="sign-up-email-error"
              className="text-[12px] text-[#B33D35] dark:text-[#F87171] m-0"
            >
              {fieldErrors.email}
            </p>
          )}
        </div>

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
              onChange={(e) => {
                setPassword(e.target.value);
                if (fieldErrors.password) {
                  setFieldErrors((prev) => ({ ...prev, password: undefined }));
                }
              }}
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={
                fieldErrors.password ? "sign-up-password-error sign-up-password-help" : "sign-up-password-help"
              }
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
              id="sign-up-password-error"
              className="text-[12px] text-[#B33D35] dark:text-[#F87171] m-0"
            >
              {fieldErrors.password}
            </p>
          )}
          <div
            id="sign-up-password-help"
            className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] font-sans text-[#62685E] dark:text-[#A3B899] mt-0.5"
          >
            <span className={`inline-flex items-center gap-1 ${passwordCriteria.minLength ? "text-[#3E6248] dark:text-[#4ADE80] font-medium" : ""}`}>
              {passwordCriteria.minLength ? <Check size={12} aria-hidden="true" /> : <Circle size={10} aria-hidden="true" />}
              At least 8 characters
            </span>
            <span className={`inline-flex items-center gap-1 ${passwordCriteria.hasLetter ? "text-[#3E6248] dark:text-[#4ADE80] font-medium" : ""}`}>
              {passwordCriteria.hasLetter ? <Check size={12} aria-hidden="true" /> : <Circle size={10} aria-hidden="true" />}
              Includes letters
            </span>
            <span className={`inline-flex items-center gap-1 ${passwordCriteria.hasNumberOrSymbol ? "text-[#3E6248] dark:text-[#4ADE80] font-medium" : ""}`}>
              {passwordCriteria.hasNumberOrSymbol ? <Check size={12} aria-hidden="true" /> : <Circle size={10} aria-hidden="true" />}
              Number or symbol
            </span>
          </div>
        </div>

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
            href={signInHref}
            className="font-medium text-[#3E6248] dark:text-[#4ADE80] hover:text-[#293E30] dark:hover:text-[#22C55E] underline underline-offset-2 transition-colors"
          >
            Sign in
          </Link>
        </p>
        <p className="text-[12px] text-center flex items-center justify-center gap-1.5 text-[#85877B] dark:text-[#7E8B7B] m-0 font-sans">
          <ShieldIcon />
          <span>Encrypted transport &amp; scoped workspace permissions</span>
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
