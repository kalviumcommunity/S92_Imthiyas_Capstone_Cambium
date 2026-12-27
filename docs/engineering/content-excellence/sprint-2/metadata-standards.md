# Sprint 2 — Metadata & SEO Standards

> **Owner:** `@metadata-claims-owner` · **Status:** `SPRINT 2 SPEC` (Docs only — zero source edits)  
> **Baseline:** `0b2e135` · **Source Audits:** [`metadata-and-seo-audit.md`](../sprint-1/metadata-and-seo-audit.md), [`content-defect-register.md`](../sprint-1/content-defect-register.md) (`CNT-CAN-02`, `CNT-CAN-14`, `CNT-CAN-15`, `CNT-CAN-16`, `CNT-CAN-19`, `CNT-CAN-23`)

---

## 1. Preserved Single-URL Indexing Policy

Cambium Research intentionally indexes **only the canonical homepage (`/`)** in search engines. Sprint 3 **MUST** preserve this policy across every layer:

- `client/app/sitemap.ts:1-14` — emits `${baseUrl}/` **only** (`priority: 1.0`, `changeFrequency: "weekly"`). Do **not** add secondary routes.
- `client/app/robots.ts:1-16` — allows `/`, disallows `["/api/", "/_next/"]`, points to `${baseUrl}/sitemap.xml`. Keep unchanged.
- `client/proxy.ts:90-99` — HTTP `X-Robots-Tag` enforcement:
  - `VERCEL_ENV === "preview"` → `noindex, nofollow` on all matched routes.
  - Production `pathname === "/"` → `index, follow`.
  - Production non-`/` (excluding `/api/`) → `noindex, follow`.
- **HTML/HTTP Alignment Rule:** No non-`/` route may emit `<meta name="robots" content="index, follow">` or a self-referencing `alternates.canonical`, because both contradict `proxy.ts:98` (`X-Robots-Tag: noindex, follow`).

---

## 2. Route Class Metadata Matrix

| Route Class | Routes | `robots` | `alternates.canonical` | `<title>` Pattern | `<meta name="description">` Rules |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Canonical Homepage** | `/` (`client/app/layout.tsx`) | `{ index: true, follow: true }` | `"/"` (ONLY route allowed) | Default `HOMEPAGE_TITLE` (`"Cambium Research — The Research Operating System"`) | `HOMEPAGE_DESCRIPTION` — calm, evidence-first, no metrics, no buzzwords |
| **Public Informational** | `/about`, `/careers`, `/contact`, `/pricing`, `/status` | `{ index: false, follow: true }` *(explicit)* | **OMIT** | Short noun phrase (`"Pricing"`, `"System Status"`, etc.) → template `"%s · Cambium Research"` | 110–155 chars, factual scope only, no SLA/cert/cluster overclaims |
| **Legal Policies** `[REQUIRES LEGAL REVIEW]` | `/privacy`, `/terms`, `/disclaimer` (`page.tsx` metadata exports) | `{ index: false, follow: true }` *(explicit)* | **OMIT** | `"Privacy Policy"`, `"Terms of Service"`, `"Scholarly Disclaimer"` | Neutral description of policy scope; legal approval required before changing substantive meaning |
| **Standalone App / Onboarding** | `/reader`, `/welcome`, `/bookmarks` | `/reader`: `{ index: false, follow: true }`; `/welcome`, `/bookmarks`: `{ index: false, follow: false }` | **OMIT** | Plain module name | No internal DB/vector jargon |
| **Auth Flows** | `(auth)/{sign-in,sign-up,forgot-password,reset-password,verify-otp}`, `/auth`, `/institution-sso` | `{ index: false, follow: false }` *(explicit on every layout including `verify-otp` & `institution-sso`)* | **OMIT** | Action name (`"Sign In"`, `"Verify Code"`, `"Forgot Password"`) | Match real auth only (email/password, Google OAuth, ORCID OAuth, SAML stub — **zero** `"Google Scholar"` SSO, **zero** false `"two-factor session credentials"`) |
| **Protected Workspace** | All 26 `(protected)/*` routes | `{ index: false, follow: false }` *(explicit on all 12 inheriting layouts + keep existing 14)* | **OMIT** | Plain canonical module name (e.g. `"Document Reader"`, `"Citation Graph"`, `"Audit Log"`) | Describe real implemented capability; no E2EE, no Merkle, no immutable ledger, no unattributed `250M+ verified`, no UK spellings, no em dashes |
| **Error & Maintenance** | `/403`, `/404`, `/429`, `/error-500`, `/maintenance` | `{ index: false, follow: false }` | **OMIT** | Short HTTP/state title (`"Access Restricted"`, `"Page Not Found"`, `"Temporary Error"`) | Plain user-facing explanation; no `RBAC`, no `relational knowledge graph index`, no `artifacts` |

