# SEO Implementation Architecture

1. **Single Origin Normalization**: `(process.env.NEXT_PUBLIC_SITE_URL || "https://cambium-research.vercel.app").replace(/\/+$/, "")` across `layout.tsx`, `page.tsx`, `sitemap.ts`, and `robots.ts`.
2. **Allowlist-Driven `X-Robots-Tag`**: `client/proxy.ts` enforces `INDEXABLE_PUBLIC_PATHS = new Set(["/", "/about"])`, `NOFOLLOW_PATHS` for auth/entry routes, `noindex, nofollow` on `VERCEL_ENV === "preview"`, and `noindex, follow` on remaining non-API routes.
3. **Scoped Structured Data**: `WebSite` + `Organization` JSON-LD rendered solely in `client/app/page.tsx`.
4. **Test Lockstep**: `Suite 20` and `Suite 26` enforce every invariant above automatically in Jest.
