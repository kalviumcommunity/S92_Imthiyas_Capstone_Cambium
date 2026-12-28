# Indexing Issue Diagnosis

| Defect ID | Severity | Root Cause (Verified) | Fix (Sprint 2) |
| :--- | :--- | :--- | :--- |
| `SEO-01` | **P0 Critical** | `client/app/robots.ts` had `Disallow: /_next/`, blocking CSS/JS bundles needed for Googlebot rendering | Remove `"/_next/"` from `disallow` |
| `SEO-02` | **P1 High** | `/about` (`74 KB` editorial page) excluded by `proxy.ts` + `about/layout.tsx` (`noindex, follow`, no canonical) | Add `"/about"` to `INDEXABLE_PUBLIC_PATHS`, `sitemap.ts`, and `about/layout.tsx` |
| `SEO-03` | **P1 High** | `sitemap.ts` used dynamic `lastModified: new Date()` on every request | Replace with stable maintained `SITE_LAST_MODIFIED` ISO date |
| `SEO-04` | **P2 Medium** | Canonical trailing-slash mismatch: `/` emitted no trailing slash while `sitemap.xml` & JSON-LD emitted `/` | Normalize `siteUrl` with `.replace(/\/+$/, "")` across all 3 |
| `SEO-05` | **P2 Medium** | `/sign-in` emitted conflicting `X-Robots-Tag: noindex, follow` vs `<meta name="robots" content="noindex, nofollow">` | Add `NOFOLLOW_PATHS` set in `proxy.ts` |
| `SEO-06` | **P2 Medium** | `RootLayout` emitted `WebSite`/`Organization` JSON-LD globally on auth/private/noindex pages | Scope JSON-LD strictly to homepage `page.tsx` |
| `SEO-07` | **P2 Medium** | `/about` claimed unverified `"NSF, NIH, Horizon Europe, IEEE, Springer"` and linked CTAs to auth-gated `/opportunities` | Update to truthful live sources and link CTAs to `/` |
