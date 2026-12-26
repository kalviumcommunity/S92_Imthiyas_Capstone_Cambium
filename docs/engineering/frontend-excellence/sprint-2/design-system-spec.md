# Sprint 2 — Design System & Token Specification

> **Branch:** `engineering/frontend-ux-design-system-excellence` · **Baseline:** `c3b3bef`  
> **Files Updated:** `tokens/cambium.tokens.json`, `client/app/globals.css`, `client/tailwind.config.ts`, `client/app/layout.tsx`, `client/next.config.ts`.

---

## 1. Two-Layer Token Architecture

- **Immutable Primitives (`--prim-*` in `:root`):** Never overridden inside `.dark`. Existing `--color-parchment`/`--color-canopy`/etc. aliases remain wired for backward compatibility while new code uses semantic tokens (`bg-canvas`, `text-ink-primary`, `border-border`, `bg-primary`, `text-primary-foreground`, `bg-destructive`).
- **Semantic Status Tokens:** `--color-semantic-{success,warning,error,info}` now alias directly to `--color-status-*` in both `:root` and `.dark`.
- **Fixed Destructive & Contrast Tokens (`FE-CAN-03`):**
  - `--destructive: var(--color-status-error)` (`#B33D35` light / `#F87171` dark) — restores solid visible `<Button variant="destructive">` in Light Mode.
  - Light `--secondary`: `var(--color-canopy)` (`#3E6248`) with `#FFFFFF` text (`6.44:1` AA pass; replaces `#66866A` `4.05:1`).
  - Dark `--primary`: `#4ADE80` with `--primary-foreground: #0E140F` (`10.71:1` AAA pass).
  - `--color-surface-inverse` (`#293E30` light / `#EDEAE2` dark) and `--color-ink-inverse` (`#FAF7F0` light / `#0E140F` dark).
  - `.profile-*::placeholder` and `.auth-input::placeholder` darkened to `#62685E` (`5.36:1` AA pass).
- **Hygiene Verified:** `:root` `105` custom properties (`0` duplicates), `.dark` `75` custom properties (`0` duplicates), `0` `--color-emerald` leftovers, `0` `#C0BDB5` placeholders, `.animate-drift-1` defined once.

## 2. Canonical Typography Stack (`FE-CAN-11`)

Standardized on the already-loaded `next/font/google` families (removing `globals.css:12-18` clobbering overrides):
- **Interface (`--font-sans`):** `Plus Jakarta Sans` (`400`, `500`, `600`, `700`)
- **Editorial (`--font-serif`):** `Newsreader` (`normal` & `italic`, `400`–`700`)
- **Brand Wordmark (`--font-brand`):** `Manrope` (`500`, `800` — pruned unused weights)
- **Data / Mono (`--font-mono` / `--font-data`):** `JetBrains Mono` (`400`, `500`, `600`)

`tailwind.config.ts` `fontSize` scale aligned to `tokens/cambium.tokens.json`.

## 3. Z-Index Scale & Performance Config

- **6-tier `zIndex` tokens in `tailwind.config.ts`:** `base: 0`, `sticky: 20`, `dropdown: 40`, `modal: 50`, `toast: 70`, `skip-link: 100`.
- **Tailwind shorthand aliases:** `success`, `warning`, `error`, `info`, `parchment-200`, `ink-muted` resolve real CSS-var colors for `ui/badge.tsx` and `Navbar.tsx`.
- **`client/next.config.ts`:** Added `https://www.ebi.ac.uk` & `https://doaj.org` to `connect-src` CSP (`FE-CAN-09`), expanded `optimizePackageImports` (`framer-motion` + 10 `@radix-ui/*` packages), kept `output: "standalone"`, and added `Cache-Control: public, max-age=86400, stale-while-revalidate=604800` for `/landing/:path*` and `/backgrounds/:path*`.
