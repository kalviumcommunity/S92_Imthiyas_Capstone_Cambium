import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { sanitizeInternalRedirect } from "./lib/auth-redirect";

export { sanitizeInternalRedirect };

// Protected research operating system routes requiring active credentials
const PROTECTED_PREFIXES = [
  "/dashboard",
  "/workspace",
  "/discover",
  "/graph",
  "/intelligence",
  "/profile",
  "/settings",
  "/billing",
  "/community",
  "/publications",
  "/lab",
  "/data-management",
  "/compliance",
  "/audit",
  "/peer-review",
  "/opportunities",
  "/grants",
  "/portfolio",
  "/bookmarks",
  "/messages",
  "/notifications",
  "/reader",
  "/agent-reader",
  "/os",
  "/observability",
  "/changelog",
  "/help",
];

/**
 * Verifies token has 3 JWT segments and non-expired exp claim on Edge (full HMAC verified by backend).
 */
function hasUnexpiredJwtShape(token: string | undefined): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded)) as { exp?: number; type?: string };
    if (payload.type && payload.type !== "access") return false;
    if (typeof payload.exp === "number" && payload.exp * 1000 <= Date.now()) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

  const rawToken = request.cookies.get("cambium_token")?.value;
  const hasValidToken = hasUnexpiredJwtShape(rawToken);

  // 1. If accessing a protected route without a structurally valid, unexpired token -> Redirect to sign-in
  if (isProtected && !hasValidToken) {
    const fullPath = sanitizeInternalRedirect(pathname + (search || ""));
    const redirectUrl = new URL("/sign-in", request.url);
    redirectUrl.searchParams.set("redirect", fullPath);
    redirectUrl.searchParams.set("notice", "auth_required");
    const res = NextResponse.redirect(redirectUrl);
    if (rawToken) {
      res.cookies.delete("cambium_token");
    }
    return res;
  }

  // 2. If visiting sign-in or sign-up with a valid token -> Redirect safely inside origin
  if ((pathname === "/sign-in" || pathname === "/sign-up") && hasValidToken) {
    const destination = sanitizeInternalRedirect(request.nextUrl.searchParams.get("redirect"));
    return NextResponse.redirect(new URL(destination, request.url));
  }

  const response = NextResponse.next();

  // 3. Indexing policy enforcement via X-Robots-Tag:
  //    - Preview deployments are strictly non-indexable
  //    - Production allows indexing ONLY for approved P1 public pages
  const INDEXABLE_PUBLIC_PATHS = new Set(["/", "/about"]);
  const NOFOLLOW_PATHS = new Set([
    "/sign-in",
    "/sign-up",
    "/forgot-password",
    "/reset-password",
    "/verify-otp",
    "/welcome",
    "/institution-sso",
    "/auth",
  ]);

  if (process.env.VERCEL_ENV === "preview") {
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  } else if (INDEXABLE_PUBLIC_PATHS.has(pathname)) {
    response.headers.set("X-Robots-Tag", "index, follow");
  } else if (NOFOLLOW_PATHS.has(pathname)) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  } else if (!pathname.startsWith("/api/")) {
    response.headers.set("X-Robots-Tag", "noindex, follow");
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon\\.ico|icon\\.png|apple-icon\\.png|public_logo|landing|backgrounds|manifest\\.json|sitemap\\.xml|robots\\.txt|opengraph-image).*)",
  ],
};
