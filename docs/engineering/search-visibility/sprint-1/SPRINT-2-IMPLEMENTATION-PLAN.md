# Sprint 2 Implementation Plan

1. Fix `client/app/robots.ts` (`SEO-01`: remove `"/_next/"`).
2. Update `client/app/sitemap.ts` (`SEO-02`, `SEO-03`: `/` + `/about`, normalized URLs, stable `SITE_LAST_MODIFIED`).
3. Update `client/proxy.ts` (`SEO-02`, `SEO-05`: `INDEXABLE_PUBLIC_PATHS`, `NOFOLLOW_PATHS`).
4. Update `client/app/layout.tsx` & `client/app/page.tsx` (`SEO-04`, `SEO-06`: normalized `siteUrl`, homepage-scoped JSON-LD).
5. Update `client/app/about/layout.tsx` & `client/app/about/page.tsx` (`SEO-02`, `SEO-07`: `index, follow`, canonical, OG/Twitter, truthful sources, reachable `/` CTAs).
6. Update `tests/unit/20-seo-indexing-architecture.spec.ts` and `tests/unit/26-content-policy-regression.spec.ts`.
7. Run verification (`client tsc`, Jest, `verify-docs.mjs`, `verify-client-bundle-secrets.mjs`).
8. Author Sprint 2 closing reports + `docs/operations/SEARCH-VISIBILITY-OPERATING-GUIDE.md`.
9. **Hold locally** — no commit, push, or deploy until explicitly approved.
