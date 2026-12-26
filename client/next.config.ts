import type { NextConfig } from "next";
import path from "path";
import fs from "fs";

// Resilient tracing root: If monorepo parent package.json exists, use parent; inside standalone container context use cwd
const cwd = process.cwd();
const tracingRoot = fs.existsSync(path.join(cwd, "..", "package.json"))
  ? path.resolve(cwd, "..")
  : cwd;

const nextConfig: NextConfig = {
  output: "standalone",
  distDir: process.env.NODE_ENV === "development" ? ".next-dev" : ".next",
  reactStrictMode: true,
  trailingSlash: false,
  outputFileTracingRoot: tracingRoot,
  experimental: {
    optimizePackageImports: [
      "lucide-react",
      "@tanstack/react-query",
      "framer-motion",
      "@radix-ui/react-avatar",
      "@radix-ui/react-checkbox",
      "@radix-ui/react-dialog",
      "@radix-ui/react-dropdown-menu",
      "@radix-ui/react-label",
      "@radix-ui/react-select",
      "@radix-ui/react-separator",
      "@radix-ui/react-slot",
      "@radix-ui/react-tabs",
      "@radix-ui/react-tooltip",
    ],
  },
  images: {
    unoptimized: true,
  },
  async redirects() {
    return [
      {
        source: "/app/:path*",
        destination: "/:path*",
        permanent: false,
      },
      {
        source: "/500",
        destination: "/error-500",
        permanent: false,
      },
    ];
  },
  async headers() {
    const isProd = process.env.NODE_ENV === "production";
    const rawApiUrl = process.env.NEXT_PUBLIC_API_URL?.trim();
    const normalizedApiUrl = rawApiUrl
      ? /^https?:\/\//i.test(rawApiUrl)
        ? rawApiUrl
        : `${/^(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(rawApiUrl) ? "http" : "https"}://${rawApiUrl}`
      : "";
    const apiOrigin = normalizedApiUrl
      ? (() => {
          try {
            return new URL(normalizedApiUrl).origin;
          } catch {
            return "";
          }
        })()
      : "";

    const wsOrigin = apiOrigin ? apiOrigin.replace(/^http/, "ws") : "";
    const isCloudHosting = Boolean(process.env.VERCEL || process.env.RENDER);
    const localProdConnectOrigins = !isCloudHosting
      ? ["http://localhost:5000", "ws://localhost:5000", "http://127.0.0.1:5000", "ws://127.0.0.1:5000"]
      : [];

    // Robust CSP: Restrictive allowlist in production; permits Next.js HMR & local endpoints in dev
    const connectSrc = isProd
      ? [
          "connect-src 'self'",
          apiOrigin,
          wsOrigin,
          ...localProdConnectOrigins,
          "https://*.onrender.com",
          "wss://*.onrender.com",
          "https://*.supabase.co",
          "wss://*.supabase.co",
          "https://accounts.google.com",
          "https://www.googleapis.com",
          "https://oauth2.googleapis.com",
          "https://pub.orcid.org",
          "https://api.openalex.org",
          "https://api.crossref.org",
          "https://export.arxiv.org",
          "https://eutils.ncbi.nlm.nih.gov",
          "https://openlibrary.org",
          "https://zenodo.org",
          "https://www.ebi.ac.uk",
          "https://doaj.org",
        ]
          .filter(Boolean)
          .join(" ")
      : "connect-src 'self' http://localhost:* http://127.0.0.1:* ws://localhost:* ws://127.0.0.1:* wss: https:";

    const scriptSrc = isProd
      ? "script-src 'self' 'unsafe-inline' blob: https://accounts.google.com https://apis.google.com"
      : "script-src 'self' 'unsafe-eval' 'unsafe-inline' blob: https://accounts.google.com https://apis.google.com";

    const cspHeader = [
      "default-src 'self'",
      scriptSrc,
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com blob:",
      "font-src 'self' https://fonts.gstatic.com data:",
      "img-src 'self' data: https: blob:",
      connectSrc,
      "frame-src 'self' https://accounts.google.com",
      "frame-ancestors 'none'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; ");

    return [
      {
        // Cache bust public_logo so new SVG branding is immediately served without CDN cache lag
        source: "/public_logo/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=0, must-revalidate",
          },
        ],
      },
      {
        // Cache static non-hashed landing & background imagery for 1 day with 7-day SWR
        source: "/landing/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      },
      {
        source: "/backgrounds/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      },
      {
        // Apply security headers to HTML pages while strictly bypassing Next.js static asset pipelines
        source: "/((?!_next/static|_next/image|favicon.ico|public_logo).*)",
        headers: [
          {
            key: "X-Frame-Options",
            value: "DENY",
          },
          {
            key: "Cross-Origin-Opener-Policy",
            value: "same-origin-allow-popups",
          },
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), interest-cohort=()",
          },
          {
            key: "Content-Security-Policy",
            value: cspHeader,
          },
        ],
      },
    ];
  },
};

export default nextConfig;
