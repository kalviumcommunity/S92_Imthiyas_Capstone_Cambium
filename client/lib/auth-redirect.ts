export const SESSION_WINDOW_DAYS = 30;
export const SESSION_WINDOW_SECONDS = SESSION_WINDOW_DAYS * 24 * 60 * 60;
export const TOKEN_REFRESHED_EVENT = "cambium:token-refreshed";
export const SESSION_EXPIRED_EVENT = "cambium:session-expired";

export interface JwtClaims {
  id?: string;
  email?: string;
  username?: string;
  role?: string;
  exp?: number;
  iat?: number;
  type?: string;
}

/**
 * Validates that a post-login redirect path stays strictly internal (blocks //evil.com, /\evil.com, https://).
 */
export function sanitizeInternalRedirect(raw: string | null | undefined, fallback = "/dashboard"): string {
  if (!raw || typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return fallback;
  }
  return trimmed;
}

function decodeBase64Url(segment: string): string {
  const base64 = segment.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  if (typeof atob === "function") {
    return atob(padded);
  }
  return Buffer.from(padded, "base64").toString("utf8");
}

/**
 * Safely decodes payload claims from a 3-segment JWT without verifying cryptographic signature.
 */
export function parseJwtPayload(token: string | null | undefined): JwtClaims | null {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3 || !parts[1]) return null;
  try {
    return JSON.parse(decodeBase64Url(parts[1])) as JwtClaims;
  } catch {
    return null;
  }
}

/**
 * Returns true when a 3-segment access JWT is malformed, wrong token type, or past its exp claim.
 * Non-JWT session tokens return false here while Edge middleware enforces full 3-part JWT checks.
 */
export function isAccessJwtExpired(token: string | null | undefined, skewMs = 5000): boolean {
  if (!token || typeof token !== "string") return true;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const payload = parseJwtPayload(token);
  if (!payload) return true;
  if (payload.type && payload.type !== "access") return true;
  if (typeof payload.exp === "number" && payload.exp * 1000 <= Date.now() + skewMs) {
    return true;
  }
  return false;
}

/**
 * Synchronizes the client cambium_token cookie used by Next.js Edge middleware.
 */
export function syncSessionCookie(token: string | null, maxAgeSeconds = SESSION_WINDOW_SECONDS): void {
  if (typeof document === "undefined") return;
  if (!token) {
    document.cookie = "cambium_token=; path=/; max-age=0; SameSite=Lax";
    return;
  }
  const secureAttr =
    typeof window !== "undefined" && window.location?.protocol === "https:" ? "; Secure" : "";
  document.cookie = `cambium_token=${token}; path=/; max-age=${maxAgeSeconds}; SameSite=Lax${secureAttr}`;
}

/**
 * Builds a user-scoped browser storage key so multiple accounts sharing a browser never collide.
 */
export function getUserScopedStorageKey(baseKey: string, userId?: string | null): string {
  const scope = userId && userId.trim().length > 0 ? userId.trim() : "anon";
  return `${baseKey}:${scope}`;
}

/**
 * Deletes both offline IndexedDB databases so cached records cannot leak across accounts.
 */
export function clearOfflineIndexedDBs(): void {
  if (typeof window === "undefined" || typeof window.indexedDB === "undefined") return;
  for (const dbName of ["cambium_offline_store", "CambiumOfflineDB"]) {
    try {
      window.indexedDB.deleteDatabase(dbName);
    } catch {
      // Ignore IndexedDB errors in restricted browsing modes
    }
  }
}

/**
 * Clears all persisted browser session credentials, user-scoped caches, sessionStorage flags,
 * offline IndexedDB stores, and cookie state while preserving the device theme preference.
 */
export function clearClientSessionStorage(): void {
  if (typeof window !== "undefined") {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith("cambium_") && key !== "cambium-theme") {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      localStorage.removeItem(key);
    }

    try {
      if (typeof sessionStorage !== "undefined") {
        const sessionKeysToRemove: string[] = [];
        for (let i = 0; i < sessionStorage.length; i++) {
          const key = sessionStorage.key(i);
          if (key && key.startsWith("cambium_")) {
            sessionKeysToRemove.push(key);
          }
        }
        for (const key of sessionKeysToRemove) {
          sessionStorage.removeItem(key);
        }
        sessionStorage.removeItem("cambium_dismiss_profile_prompt");
      }
    } catch {
      // Ignore sessionStorage access errors
    }

    clearOfflineIndexedDBs();
  }
  syncSessionCookie(null);
}
