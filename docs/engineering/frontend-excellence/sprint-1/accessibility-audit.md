# WCAG 2.2 AA Accessibility Audit

> **Live Scans:** `66` `@axe-core/playwright` scans (`wcag2a/aa, wcag21a/aa, wcag22aa`) across `22` public/auth/legal/error routes (`375L`, `1440L`, `1440D`) = **`769` total violation nodes**.  
> **Source Scans:** All `232` `.tsx` files across `client/app` & `client/components`.  
> **Note:** Full WCAG compliance is **not** claimed; authenticated protected routes, NVDA/VoiceOver walkthroughs, 200% zoom reflow, and Windows High Contrast remain `NOT VERIFIED`.

---

## 1. Live Axe Violation Breakdown (`66` Scans = `769` Nodes)

| Rule ID | Impact | Nodes | Top Affected Routes & Selectors |
| :--- | :---: | ---: | :--- |
| `color-contrast` | serious | **713** | `/privacy` dark (`140n`, `1.06:1`), `/terms` dark (`129n`), `/` light (`70n@1440`, `52n@375`), `/disclaimer` dark (`49n`), `/about` light (`30n`) & dark (`15n`), `/careers` dark (`15n`), `#FFFFFF` on `#4ADE80` (`1.74:1`), `#85877B` (`3.08–3.65:1`). |
| `label-content-name-mismatch` | serious | **30** | `/` `Step 1..7` buttons (`7n` × 3 scans), `.auth-submit-btn` on `/auth`, `/sign-in`, `/sign-up`. |
| `aria-toggle-field-name` | serious | **9** | `/welcome` `3×` `[role="checkbox"]` cards. |
| `nested-interactive` | serious | **9** | `/welcome` `3×` clickable row cards wrapping nested controls. |
| `scrollable-region-focusable` | serious | **8** | `/` `.scrollbar-thin.overflow-x-auto` & `pre`, `/status` `.bg-[#202920]`, `/institution-sso` `.max-h-[360px]`. |

## 2. Source-Verified Accessibility Defects (`FE-A11Y-01` – `FE-A11Y-12`)

- **`FE-A11Y-01` (`P1`, `FAIL`):** `(protected)/layout.tsx:35` uses `<div id="main-content">` (no `<main>`). `0` `<main>` on `/careers`, `/welcome`, `/404`, `/error-500`. Missing `#main-content` skip-link target on `LegalViewer`, `/pricing`, `/status`, `/maintenance`, `/403`, `/429`, `/institution-sso`, `/bookmarks`, `/reader`, `error.tsx`, `not-found.tsx`, `global-error.tsx`.
- **`FE-A11Y-02` (`P1`, `FAIL`):** Light-mode `text-[#85877B]` (**`533` hits / `76` files**, `3.08–3.65:1`), `--secondary: var(--color-moss-500)` (`#66866A` at `globals.css:93-94`, `4.05:1` w/ white text), `.profile-input::placeholder` `#C0BDB5` (`1.88:1`), `#B89A78` (`2.47:1`). *(Dark mode neutral tokens verified `PASS`: `#7E8B7B` `4.53–5.21:1`, `#A3B899` `8.77:1`.)*
- **`FE-A11Y-03` (`P1`, `FAIL`):** **`61` non-interactive elements** (`<div>`/`<span>`/`<article>`) have `onClick` without `role`, `tabIndex`, or `onKeyDown` (top: `discover/page.tsx` `16`, `opportunities/page.tsx` `6`, `welcome/page.tsx` `4`, `notifications/page.tsx` `3`, `page.tsx` `3`, `conflict-modal.tsx` `3`).
- **`FE-A11Y-04` (`P1`, `FAIL`):** Missing focus trap/return and/or `role="dialog"` on `MobileNavigation.tsx:135-145`, `InstitutionalSsoModal.tsx:108-112`, `OrcidLoginModal.tsx:177-181`, `shortcuts-modal.tsx:104-116`, `command-palette.tsx:690-705`, `GlobalRagAssistant.tsx`.
- **`FE-A11Y-05` (`P1`, `FAIL`):** `GlobalSidebar.tsx:434,480` nests `<button aria-label="Sign out">` inside `<Link href="/profile">`; expand only via `onMouseEnter`/`onMouseLeave` (`:177`); Pin button lacks `aria-label`/`aria-pressed` (`:199`); collapsed nav links lack `aria-label`/`aria-current`.
- **`FE-A11Y-06` (`P2`, `FAIL`):** Heading skips on 14 routes + `CookieConsent.tsx:62` `<h3>` causes `h1→h3` on 7 routes + `(protected)/error.tsx:31` renders `<h2>` with no `<h1>`.
- **`FE-A11Y-07` (`P2`, `FAIL`):** Repo-wide only `5` `aria-invalid`, `5` `aria-describedby`, `0` `aria-required`. `/contact` omits all three on empty-submit validation; placeholder-only inputs on `/institution-sso`, `/403`, and `LegalViewer` filter.
- **`FE-A11Y-08` (`P2`, `PARTIAL`):** `LegalViewer.tsx:174-226` tabs lack `tablist`/`tab`/`aria-selected`; `ThemeToggle` lacks arrow-key roving tabindex and `aria-label`.
- **`FE-A11Y-09` (`P2`, `PARTIAL`):** Decorative `<canvas>`/`<svg>` on `error.tsx`/`not-found.tsx` lack `aria-hidden="true"`; icon-only buttons on `discover/page.tsx:404,831` & `reader/page.tsx:1259,1268` lack `aria-label`. *(Positive: `26/26` `<img>` tags have `alt` attributes.)*
- **`FE-A11Y-10` (`P2`, `PARTIAL`):** `8` public/legal/error routes have `0` `dark:` classes and rely on fragile `globals.css:1051-1143` `!important` shims.
- **`FE-A11Y-11` (`P3`, `PARTIAL`):** Inline `focus:outline-none focus:ring-1` overrides hide the stronger 2px+2px global `:focus-visible` ring (`dialog.tsx:41`, `contact`, `LegalViewer`, `shortcuts-modal`).
- **`FE-A11Y-12` (`P3`, `PASS` w/ note):** `prefers-reduced-motion` implemented globally in `globals.css:1230-1248`, `MotionProvider`, `gsap-utils.ts`, and canvas backgrounds; `aria-live` (`8`), `role="alert"` (`18`), `role="status"` (`12`).
