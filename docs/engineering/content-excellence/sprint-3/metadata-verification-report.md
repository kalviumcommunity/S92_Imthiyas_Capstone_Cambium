# Sprint 3 — Metadata & Single-URL Indexing Verification Report

> **Verifier:** `@content-s3-verifier` · **Reference:** `sprint-2/metadata-standards.md` · **Live Port Checked:** `3100` (port `3000` untouched)

---

## 1. Static Source Audit

| Check | Expected | Verified Result | Status |
| :--- | :--- | :--- | :---: |
| `client/app/sitemap.ts` | Emits `/` only | Verified by `26-content-policy-regression.spec.ts` and live `/sitemap.xml` (`1` URL: `https://cambium-research.vercel.app/`). | **PASS** |
| Non-root `layout.tsx` `robots` | `48/48` declare explicit `robots` | `MISSING_ROBOTS=0`. Legal pages (`privacy`, `terms`, `disclaimer`) verified directly on disk (`robots: { index: false, follow: true }`). | **PASS** |
| Non-root `layout.tsx` `alternates.canonical` | `0` | Independently verified via PowerShell: `NON-ROOT CANONICAL COUNT = 0`. | **PASS** |
| Root `client/app/layout.tsx` vs `client/app/page.tsx` | Canonical ONLY on `/` (no inheritance leak) | Independently verified on disk: `client/app/layout.tsx` has **no** `alternates.canonical`; Server Component wrapper `client/app/page.tsx:4-8` exports `alternates: { canonical: "/" }` wrapping `HomePageClient.tsx`. | **PASS** |
| `client/proxy.ts:93-105` | Header matches HTML `<meta name="robots">` | Emits `index, follow` on `/`, `noindex, nofollow` on `/welcome`, `/verify-otp`, `/institution-sso`, and `noindex, follow` on other non-API routes. | **PASS** |
| `client/app/opengraph-image.tsx` | Matches `HOMEPAGE_TITLE` / `HOMEPAGE_DESCRIPTION`, zero jargon | Verified directly: `"Your research world, connected."`, `"Research Platform"`, `OpenAlex & Europe PMC`, `Grants & Calls for Papers`, `Citation & Topic Graph`. Live `200 image/png` (`62,133` B). | **PASS** |
| `client/public/manifest.json` | Synced `name`, `description`, `theme_color`, PNG icons | Verified directly: `Cambium Research`, `#FAF7F0`, `cambium-icon-192.png` (`200`, `38,233` B), `cambium-icon-512.png` (`200`, `193,507` B), SVG `sizes: "any"`. | **PASS** |
| `messages/layout.tsx` | No E2EE, explicit `robots` | Verified directly: `"authenticated direct messaging"`, `robots: { index: false, follow: false }`. | **PASS** |
| JSON-LD `sameAs` (`layout.tsx:131`) | Publicly resolves HTTP `200` | `https://github.com/shaikimthiyas/cambium-research` — **NOT VERIFIED** live. | **DEFERRED** |

---

## 2. Live `PORT=3100` HTTP & HTML Verification (Post-Fix `#93`)

| Route | HTTP | `X-Robots-Tag` Header | HTML `<meta name="robots">` | HTML `<link rel="canonical">` | Verdict |
| :--- | :---: | :--- | :--- | :--- | :---: |
| `/` | `200` | `index, follow` | `index, follow` | `https://cambium-research.vercel.app` (`1`) | **PASS** |
| `/pricing` | `200` | `noindex, follow` | `noindex, follow` | **0** | **PASS** |
| `/about` | `200` | `noindex, follow` | `noindex, follow` | **0** | **PASS** |
| `/welcome` | `200` | `noindex, nofollow` | `noindex, nofollow` | **0** | **PASS** |
| `/verify-otp` | `200` | `noindex, nofollow` | `noindex, nofollow` | **0** | **PASS** |
| `/institution-sso` | `200` | `noindex, nofollow` | `noindex, nofollow` | **0** | **PASS** |
| `/sitemap.xml` | `200` | — | — | `1` URL (`https://cambium-research.vercel.app/`) | **PASS** |
| `/manifest.json` | `200` | — | — | `7/7` icons live | **PASS** |
| `/opengraph-image` | `200` | — | — | `image/png`, `62,133` B | **PASS** |

*Server cleanup confirmed (`PORT_3100_STILL_LISTENING: False`).*
