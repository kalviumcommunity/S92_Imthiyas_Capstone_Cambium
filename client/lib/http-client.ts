import {
  SESSION_EXPIRED_EVENT,
  SESSION_WINDOW_SECONDS,
  TOKEN_REFRESHED_EVENT,
  clearClientSessionStorage,
  syncSessionCookie,
} from "./auth-redirect";

export interface ApiFetchOptions extends RequestInit {
  timeoutMs?: number;
  maxRetries?: number;
  idempotencyKey?: string;
  skipAuthRefresh?: boolean;
}

const RETRIABLE_STATUS = new Set([429, 502, 503, 504]);

export function parseRetryAfterMs(headerValue: string | null | undefined, maxCapMs = 10000): number | null {
  if (!headerValue) return null;
  const trimmed = headerValue.trim();
  const numericSec = Number(trimmed);
  if (Number.isFinite(numericSec) && numericSec > 0) {
    return Math.min(maxCapMs, Math.round(numericSec * 1000));
  }
  const parsedDateMs = Date.parse(trimmed);
  if (!Number.isNaN(parsedDateMs)) {
    const delta = parsedDateMs - Date.now();
    if (delta > 0) return Math.min(maxCapMs, delta);
  }
  return null;
}

export function formatCorrelationDiagnostic(payload?: {
  requestId?: string;
  incidentCode?: string;
}): string {
  const parts: string[] = [];
  if (payload?.incidentCode) parts.push(payload.incidentCode);
  if (payload?.requestId) parts.push(`Ref: ${payload.requestId.slice(0, 24)}`);
  return parts.join(" · ");
}
let inflightRefreshPromise: Promise<string | null> | null = null;

export function resolveApiBase(): string {
  if (process.env.NEXT_PUBLIC_API_URL) {
    const raw = process.env.NEXT_PUBLIC_API_URL.trim().replace(/\/$/, "");
    const withScheme = /^https?:\/\//i.test(raw)
      ? raw
      : `${/^(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(raw) ? "http" : "https"}://${raw}`;
    if (/\/api(\/v\d+)?$/i.test(withScheme)) return withScheme;
    return `${withScheme}/api`;
  }
  if (typeof window !== "undefined") {
    const isLocal =
      window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
    if (!isLocal) {
      return "https://cambium-api-ufj3.onrender.com/api";
    }
  }
  return "http://localhost:5000/api";
}

export function resolveApiV1Base(): string {
  const clean = resolveApiBase().replace(/\/$/, "");
  if (clean.endsWith("/v1")) return clean;
  if (clean.endsWith("/api")) return `${clean}/v1`;
  return `${clean}/api/v1`;
}

