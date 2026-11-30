# Cambium Research — 14-Day Sprint Baseline & Prioritized Backlog

**Captured Date**: `2026-11-30`  
**Branch**: `maintenance/14-day-engineering-sprint` (cut from `main` @ `384ed84`)  
**Git Author**: `shaikimthiyas <shaik.imthiyas.t@gmail.com>`  
**Remotes**: `kalviumcommunity/S92_Imthiyas_Capstone_Cambium` (`origin`) & `shaikimthiyas/cambium-research` (`personal`) via `all`

---

## 1. Execution Environment & Autonomous Capability Assessment

| Check | Status | Notes |
| :--- | :--- | :--- |
| Local shell & Node builds (`tsc`, `next build`, `eslint`) | `PASS` | Executed cleanly across `server/` and `client/`. |
| Automated unit/security/E2E runners (Vitest, Jest, Playwright Chromium) | `PASS` | Vitest (`39` files), Jest (`10` suites), Playwright Chromium available. |
| Git commits & dual-remote pushes (`all`) | `PASS` | Push access verified across both GitHub accounts. |
| `gh` CLI PR creation | `NOT INSTALLED` | `gh` binary absent; consolidated PR must be opened via GitHub web Compare URL. |
| Multi-day unattended background scheduling | `SESSION-BOUND ONLY` | IDE cron triggers do not persist across server restarts, PC sleep, or exam-period reboots. Each day runs strictly when active without simulating elapsed days or backdating commits. |

---

## 2. Day 01 Measured Verification Baseline

| Gate | Command | Result | Observed Evidence |
| :--- | :--- | :--- | :--- |
| Server TypeScript Build | `npm --prefix server run build` | `PASS` | `tsc` exit code `0`. |
| Server Unit, Security & Integration Tests | `npm --prefix server run test` | `PASS` | `39 passed (39)` test files, `186 passed (186)` tests (`68.44s`). |
| Root Monorepo Unit Tests | `npm run test:jest` | `PASS` | `10 passed, 10 total` suites, `87 passed, 87 total` tests (`2.707s`). |
| Client ESLint | `npm --prefix client run lint` | `PASS` (3 warnings) | `0` errors; `3` pre-existing warnings (`graph/page.tsx:197`, `opportunities/page.tsx:688`, `ProposalDraftsDesk.tsx:208`). |
| Client Next.js Production Build | `npm --prefix client run build` | `PASS` | `57` routes compiled (`6.8s` build, `4.9s` TypeScript, `2.1s` static generation). |
| Client Bundle Secret Hygiene | `node scripts/verify-client-bundle-secrets.mjs` | `PASS` | `0` leaks across `client/` and env examples. |
| Responsive Landing Viewport Probe (`/`) | Playwright Chromium vs live Vercel (`384ed84`) | `PARTIAL` | `tablet-768`: `scrollWidth=774` vs `innerWidth=768` (`+6px` horizontal overflow). Mobile `320px`/`375px` hide/crush un-responsive inner grids under `overflow-hidden`. |

---

## 3. Prioritized Engineering Backlog (`P0` – `P4`)

### P0 — Critical Security, Data Integrity & Auth Boundaries
- *(No open P0 regressions detected at Day 01 baseline; Day 05 & Day 13 will verify remaining protected routes and RLS/upload boundaries.)*

### P1 — Broken Core Functionality & Integration Gaps
- **BKLG-P1-01**: Audit remaining `(protected)` route interactions (`billing`, `data-management`, `community`, `workspace`, `discover`) for client-only `setTimeout` state simulations lacking real API persistence (target: Day 03–04).

### P2 — Responsive Defects & Significant UX Issues
- **BKLG-P2-01 (High)**: [`client/app/page.tsx`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/client/app/page.tsx#L1166-L3823) uses 7 non-collapsing inline `gridTemplateColumns` / `minmax(320px/340px)` styles (lines `1166`, `1995`, `2311`, `2416`, `2574`, `2657`, `3823`) causing `+6px` overflow at `768px` and crushed/unreadable 2–5 column layouts on `320px`–`768px` viewports (target: Day 02).
- **BKLG-P2-02 (High)**: [`client/app/(protected)/intelligence/page.tsx`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/client/app/%28protected%29/intelligence/page.tsx#L936) (and `loading.tsx:104`) renders a permanent `w-[280px] min-w-[280px] shrink-0` right inspector sidebar without mobile collapse (`hidden lg:flex`), crushing mobile viewports (target: Day 02).
- **BKLG-P2-03 (Medium)**: [`client/app/(protected)/dashboard/page.tsx`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/client/app/%28protected%29/dashboard/page.tsx#L529) (and `loading.tsx:14`) renders `min-w-[220px] shrink-0` action controls in the top header that crowd narrow `< 430px` screens (target: Day 02).

### P3 — Accessibility, Lint Hygiene & Performance
- **BKLG-P3-01**: Resolve 3 ESLint warnings (`graph/page.tsx:197`, `opportunities/page.tsx:688`, `ProposalDraftsDesk.tsx:208`) cleanly (target: Day 03/04 or Day 11).
- **BKLG-P3-02**: Measure client route chunks, Core Web Vitals, and database query behavior before any optimization (target: Day 10).

### P4 — Cosmetic & Low-Impact Polish
- **BKLG-P4-01**: Review minor spacing and responsive typography transitions after Day 02 structural grids are fixed.
