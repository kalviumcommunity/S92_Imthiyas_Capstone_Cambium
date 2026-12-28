# Sitemap & Robots Audit

- **`client/app/robots.ts`**: **Critical fix required** — remove `Disallow: /_next/` so Googlebot can fetch CSS and JavaScript bundles required to render pages. Keep `disallow: ["/api/"]`.
- **`client/app/sitemap.ts`**: Single-URL sitemap missing `/about` and returning dynamic `lastModified: new Date()` on every request. Update to emit normalized `/` and `/about` with stable `SITE_LAST_MODIFIED`.
- **Sitemap Index**: Not needed (`2` URLs total).
- **Live Latency Note**: First `/robots.txt` probe timed out at `20s`; retry succeeded. Monitor via Vercel logs & GSC crawl stats.
