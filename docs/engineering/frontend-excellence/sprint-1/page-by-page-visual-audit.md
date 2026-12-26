# Page-by-Page Visual & Live Browser Audit

> **Live Target:** `https://cambium-research.vercel.app` (unauthenticated read-only Chromium 1260 + `@axe-core/playwright` `wcag2a/aa, wcag21a/aa, wcag22aa`)  
> **Evidence Folder:** `docs/engineering/frontend-excellence/sprint-1/screenshots/` (`62` files / `52.8 MB`: `55/56` key-route full-page PNGs + `3` interaction PNGs + `4` JSON reports; `home-768x1024-light.png` timed out at `25s`).  
> **Authenticated protected routes (`#25`–`#50`):** `28/28` return clean `307` → `/sign-in?redirect=...&notice=auth_required`. Runtime screenshots for protected routes are `NOT VERIFIED` (no prod creds used).

---

## 1. Live Public / Auth / Legal / Error Matrix (`22` Routes × `7` Viewports/Themes = `154` Cells)

- **Horizontal overflow (`scrollWidth > innerWidth`):** `0 / 154` (`PASS`)
- **Hydration warnings / `pageerror`:** `0 / 154` (`PASS`)
- **Total Axe WCAG 2.2 AA violations across `66` scans:** **`769` nodes** (`color-contrast`: `713`, `label-content-name-mismatch`: `30`, `aria-toggle-field-name`: `9`, `nested-interactive`: `9`, `scrollable-region-focusable`: `8`).

| Route | HTTP | `<main>` | `#main-content` | `h1` | Heading Skip | Axe `375L` | Axe `1440L` | Axe `1440D` | Status | Key Visual / Live Notes |
| :--- | ---: | :---: | :---: | :---: | :--- | :---: | :---: | :---: | :---: | :--- |
| `/` | `200` | Y(1) | Y | 1 | none | 3r/61n | 3r/78n | 3r/21n | `FAIL` | Hero headline/`250M+`/butterfly **bleed above `CookieConsent`**; 9 console errors (`europepmc`/`doaj` CSP block + OpenAlex `429`); `Profile.png` `naturalWidth === 0` at `1366`/`1440D`/`1920`. |
| `/about` | `200` | Y(1) | Y | 1 | `h2→h4` | 1r/30n | 1r/30n | 1r/15n | `FAIL` | Light `30n` & dark `15n` contrast; shim masks `bg-white` (`about-1440x900-dark.png`). |
| `/pricing` | `200` | Y(1) | N | 1 | `h1→h3` | 1r/3n | 1r/3n | 0r/0n | `PARTIAL` | Missing `#main-content`; heading skip `h1→h3→h2`. |
| `/contact` | `200` | Y(1) | Y | 1 | none | 1r/8n | 1r/8n | 1r/1n | `PARTIAL` | `0` `aria-invalid`/`required` on empty submit; contrast gaps. |
| `/careers` | `200` | N(0) | N | 1 | none | 1r/10n | 1r/10n | 1r/15n | `FAIL` | Missing `<main>` landmark & `#main-content`; dark contrast `15n`. |
| `/privacy` | `200` | Y(1) | N | 1 | none | 1r/9n | 1r/11n | **1r/140n** | `FAIL` | Unshimmed dark hexes: **`1.06:1`** (`#1F2820` on `#18231B`) & **`1.13:1`** (`#4ADE80` on `#B7B9B7`). Placeholder-only filter input. |
| `/terms` | `200` | Y(1) | N | 1 | none | 1r/3n | 1r/5n | **1r/129n** | `FAIL` | Same `LegalViewer` dark contrast failure + missing `#main-content`. |
| `/disclaimer` | `200` | Y(1) | N | 1 | none | 1r/4n | 1r/6n | **1r/49n** | `FAIL` | Same `LegalViewer` dark contrast failure + missing `#main-content`. |
| `/status` | `200` | Y(1) | N | 1 | none | 2r/6n | 1r/5n | 1r/6n | `FAIL` | Live **`GET /404?_rsc`** 404 prefetch console error; scrollable region not focusable. |
| `/institution-sso` | `200` | Y(1) | N | 1 | `h1→h4` | 2r/3n | 2r/3n | 1r/1n | `FAIL` | Missing `#main-content`; 2 placeholder-only inputs; `h1→h4` skip. |
| `/maintenance` | `200` | Y(1) | N | 1 | `h1→h3`* | 1r/4n | 1r/4n | 0r/0n | `PARTIAL` | Missing `#main-content`; `CookieConsent` `<h3>` skip. |
| `/welcome` | `200` | N(0) | N | 1 | `h1→h3`* | 3r/12n | 3r/12n | 3r/7n | `FAIL` | Missing `<main>`; **white text on `#4ADE80` (`1.74:1`)** in `welcome-1440x900-dark.png`; `aria-toggle-field-name` (9n) + `nested-interactive` (9n). |
| `/auth` | `200` | Y(1) | Y | 1 | none | 2r/5n | 2r/5n | 1r/1n | `PARTIAL` | `.auth-submit-btn` `label-content-name-mismatch`. |
| `/sign-in` | `200` | Y(1) | Y | 1 | none | 2r/5n | 2r/5n | 1r/1n | `FAIL` | **`CookieConsent` covers `"Sign in"` & intercepts `"Create account"` clicks** (`interaction-signin-cookie-obstruction-1440x900-light.png`). |
| `/sign-up` | `200` | Y(1) | Y | 1 | none | 2r/7n | 2r/7n | 1r/1n | `FAIL` | `.auth-submit-btn` `label-content-name-mismatch`; `CookieConsent` overlap risk. |
| `/forgot-password` | `200` | Y(1) | Y | 1 | `h1→h3`* | 1r/3n | 1r/3n | 0r/0n | `PARTIAL` | `CookieConsent` `<h3>` skip. |
| `/verify-otp` | `200` | Y(1) | Y | 1 | `h1→h3`* | 1r/3n | 1r/3n | 0r/0n | `PARTIAL` | `CookieConsent` `<h3>` skip. *(Positive: OTP inputs carry `aria-label="Digit X of 6"`.)* |
| `/reset-password` | `200` | Y(1) | Y | 1 | `h1→h3`* | 1r/3n | 1r/3n | 0r/0n | `PARTIAL` | `CookieConsent` `<h3>` skip; 3 conditional `<h1>` branches in source. |
| `/403` | `200` | Y(1) | N | 1 | none | 0r/0n | 0r/0n | 1r/1n | `PARTIAL` | Fake `"Access Request Sent"` form (`FE-CAN-07`); placeholder-only textarea. |
| `/404` | `404` | N(0) | N | 1 | `h1→h3`* | 0r/0n | 0r/0n | 0r/0n | `PARTIAL` | Missing `<main>` landmark. |
| `/429` | `200` | Y(1) | N | 1 | none | 0r/0n | 0r/0n | 1r/1n | `PARTIAL` | `"View Plan Options"` fabricates NIH Grant `R01-EB034912` token burst (`FE-CAN-07`). |
| `/error-500` | `200` | N(0) | N | 1 | `h1→h3`* | 0r/0n | 0r/0n | 0r/0n | `PARTIAL` | Missing `<main>`; logs `[Cambium Route Error]`. |

