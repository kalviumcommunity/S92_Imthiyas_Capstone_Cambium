# Sprint 1 — Metadata & SEO Audit

> **Baseline Commit:** `0b2e135` · **Status:** `VERIFIED` (Gate 1 signed off `#69`)  
> **Owner Policy Preserved:** Single-URL Google indexing (`client/app/sitemap.ts` = `/` only; `client/proxy.ts:90-99` emits `X-Robots-Tag: index, follow` ONLY for `/` in prod and `noindex, follow` on all other non-`/api/` paths).

## 1. Metadata Surface Summary
- **`49` `layout.tsx` files + `3` legal `page.tsx` metadata exports** = exact `50/50` route metadata parity.
- **Duplicate `<title>` / `<meta name="description">`:** **`0`**.
- **Robots breakdown:** `1` root (`index: true, follow: true`) · `25` explicit `index: false, follow: false` · `2` group layouts (`index: false, follow: true`) · `12` `(protected)/*` inheriting `index: false, follow: true` · `1` `(auth)/verify-otp` inheriting `index: false, follow: true` · **`11` root-level non-homepage routes inheriting `index: true, follow: true`**.

## 2. Verified Metadata & SEO Findings

| ID | Sev | Location | Existing Issue | Action |
| :--- | :--- | :--- | :--- | :--- |
| **`CNT-SEO-01`** | **P1** | `client/app/opengraph-image.tsx:3,87,97,108-115` | Social share card boasts `"1536d Cosine Vector Retrieval"`, `"Sub-20ms LLM Autocomplete"`, `"250M+"`, `"verified scholar collaboration"`, `"v2.0 Enterprise OS"`. Contradicts calm `HOMEPAGE_DESCRIPTION` in `layout.tsx:50-52`. | `REWRITE` — align headline/subtitle/badges with `HOMEPAGE_TITLE` / `HOMEPAGE_DESCRIPTION`. |
| **`CNT-SEO-02`** | **P1** | `client/app/layout.tsx:65-68` + `11` root routes (`about`, `careers`, `contact`, `disclaimer`, `institution-sso`, `pricing`, `privacy`, `reader`, `status`, `terms`, `welcome`) + `12` `(protected)` routes | `11` non-`/` root routes emit `<meta name="robots" content="index, follow">` AND `23` non-`/` routes emit `alternates.canonical` while `proxy.ts:98` sends HTTP `X-Robots-Tag: noindex, follow`. `(auth)/verify-otp/layout.tsx` omits `robots` (inherits `follow: true`). | `REWRITE` — add explicit `robots: { index: false, follow: true }` (or `false` on `/welcome`, `/institution-sso`, `/verify-otp`), remove non-`/` `alternates.canonical`. |
| **`CNT-SEO-03`** | **P1** | `(protected)/messages/layout.tsx:6`, `discover/layout.tsx:6`, `intelligence/layout.tsx:6`, `(auth)/sign-in/layout.tsx:6`, `(auth)/forgot-password/layout.tsx:6`, `pricing/layout.tsx:6`, `(protected)/billing/layout.tsx:6`, `audit/layout.tsx:6`, `data-management/layout.tsx:6`, `status/layout.tsx:6` | Unsupported/overstated claims in metadata: E2EE messaging, `"Google Scholar"` SSO (real: Google OAuth + ORCID), `"two-factor session credentials"`, `"250M+ verified"`, `"transparent compute pricing"`, `"immutable security event ledgers"`, `"database cluster health"`. | `REWRITE` — align every description to actual implemented flows. |
| **`CNT-SEO-04`** | **P2** | `(auth)/verify-otp/layout.tsx:4`, `(protected)/graph/layout.tsx:6`, `403/layout.tsx:6`, `404/layout.tsx:6`, `error-500/layout.tsx:6`, `workspace/upload/layout.tsx:6`, `agent-reader/layout.tsx:6` | `"Verify Verification Code"`, UK `"visualised"` + `"constellation space"`, `"RBAC permissions"`, `"relational knowledge graph index"`, `"literature artifacts"`, em dash. | `REWRITE` — plain, consistent US-English product copy. |
| **`CNT-SEO-05`** | **P2** | `client/public/manifest.json:2,4,5,8,29-39,55-58` | Name `"Cambium — Enterprise Research Operating System"` vs `layout.tsx` `"Cambium Research"`; `theme_color: "#202920"` vs viewport `#FAF7F0`/`#141E16`; omits existing `192×192`/`512×512` PNGs; SVG labeled `"192x192 512x512"`. | `REWRITE` — sync name/description/theme_color and add PNG icons. |
| **`CNT-SEO-06`** | **P3** | `client/app/layout.tsx:111-133` (JSON-LD) | Valid `WebSite` + `Organization` `@graph`, no fake stats/ratings. | `VERIFY` — confirm `sameAs: ["https://github.com/shaikimthiyas/cambium-research"]` resolves publicly. |