> **Canonical Title Template:** `client/app/layout.tsx:58` keeps `template: "%s · Cambium Research"`. Keep `<title>` under 60 chars combined and `<meta name="description">` concise (110–155 chars, active voice, US English, no em dashes, no `//`, no internal stack/jargon terms).

---

## 3. Exact Audit Remediation Scope (`CNT-CAN-16` / `CNT-SEO-02`)

### 3.1 The 11 Root Non-`/` Routes + `(auth)/verify-otp` Requiring Explicit `robots`

| File | Current `robots` | Current `canonical` | Sprint 3 Change |
| :--- | :--- | :--- | :--- |
| `client/app/about/layout.tsx` | Missing (inherits `index, follow`) | `"/about"` | Add `robots: { index: false, follow: true }`; remove `alternates` |
| `client/app/careers/layout.tsx` | Missing (inherits `index, follow`) | `"/careers"` | Add `robots: { index: false, follow: true }`; remove `alternates` |
| `client/app/contact/layout.tsx` | Missing (inherits `index, follow`) | `"/contact"` | Add `robots: { index: false, follow: true }`; remove `alternates` |
| `client/app/pricing/layout.tsx` | Missing (inherits `index, follow`) | `"/pricing"` | Add `robots: { index: false, follow: true }`; remove `alternates` + rewrite description (`CNT-SEO-03`) |
| `client/app/status/layout.tsx` | Missing (inherits `index, follow`) | `"/status"` | Add `robots: { index: false, follow: true }`; remove `alternates` + rewrite description (`CNT-SEO-03`) |
| `client/app/reader/layout.tsx` | Missing (inherits `index, follow`) | `"/reader"` | Add `robots: { index: false, follow: true }`; remove `alternates` |
| `client/app/welcome/layout.tsx` | Missing (inherits `index, follow`) | `"/welcome"` | Add `robots: { index: false, follow: false }`; remove `alternates` |
| `client/app/institution-sso/layout.tsx` | Missing (inherits `index, follow`) | `"/institution-sso"` | Add `robots: { index: false, follow: false }`; remove `alternates` |
| `client/app/privacy/page.tsx` | Missing (inherits `index, follow`) | `"/privacy"` | Add `robots: { index: false, follow: true }`; remove `alternates` `[REQUIRES LEGAL REVIEW]` |
| `client/app/terms/page.tsx` | Missing (inherits `index, follow`) | `"/terms"` | Add `robots: { index: false, follow: true }`; remove `alternates` `[REQUIRES LEGAL REVIEW]` |
| `client/app/disclaimer/page.tsx` | Missing (inherits `index, follow`) | `"/disclaimer"` | Add `robots: { index: false, follow: true }`; remove `alternates` `[REQUIRES LEGAL REVIEW]` |
| `client/app/(auth)/verify-otp/layout.tsx` | Missing (inherits `noindex, follow`) | None | Add `robots: { index: false, follow: false }`; fix `"Verify Verification Code"` → `"Verify Code"` |

### 3.2 The 12 `(protected)` Layouts Requiring `alternates.canonical` Removal + Explicit `robots`

Set `robots: { index: false, follow: false }` and delete `alternates: { canonical: ... }` in all 12 files:
- `client/app/(protected)/agent-reader/layout.tsx` *(also rewrite copy — `CNT-SEO-04`)*
- `client/app/(protected)/changelog/layout.tsx`
- `client/app/(protected)/community/layout.tsx`
- `client/app/(protected)/compliance/layout.tsx`
- `client/app/(protected)/discover/layout.tsx` *(also rewrite copy — `CNT-SEO-03`)*
- `client/app/(protected)/graph/layout.tsx` *(also rewrite copy — `CNT-SEO-04`)*
- `client/app/(protected)/help/layout.tsx`
- `client/app/(protected)/intelligence/layout.tsx` *(also rewrite copy — `CNT-SEO-03`)*
- `client/app/(protected)/opportunities/layout.tsx`
- `client/app/(protected)/peer-review/layout.tsx`
- `client/app/(protected)/portfolio/layout.tsx`
- `client/app/(protected)/publications/layout.tsx`

> **Canonical Count Check:** `1` root (`/` — KEEP) + `8` root layouts + `3` legal `page.tsx` + `12` `(protected)` layouts = `23` non-`/` canonicals removed. Exact match to Sprint 1 `CNT-SEO-02`.