*\*`h1→h3` caused globally by `CookieConsent.tsx:62` rendering `<h3>Privacy & Cookie Notice (v2026-11)</h3>`.*

---

## 2. Source-Inspected Route-Group Highlights (Protected Routes `#25`–`#50`)

- **Community & Collaboration (`/community`, `/messages`, `/notifications`, `/workspace`, `/workspace/upload`, `/peer-review`, `/lab`, `/portfolio`, `/profile`, `/data-management`):** Highest defect concentration — `/community` has fake BibTeX copy (`:1177`), Stanford/Harvard Elena Vance contradiction + `"PRD Scope:"` meta-copy (`:164,432-433,1363-1366`), blank empty state (`:908`), unconfirmed moderation (`:1256`), and 4 hand-rolled modals/drawers lacking `useAccessibleModal`. `/workspace` has unconfirmed single-click deletes/revokes, `ui/citation-modal.tsx` fake CrossRef verification, and a no-op checkbox (`:2792`).
- **Discovery & AI (`/dashboard`, `/opportunities`, `/discover`, `/publications`, `/grants`, `/graph`, `/intelligence`, `/agent-reader`, `/reader`, `/bookmarks`, `/os`):** `/bookmarks` and `/reader` sit outside `(protected)/`; `discover/page.tsx` has 16 clickable non-buttons and 754 raw hexes; `grants/page.tsx` has 0 `dark:` utilities (partially masked by `!important` shim).
- **Admin, Settings & Support (`/settings`, `/billing`, `/audit`, `/compliance`, `/observability`, `/help`, `/changelog`):** `observability` lacks `layout.tsx`; `settings/page.tsx` hardcodes `/Profile.png` at `:2235`, missing `aria-label` on mobile menu button (`:2220`), and falls back to `"Dr. Scholar"` / `"MIT CSAIL"` on GDPR export (`:763-766`); `audit`/`compliance`/`changelog` rely on fragile `!important` dark shims.

*(Correction by `@fe-s1-verifier`: `globals.css:1051-1143` `!important` shims DO remap `bg-white` and `text-[#202920]` in dark mode on routes with `0 dark:` classes, so cards are not stark white — the real P1s are unshimmed hexes like `LegalViewer` `1.06:1`, `#FFFFFF` on `#4ADE80` `1.74:1`, and shim fragility.)*
