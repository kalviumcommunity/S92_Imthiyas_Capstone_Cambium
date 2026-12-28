# Search Visibility Operating Guide

Canonical maintenance procedure for Cambium Research (`https://cambium-research.vercel.app`).

## Rules (Enforced by `Suite 20` & `Suite 26`)
1. **Allowlist Indexing**: Only approved P1 pages (`/` and `/about`) may be `index, follow` and appear in `client/app/sitemap.ts`. All preview deploys (`VERCEL_ENV === "preview"`), auth routes, and protected app routes remain `noindex`.
2. **Never Block `/_next/`**: `client/app/robots.ts` must keep CSS/JS bundles crawlable so Googlebot can render pages.
3. **Normalize Origin & Canonical**: Always strip trailing slashes from `NEXT_PUBLIC_SITE_URL`. Keep `canonical`, `sitemap.xml`, and homepage JSON-LD aligned.
4. **Stable `lastmod`**: Update `SITE_LAST_MODIFIED` in `client/app/sitemap.ts` only when P1 page content meaningfully changes (never `new Date()`).
5. **Scoped Structured Data**: Keep `WebSite` + `Organization` JSON-LD on `client/app/page.tsx` only; never fabricate ratings, reviews, pricing, or unverified `sameAs` links.

## Release Checklist (When P1 Pages Change)
```bash
npx --prefix client tsc -p client/tsconfig.json --noEmit
npm run test:jest -- --silent
```
After deploy: probe `/`, `/about`, `/robots.txt`, `/sitemap.xml`, `/sign-in`; resubmit sitemap in Google Search Console only when URLs change; inspect updated URLs via URL Inspection.
