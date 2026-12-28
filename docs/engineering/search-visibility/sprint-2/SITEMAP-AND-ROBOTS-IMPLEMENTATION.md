# Sitemap & Robots Implementation

- **`client/app/robots.ts`**: `allow: "/"`, `disallow: ["/api/"]` (`"/_next/"` removed so Googlebot renders Next.js CSS/JS cleanly), `sitemap: "${baseUrl}/sitemap.xml"`.
- **`client/app/sitemap.ts`**: Emits normalized `baseUrl` (`/`, `priority: 1.0`) and `${baseUrl}/about` (`priority: 0.8`) with fixed `SITE_LAST_MODIFIED` (`2026-12-28T00:00:00.000Z`).
- **Automated Guards**: `Suite 20` and `Suite 26` enforce exact P1 allowlist, absence of `"/_next/"`, and absence of dynamic `new Date()`.
