import { isAbortOrTimeoutError } from "@/lib/http-client";
import { sanitizeInternalRedirect } from "@/lib/auth-redirect";

export type AuthFlowMode = "sign-in" | "sign-up" | "password-change";

/**
 * Formats API/network errors consistently across authentication screens
 * without exposing raw internal stack traces or backend implementation details.
 */
export function formatAuthError(
  err: unknown,
  mode: AuthFlowMode,
  fallback: string,
): string {
  if (isAbortOrTimeoutError(err)) {
    return mode === "sign-up"
      ? "Registration server took too long to respond. Please try again."
      : "Authentication server took too long to respond. Please try again.";
  }

  const candidate = err as {
    response?: { status?: number; data?: { message?: string | string[] } };
    message?: string | string[];
  };
  const msg = candidate?.response?.data?.message ?? candidate?.message;

  if (!msg || msg === "Failed to fetch" || String(msg).includes("Failed to fetch")) {
    if (mode === "sign-up") {
      return "Unable to reach the Cambium registration service. Check your connection and retry.";
    }
    if (mode === "password-change") {
      return "Unable to reach the Cambium security service. Check your connection and retry.";
    }
    return "Unable to reach the Cambium authentication server. Check your connection or try again in a moment.";
  }

  if (Array.isArray(msg)) {
    return msg.join(" · ");
  }

  return String(msg) || fallback;
}

/**
 * Verifies whether a real Google OAuth Client ID is configured in the client bundle.
 */
export function isGoogleAuthConfigured(): boolean {
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim();
  return Boolean(clientId && clientId !== "dummy-client-id");
}

/**
 * Institutional SAML sandbox mock login is opt-in and only intended for explicit test environments.
 */
export function isInstitutionalSsoSandboxEnabled(): boolean {
  return process.env.NEXT_PUBLIC_ENABLE_MOCK_SAML === "true";
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateEmailInput(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return "Enter your email address.";
  }
  if (!EMAIL_PATTERN.test(trimmed)) {
    return "Enter a valid email address (for example, name@university.edu).";
  }
  return null;
}

export interface PasswordCriteriaResult {
  minLength: boolean;
  hasLetter: boolean;
  hasNumberOrSymbol: boolean;
  score: 0 | 1 | 2 | 3;
}

export function evaluatePasswordCriteria(password: string): PasswordCriteriaResult {
  const minLength = password.length >= 8;
  const hasLetter = /[A-Za-z]/.test(password);
  const hasNumberOrSymbol = /[\d!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?`~]/.test(password);
  const score = ((minLength ? 1 : 0) + (hasLetter ? 1 : 0) + (hasNumberOrSymbol ? 1 : 0)) as 0 | 1 | 2 | 3;

  return { minLength, hasLetter, hasNumberOrSymbol, score };
}

/**
 * Preserves redirect/returnTo and notice parameters when switching between Sign In and Sign Up.
 */
export function buildAuthSwitchHref(
  targetPath: "/sign-in" | "/sign-up",
  searchParams: Pick<URLSearchParams, "get"> | null,
): string {
  if (!searchParams) return targetPath;
  const params = new URLSearchParams();
  const rawRedirect = searchParams.get("redirect") || searchParams.get("returnTo");
  if (rawRedirect) {
    const safeRedirect = sanitizeInternalRedirect(rawRedirect, "");
    if (safeRedirect) {
      params.set("redirect", safeRedirect);
    }
  }
  const notice = searchParams.get("notice");
  if (notice) {
    params.set("notice", notice);
  }
  const qs = params.toString();
  return qs ? `${targetPath}?${qs}` : targetPath;
}
