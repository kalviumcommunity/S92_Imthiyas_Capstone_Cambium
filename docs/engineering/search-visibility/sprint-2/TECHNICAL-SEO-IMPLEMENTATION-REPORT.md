# Technical SEO Implementation Report (Sprint 2)

- **Status**: Implemented & verified locally (**not committed, not pushed, not deployed**).
- **Fixes Applied**:
  - `SEO-01` (`client/app/robots.ts`): Removed `Disallow: /_next/` so Googlebot can fetch CSS/JS bundles required for rendering.
  - `SEO-02` (`client/proxy.ts`, `client/app/sitemap.ts`, `client/app/about/layout.tsx`): Added `/about` to `INDEXABLE_PUBLIC_PATHS`, sitemap, and `index, follow` metadata with canonical/OG/Twitter tags.
  - `SEO-03` (`client/app/sitemap.ts`): Replaced dynamic `lastModified: new Date()` with stable `SITE_LAST_MODIFIED`.
  - `SEO-04` (`client/app/layout.tsx`, `client/app/page.tsx`, `client/app/sitemap.ts`, `client/app/robots.ts`): Normalized `siteUrl` with `.replace(/\/+$/, "")` to eliminate trailing-slash mismatch.
  - `SEO-05` (`client/proxy.ts`): Added `NOFOLLOW_PATHS` set so `/sign-in` and auth/entry routes emit consistent `X-Robots-Tag: noindex, nofollow`.
  - `SEO-06` (`client/app/layout.tsx` → `client/app/page.tsx`): Scoped `WebSite`/`Organization` JSON-LD strictly to the homepage.
  - `SEO-07` (`client/app/about/page.tsx`): Updated indexed-sources text to truthful live sources and repointed CTAs from auth-gated `/opportunities` to `/`.
  - **Tests**: Updated `tests/unit/20-seo-indexing-architecture.spec.ts` and `tests/unit/26-content-policy-regression.spec.ts` atomically.
