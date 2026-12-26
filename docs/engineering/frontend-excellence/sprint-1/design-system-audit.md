# Design System & Token Audit

> **Sources Diffed:** `tokens/cambium.tokens.json`, `client/app/globals.css`, `client/tailwind.config.ts`, `client/app/layout.tsx`, `docs/templates/DESIGN_SYSTEM.md`.  
> **Verifier Sign-Off:** `@fe-s1-verifier` (`#40`).

---

## 1. Undefined CSS Variables & Broken Semantic Tokens (`FE-CAN-03` / `FE-DS-01`)

| Token / Variable | Location | Actual State | Impact |
| :--- | :--- | :--- | :--- |
| `--color-semantic-error` | `client/app/globals.css:102` (`--destructive: var(--color-semantic-error)`) | **Undefined, no fallback** (only `--color-status-error` exists at `:43`) | **P1:** `<Button variant="destructive">` (`ui/button.tsx:24`) renders white text on transparent background in Light mode. |
| `--color-semantic-{success,warning,error,info}` | `client/tailwind.config.ts:105-108` | Undefined | Semantic Tailwind utilities evaluate unset. |
| `--color-surface-inverse`, `--color-ink-inverse` | `client/tailwind.config.ts:49,58` | Undefined | Inverse surface/ink utilities evaluate unset. |
| `--color-emerald` | `client/app/globals.css:1174,1179` | Undefined *(has `#4ADE80` fallback)* | **P3** variable hygiene (downgraded by `@fe-s1-verifier` — does not break `::selection`). |
| Undefined Tailwind classes in `ui/badge.tsx:16-24` & `Navbar.tsx:55,103` | `success`, `warning`, `error`, `info`, `bg-parchment-200`, `text-ink-muted` | Not declared in `tailwind.config.ts` | Badges/links lose intended colors. |

## 2. Font Stack Mismatch & CSS Variable Clobbering (`FE-CAN-11` / `FE-DS-02`)

- `client/app/layout.tsx:12-38` loads: `Manrope` (`--font-brand`), `Plus_Jakarta_Sans` (`--font-sans`), `Newsreader` (`--font-serif`), `JetBrains_Mono` (`--font-data`). It **never loads** `Instrument Sans` or `IBM Plex Mono`.
- `client/app/globals.css:14-18` redeclares `--font-sans: 'Instrument Sans', 'Plus Jakarta Sans', ...`, `--font-mono: 'IBM Plex Mono', 'JetBrains Mono', ...`, and `--font-data: var(--font-mono)`, clobbering Next.js's generated CSS vars.
- `tokens/cambium.tokens.json:197-212` & `DESIGN_SYSTEM.md:76-80` reference `Instrument Sans` / `IBM Plex Mono` / `Source Serif 4`.
- **Approved Sprint 2 Decision:** Standardize on already-loaded **`Plus Jakarta Sans`** + **`JetBrains Mono`** + **`Newsreader`** + **`Manrope`**, bind `--font-mono` explicitly, prune unused weights/italic faces, and update `tokens/cambium.tokens.json` to match.

## 3. Raw Hex Sprawl & `!important` Dark-Mode Shim (`FE-CAN-02` / `FE-DS-03`)

- Exact scan across `client/app` + `client/components`: **`13,796` total 6-digit hex occurrences** (`6,572` lines, `151` files, `344` unique hexes; `12,905` Tailwind `-[#xxxxxx]`).
- Top 10 offending files: `page.tsx` (`1,233`), `discover/page.tsx` (`754`), `profile/page.tsx` (`605`), `billing/page.tsx` (`415`), `settings/page.tsx` (`338`), `community/page.tsx` (`327`), `agent-reader/page.tsx` (`286`), `workspace/upload/page.tsx` (`286`), `messages/page.tsx` (`267`), `AuthShowcasePanel.tsx` (`258`).
- Most frequent hexes: `#3E6248` (`1,813`), `#E4DCCB` (`1,701`), `#202920` (`1,636`), `#4ADE80` (`1,032`), `#62685E` (`940`), `#FAF7F0` (`884`).
- `globals.css` carries **`54` `!important` declarations**, including broad class-name dark overrides (`L1051-1143`) and forced `header` backgrounds (`L1145-1154`).

## 4. Duplicate `:root` Vars, Primitive Inversion & Token Drift (`FE-DS-04` / `FE-DS-05`)

- **12 duplicate `:root` declarations** in `globals.css`: `--primary` (`53,90`), `--primary-foreground` (`54,91`), `--secondary` (`55,93`), `--secondary-foreground` (`57,94`), `--muted` (`58,96`), `--muted-foreground` (`59,97`), `--accent` (`60,99`), `--accent-foreground` (`61,100`), `--border` (`62,105`), `--input` (`63,106`), `--ring` (`64,107`), `--radius` (`65,109`).
- **Primitive inversion in `.dark` (`globals.css:128-146`):** Reassigns `--color-parchment` → `#0E140F`, `--color-forest-ink` → `#EDEAE2`, `--color-mineral-sand` → `#131C15`, `--color-limestone` → `#233327`, `--color-canopy` → `#4ADE80`, `--color-deep-moss` → `#18231B`. Keep primitives immutable and swap only semantic tokens!
- **Type-scale drift:** `display-lg` `52px/400` (`tokens`) vs `48px/700` (`tailwind`); `heading-1` `44px/500` vs `32px/700` vs `40px`; `heading-2` `34px/500` vs `24px/600` vs `28px`; `heading-3` `26px/600` vs `18px/600` vs `20px`; `body-default` `16px` vs `15px`.
- **Legacy Vite tokens:** `tailwind.config.ts:50-100,115-120` keeps static light hexes (`surface.2/3`, `ink.2/3`, `line.2`, `navy`, `sage`, `amber`, `crimson`, `iris`, `brand.*`) and `globals.css:854-953` keeps `.profile-*` legacy hexes (incl. `#C0BDB5` placeholder at `1.88:1`).
- **Z-index sprawl:** **`18` distinct tiers** (`z-0` through `z-[10000]`). Target a clean 6-tier scale: `base`, `sticky`, `dropdown`, `modal`, `toast`, `skip-link`.

## 5. Exact Light & Dark Mode Contrast Math (`FE-A11Y-02` / `FE-CAN-02` / `FE-CAN-03`)

- **Light Mode Failures:** `#85877B` (`quiet-stone`, **`533` hits / `76` files**) = `3.41:1` on Parchment, `3.08:1` on Sand, `3.65:1` on White; `#66866A` (`living-algae`, `--secondary` at `globals.css:93-94`) = `4.05:1` w/ white text, `3.79:1` on Parchment; `#C0BDB5` placeholder = `1.88:1`; `#B89A78` (`loam`) = `2.47:1`; `#62685E` on `#E4DCCB` (`limestone`) = `4.21:1`.
- **Dark Mode Live Failures:** `#1F2820` on `#18231B` = **`1.06:1`** (`/privacy`); `#4ADE80` on `#B7B9B7` = **`1.13:1`**; `#FFFFFF` on `#4ADE80` = **`1.74:1`** (`welcome`, `home`, `CookieConsent` dark).
- **Dark Mode Verified Passes:** `#7E8B7B` on `#0E140F` (`5.21:1`), `#131C15` (`4.87:1`), `#18231B` (`4.53:1`); `#A3B899` (`8.77:1`); `#4ADE80` (`10.71:1` on dark canvas).