export function generateRequestId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `req-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

export function computeJitteredBackoffMs(attempt: number, baseMs = 300, maxMs = 8000): number {
  const exponential = Math.min(maxMs, baseMs * Math.pow(2, attempt));
  return Math.round(exponential * (0.5 + Math.random() * 0.5));
}

export function isRequestSafeToRetry(method: string, headers: Headers): boolean {
  const upper = (method || "GET").toUpperCase();
  if (upper === "GET" || upper === "HEAD" || upper === "OPTIONS") {
    return true;
  }
  return Boolean(headers.get("Idempotency-Key") || headers.get("x-idempotency-key"));
}

export async function refreshAccessToken(): Promise<string | null> {
  if (inflightRefreshPromise) {
    return inflightRefreshPromise;
  }

  inflightRefreshPromise = (async () => {
    try {
      const refreshUrl = `${resolveApiV1Base()}/auth/refresh`;
      // Refresh credentials travel strictly via HttpOnly cookie (never persisted in localStorage)
      if (typeof window !== "undefined") {
        localStorage.removeItem("cambium_refresh_token");
      }
      const res = await fetch(refreshUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Request-Id": generateRequestId() },
        credentials: "include",
      });

      if (res.status === 401 || res.status === 403) {
        clearClientSessionStorage();
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT));
        }
        return null;
      }

      if (!res.ok) return null;
      const json = await res.json();
      const newToken: string | undefined = json?.token || json?.accessToken;
      if (newToken && typeof window !== "undefined") {
        localStorage.setItem("cambium_token", newToken);
        localStorage.setItem("cambium_access_token", newToken);
        localStorage.setItem(
          "cambium_session_expiry",
          String(Date.now() + SESSION_WINDOW_SECONDS * 1000),
        );
        syncSessionCookie(newToken, SESSION_WINDOW_SECONDS);
        window.dispatchEvent(
          new CustomEvent(TOKEN_REFRESHED_EVENT, {
            detail: { token: newToken, user: json?.user },
          }),
        );
        return newToken;
      }
      return null;
    } catch {
      return null;
    } finally {
      inflightRefreshPromise = null;
    }
  })();

  return inflightRefreshPromise;
}

async function performTokenRefresh(): Promise<string | null> {
  return refreshAccessToken();
}

export function isAbortOrTimeoutError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const anyErr = err as { name?: string; message?: string };
  const msg = String(anyErr.message || "").toLowerCase();
  return (
    anyErr.name === "AbortError" ||
    anyErr.name === "TimeoutError" ||
    msg.includes("aborted") ||
    msg.includes("timeout") ||
    msg.includes("timed out")
  );
}

export function extractApiErrorMessage(payload: any, fallback: string): string {
  const raw = payload?.message ?? payload?.error;
  if (Array.isArray(raw)) {
    const joined = raw.filter(Boolean).map(String).join(" · ");
    if (joined) return joined;
  }
  if (typeof raw === "string" && raw.trim()) {
    return raw.trim();
  }
  return fallback;
}

export async function apiFetch(
  input: string,
  options: ApiFetchOptions = {},
): Promise<Response> {
  const {
    timeoutMs = 30000,
    maxRetries = 2,
    idempotencyKey,
    skipAuthRefresh = false,
    headers: initHeaders,
    ...rest
  } = options;

  const url = input.startsWith("http")
    ? input
    : `${resolveApiV1Base()}${input.startsWith("/") ? input : `/${input}`}`;

  const method = (rest.method || "GET").toUpperCase();
  const headers = new Headers(initHeaders || {});
  if (!headers.has("Content-Type") && !(rest.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  if (!headers.has("X-Request-Id")) {
    headers.set("X-Request-Id", generateRequestId());
  }
  if (idempotencyKey && !headers.has("Idempotency-Key")) {
    headers.set("Idempotency-Key", idempotencyKey);
  }
  if (typeof window !== "undefined" && !headers.has("Authorization")) {
    const token =
      localStorage.getItem("cambium_token") || localStorage.getItem("cambium_access_token");
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
  }

  const canRetry = isRequestSafeToRetry(method, headers);
  const attemptsLimit = canRetry ? maxRetries + 1 : 1;

  let lastError: unknown;
  let refreshedOnce = false;

  for (let attempt = 0; attempt < attemptsLimit; attempt++) {
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort(new Error(`Request timed out after ${timeoutMs}ms waiting for the Cambium API`));
    }, timeoutMs);

    try {
      const response = await fetch(url, {
        ...rest,
        method,
        headers,
        credentials: rest.credentials || "include",
        signal: options.signal || controller.signal,
      });

      clearTimeout(timer);

      if (response.status === 401 && !skipAuthRefresh && !refreshedOnce) {
        refreshedOnce = true;
        const nextToken = await performTokenRefresh();
        if (nextToken) {
          headers.set("Authorization", `Bearer ${nextToken}`);
          attempt--;
          continue;
        }
      }

      if (RETRIABLE_STATUS.has(response.status) && canRetry && attempt + 1 < attemptsLimit && !options.signal?.aborted) {
        const retryHeader = typeof response.headers?.get === "function" ? response.headers.get("Retry-After") : null;
        const retryDelayMs = parseRetryAfterMs(retryHeader) ?? computeJitteredBackoffMs(attempt);
        await new Promise((r) => setTimeout(r, retryDelayMs));
        continue;
      }

      return response;
    } catch (err) {
      clearTimeout(timer);
      const normalizedErr =
        timedOut || (!options.signal?.aborted && isAbortOrTimeoutError(err))
          ? new Error(
              "Request timed out waiting for the Cambium server. If the server was waking up from sleep, please try again.",
            )
          : err;
      lastError = normalizedErr;
      if (options.signal?.aborted || !canRetry || attempt + 1 >= attemptsLimit) {
        throw normalizedErr;
      }
      await new Promise((r) => setTimeout(r, computeJitteredBackoffMs(attempt)));
    }
  }

  throw lastError || new Error("Network request failed after bounded retries");
}
