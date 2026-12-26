# Sprint 2 — Regression, Build & Asset Delta Report

> **Independent Sign-Off:** `@fe-s2-verifier` (`#48`) — `CONDITIONAL PASS` blocker (`sync-logos.mjs`) **FIXED & CLOSED** by coordinator immediately after `#48`.

---

## 1. Automated Verification Results

| Check | Result |
| :--- | :--- |
| `npx tsc -p client/tsconfig.json --noEmit` | **`PASS`** (`EXIT 0`) |
| `npm --prefix client run lint` | **`PASS`** (`EXIT 0`, `0` errors, `0` warnings) |
| `npm --prefix client run build` | **`PASS`** (`EXIT 0`, `59/59` static pages) |
| `npm run test:jest -- --silent` | **`PASS`** (`25/25` suites, `153/153` tests, incl. `25-ws3-frontend-workflows.spec.ts`) |
| `node scripts/docs/verify-docs.mjs` | **`PASS`** (`41` files, `0` errors) |
| `node client/scripts/sync-logos.mjs` | **`PASS`** (zero `cambium-emblem*.png` restored) |

## 2. Bundle & Asset Delta vs Sprint 1

| Metric | Sprint 1 Baseline | Sprint 2 Final | Delta |
| :--- | ---: | ---: | ---: |
| `.next` JS chunks | `104` / `3,660.6 KB` | `106` / `3,688.8 KB` | `+28.2 KB` (`+0.77%`) |
| `.next` CSS chunks | `2` / `220.8 KB` | `2` / `222.4 KB` | `+1.6 KB` (`+0.72%`) |
| `client/public/` | `58` files / `15.33 MB` | **`47` files / `5.96 MB`** | **`-9.37 MB` (`-61.1%`)** |
| `Profile.png` | `2,483,829 B` | `145,499 B` | **`-94.1%`** |
| `monarch-butterfly.png` | `484,950 B` | `30,849 B` | **`-93.6%`** |
| `dandelion-puffball.png` | `308,509 B` | `36,114 B` | **`-88.3%`** |

## 3. Verifier Blocker Closure & Minor Carry-Overs to Sprint 3

- **CLOSED (`FE-CAN-10`):** Removed 5 `cambium-emblem*.png` entries from `client/scripts/sync-logos.mjs:58-62` and deleted all 15 zero-ref copies (`client/public_logo/`, `client/public/`, `client/public/public_logo/`); verified `sync-logos.mjs` leaves `client/public/` at **`47` files / `5.96 MB`**.
- **Carry-overs to Sprint 3:**
  - `shortcuts-modal.tsx:129-220` inner dark classes & `text-[#85877B]` cleanup
  - `PrivacyContent.tsx:133` (`bg-[#DCE6D7]/40`) & `:265` (`bg-amber-50/60`) + live Axe dark verification across all legal pages
  - Live Playwright re-audit on Sprint 3 (confirming `CookieConsent` obstruction gone, `LegalViewer` `0` contrast failures, `375px` dock label widths, and authenticated protected-route runtime checks if creds/local API available)
  - Page-level Sprint 3 scope: `FE-CAN-07` (`/community`, `/403`, `/429`), `FE-CAN-08` (`DestructiveModal` wiring), `FE-CAN-12` (`dvh` & monolith splits), `FE-CAN-13`, `FE-CAN-17`.