---

## 4. Open Graph Social Card Alignment (`client/app/opengraph-image.tsx` — `CNT-SEO-01`)

Replace drifting marketing/infra copy so the OG image matches `client/app/layout.tsx:49-51` (`HOMEPAGE_TITLE` & `HOMEPAGE_DESCRIPTION`). Shared constants can be exported from a tiny `client/lib/site-metadata.ts` (optional) or duplicated verbatim.

| Slot (`opengraph-image.tsx`) | Existing | Approved Replacement |
| :--- | :--- | :--- |
| `export const alt` (`:3`) | `"CAMBIUM RESEARCH — The Enterprise Research Operating System"` | `"Cambium Research — The Research Operating System"` |
| Top-right badge (`:75`) | `"v2.0 Enterprise OS"` | `"Research Platform"` |
| Headline (`:91`) | `"The Enterprise Operating System for Modern Scholarship."` | `"Your research world, connected."` *(preserves homepage hero headline)* |
| Subtitle (`:101`) | `"Aggregating 250M+ open publications, global funding calls, and verified scholar collaboration into a single living canvas."` | `"Discover scholarly literature, research opportunities, academic connections, and research workflows in one connected environment."` |
| Bottom pills (`:116-118`) | `• OpenAlex & arXiv Mesh` / `• 1536d Cosine Vector Retrieval` / `• Sub-20ms LLM Autocomplete` | `• OpenAlex & Europe PMC` / `• Grants & Calls for Papers` / `• Citation & Topic Graph` |
| URL (`:127`) | `"cambium-research.vercel.app"` | Keep `"cambium-research.vercel.app"` *(or derive from `NEXT_PUBLIC_SITE_URL` hostname)* |

**Prohibited in OG card:** `1536d`, `768-dim`, `pgvector`, `Sub-20ms`, `LLM Autocomplete`, `v2.0 Enterprise OS`, `verified scholar collaboration`, unattributed `250M+`.

---

## 5. Web App Manifest Sync (`client/public/manifest.json` — `CNT-SEO-05`)

Verified existing PNG files in `client/public/public_logo/`: `cambium-icon-192.png` (`38,233 B`), `cambium-icon-512.png` (`193,507 B`), `apple-touch-icon.png` (`34,501 B`).

| Field | Existing (`manifest.json`) | Approved Replacement |
| :--- | :--- | :--- |
| `name` (`:2`) | `"Cambium — Enterprise Research Operating System"` | `"Cambium Research"` |
| `description` (`:4`) | `"AI-Powered Research Opportunity Discovery and Intelligence Platform for Global Scholarship"` | `"Discover scholarly literature, research opportunities, and academic connections in one workspace."` |
| `theme_color` (`:8`) | `"#202920"` | `"#FAF7F0"` *(matches light `viewport.themeColor` in `layout.tsx:42`)* |
| `icons` (`:11-39`) | SVGs labeled `"192x192 512x512"`, zero PNG entries | Keep `favicon.svg` (`sizes: "any"`, `type: "image/svg+xml"`), add `cambium-icon-192.png` (`192x192`, `image/png`) and `cambium-icon-512.png` (`512x512`, `image/png`); fix `cambium-logo-{dark,light}.svg` sizes to `"any"` (or remove duplicate logo icons) |
| `shortcuts[0]` (`:44`) | `"Discover active research grants and CFPs"` | `"Browse research grants and calls for papers"` |
| `shortcuts[1]` (`:50`) | `"2D relational knowledge constellation"` | `"Explore citation and topic relationships"` |
| `shortcuts[2]` (`:55-58`) | `"IRB Compliance"` / `"Institutional Review Board protocol workspace"` | `"Compliance"` / `"Track ethics and IRB protocol drafts"` |

---

## 6. JSON-LD Structured Data Honesty Note (`client/app/layout.tsx:108-133` — `CNT-SEO-06`)

- Existing `@graph` defines valid `WebSite` and `Organization` entities using `HOMEPAGE_DESCRIPTION`, with **zero** fabricated `aggregateRating`, fake user counts, fake reviews, or fake pricing offers.
- **Verification action required (`NOT VERIFIED` in Sprint 1/2):** Confirm in a live browser/network check during Sprint 3 QA that `sameAs: ["https://github.com/shaikimthiyas/cambium-research"]` returns HTTP `200` publicly (not `404` or private repo). If it does not resolve publicly, remove `sameAs` until the public repository URL is live.
- Do **not** add `SoftwareApplication` ratings or `FAQPage` claims unless backed by real, visible page content.
