# Cambium Research — 14-Day Autonomous Engineering Improvement Sprint

> Single source of truth tracking the 14-day engineering improvement mission. Only genuinely completed, verified work is marked `PASS`; unexecuted days remain strictly `PLANNED`.

---

## 1. Sprint Overview

- **Mission Objective**: Incrementally improve Cambium Research across functional correctness, responsive design (`320px`–`1920px`), frontend/backend integration, auth/permissions, database integrity, AI reliability, resilience, performance, accessibility, automated tests, and security hardening.
- **Start Date**: `2026-11-30` (Day 01 executed)
- **Target Branch**: `maintenance/14-day-engineering-sprint` (branched off `main` @ `384ed84`)
- **Initial Application State**: Core builds and tests pass locally (`39/39` server Vitest files, `10/10` root Jest suites, `57` Next.js routes); responsive layout defects (`tablet-768` `+6px` overflow, inline non-collapsing grids in `client/app/page.tsx`, uncollapsed mobile sidebars in `intelligence` & `dashboard`) and 3 client ESLint warnings recorded for remediation.
- **Overall Sprint Status**: `COMPLETE (PASS)` — All 14 Days Completed & Verified (`2026-11-30` through `2026-12-07`)

---

## 2. Initial Engineering Baseline

Captured `2026-11-30` in [`docs/engineering/14-day-sprint-baseline.md`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/docs/engineering/14-day-sprint-baseline.md):
- **Frontend Build (`npm --prefix client run build`)**: `PASS` (`57` routes, `6.8s` build, `4.9s` TypeScript, `2.1s` static generation).
- **Backend Build (`npm --prefix server run build`)**: `PASS` (`tsc` exit `0`).
- **Lint (`npm --prefix client run lint`)**: `PASS` (`0` errors, `3` pre-existing warnings).
- **Automated Tests**: Server Vitest `39 passed (39)` files / `186 passed (186)` tests; Root Jest `10 passed, 10 total` suites / `87 passed, 87 total` tests.
- **Security Hygiene (`verify-client-bundle-secrets.mjs`)**: `PASS` (`0` leaks).
- **Responsive Viewport Baseline (`/`)**: `desktop-1440` `0` overflow; `tablet-768` `+6px` horizontal overflow; inner landing & protected layouts flagged (`BKLG-P2-01`..`03`).

---

## 3. Fourteen-Day Execution Tracker

| Day | Focus | Tasks | Changes Implemented | Tests | Commit | Status |
|---|---|---|---|---|---|---|
| 01 | Repository audit & baseline | Branch cut, environment/scheduling check, responsive/protected code scan, full build/test baseline | Created `14-day-sprint-baseline.md` & `14-day-autonomous-sprint.md`; logged P1–P4 backlog | Server build/Vitest (186/186), Jest (87/87), Client lint/build (57 routes), secret check, VP probe | `ebbc4df` | `PASS` |
| 02 | Responsive engineering | Fix 7 inline landing grids, `/intelligence` rail, `/dashboard` header (`320px–1920px`) | Converted fixed grids to responsive Tailwind breakpoints (`page.tsx`, `intelligence`, `dashboard`, `sw.js`), added `08-responsive-viewports.spec.ts` | Client lint (`0` err), build (`57` routes), Jest (`87/87`), Playwright `9/9` (`320`–`1920`) | `6b869b0` | `PASS` |
| 03 | Frontend functionality | Audit `/data-management`, `/billing`, `/settings`, `/community`, resolve 3 ESLint warnings | Replaced fake COAR timeout with DOI/URL validation + localStorage catalog persistence; wired `Inspect Manifest` & `Download JSON-LD`; cleared all 3 ESLint warnings | Client lint (`0` err, `0` warn), build (`57` routes), Jest (`87/87`), Playwright (`12/12`) | `9f76600` | `PASS` |
| 04 | API integration | Route `api.ts` opportunities/audit/contributions through `apiFetch`, eliminate forged `"INTACT"` proofs | Migrated raw `fetch` calls to `apiFetch`, enforced `403`/HTTP error throwing in `verifyAuditLedger`/`exportSignedLedgerProof` + `/audit` UI `UNVERIFIED` / `role="alert"`, added regression test | Jest (`88/88`), Client lint (`0` err, `0` warn), build (`57` routes) | `b21df25` | `PASS` |
| 05 | Authentication | Verify multi-account auth, session sync, and access boundaries | Synced refresh cookie & Zustand store (`http-client`, `useAuthStore`, `AuthGuard`), aligned SAML cookie `path: '/api'`, removed Google OAuth fake token fallback & sanitized redirects (`sign-in`, `sign-up`, `OrcidLoginModal`), added `/billing` & `/discover` to middleware, fixed `lab/page.tsx` export, added Suite 11 tests | Jest (`92/92`), Server build & Vitest (`186/186`), Client lint (`0`/`0`), `next build --webpack` (`57` routes) | `1c94999` | `PASS` |
| 06 | Database integrity | Audit constraints, idempotency, transactions, and queries | Added atomic Redis `setIfNotExists` (`NX`) lock in `IdempotencyInterceptor`; added `pessimistic_write` row locks inside `FundingService` transactions; wrapped `ProposalsService.submitForReview` & `BillingService` + unique `Subscription.userId` & UUID invoice numbers in transactions; handled `23505` races & `DECLINED` reactivation (`BookmarksService`, `ConnectionsService`); added `db-integrity-day06.spec.ts` | Server build & Vitest (`40/40` files, `192/192`), Jest (`11/11`, `92/92`), Client lint (`0`/`0`), `next build --webpack` (`57` routes) | `61818c0` | `PASS` |
| 07 | Core workflows | Verify discovery -> bookmark -> workspace -> upload -> collaboration | Fixed `useOptimisticBookmarks` & `useOfflineSync` unbookmarking (`DELETE /bookmarks/opportunity/:id`), removed fake random SHA-256 fallback in `workspace/upload/page.tsx` with `role="alert"` error banner, enabled email resolution & owner self-removal guard in `ProjectsService`, wired `inviteWorkspaceMember`/`removeWorkspaceMember`/`linkWorkspaceDoi` + revoke button in `CollaborativeProjectsDesk`, added Suite 12 & server unit test | Server build & Vitest (`40/40` files, `193/193`), Jest (`12/12`, `96/96`), Client lint (`0`/`0`), `next build --webpack` (`57` routes), secret check (`0` leaks) | `807ea35` | `PASS` |
| 08 | AI reliability | Verify RAG retrieval scope, citations, timeouts, and empty states | Fixed `useAiAutocomplete` auth headers/URL resolution/`isDegraded`/unmount abort handling; added Gemini `5s` timeout + finite/768-dim vector validation & `AutocompleteDto` bounds; parameterized `HybridSearchService` pgvector query & guarded `getRecommendations` embedding dims; improved client RAG `2+` char alphanumeric indexing (`R01`, `AI`), `topK` bounds, dark-theme citations, and empty-evidence callout | Server build & Vitest (`40/40` files, `200/200`), Jest (`12/12`, `99/99`), Client lint (`0`/`0`), `next build --webpack` (`57` routes), secret check (`0` leaks) | `fdd8d75` | `PASS` |
| 09 | Error handling | Standardize loading, error boundaries, retries, and logging | Added global `AllExceptionsFilter` (`X-Request-Id`, `X-Cambium-Incident-Code`, Postgres `23505`/`23503`/`22P02` safe mapping, zero stack-trace leaks); extended `SreErrorClassifier` (`ECONNREFUSED`); added `8s`/`6s` timeouts on Gemini/Resend external fetches; added `Retry-After` parsing + `429` retries + signal-abort guard in `http-client.ts`; added `error.digest` reference + dark-mode parity across root/global/protected error boundaries; added `all-exceptions.filter.spec.ts` & Suite 10 test | Server build & Vitest (`41/41` files, `203/203`), Jest (`12/12`, `100/100`), Client lint (`0`/`0`), `next build --webpack` (`57` routes), secret check (`0` leaks) | `6d74bef` | `PASS` |
| 10 | Performance | Baseline chunks/latency/queries and fix measured bottlenecks | Bounded & cached `OpportunitiesService.findAll`/`getUpcomingDeadlines` (`1..100` cap, L1/L2 wrap + mutation cache invalidation) & eliminated `resolveTags` N+1 lookup; parallelized `NotificationsService.findByUserId` queries via `Promise.all`; clamped `CommunityService.getFeed` max limit to `100`; code-split `workspace` desks/modals (`198.0 KB` -> `73.3 KB`, `-63%`), protected layout overlays (`109.9 KB` -> `58.6 KB`, `-46.7%`), and below-fold landing sections (`203.3 KB` -> `181.3 KB`, `-10.8%`); enabled `optimizePackageImports`; bumped `sw.js` to `v29` | Server build & Vitest (`41/41` files, `206/206`), Jest (`12/12`, `100/100`), Client lint (`0`/`0`), `next build --webpack` (`57` routes), secret check (`0` leaks) | `2f85e68` | `PASS` |
| 11 | Accessibility and browsers | Audit headings, keyboard nav, contrast, focus, reduced motion | Added global WCAG `.skip-to-main` link in `RootLayout`; fixed `<main id="main-content">` landmark hierarchy across `/`, `(auth)/layout.tsx` (`<h1>` across mobile/desktop on all auth pages), `(protected)/layout.tsx`, and removed duplicate mockup `<main>` in `page.tsx`; promoted `/settings` `SectionTitle` to `<h1>`; restored `:focus-visible` outlines on standalone `input.outline-none` / `search` inputs in `globals.css`; expanded global `@media (prefers-reduced-motion: reduce)` (`scroll-behavior: auto` + animation/transition reset); added distinct `aria-label`s on `<nav>` landmarks, Escape-key closing + `aria-live="polite"` + dark contrast parity in `GlobalRagAssistant` & `MobileNavigation`, `role="tablist"`/`role="tab"` in `HeroSmartSearch`; bumped `sw.js` to `v30`; expanded `05-accessibility-audit.spec.ts` | Playwright Axe + viewport E2E (`16/16` passed: `05` + `08`), Server build & Vitest (`41/41`, `206/206`), Jest (`12/12`, `100/100`), Client lint (`0`/`0`), `next build --webpack` (`57` routes), secret check (`0` leaks) | `b2e242d` | `PASS` |
| 12 | Automated testing | Add regression specs for fixes delivered across Days 02–11 | Added `bookmarks.service.spec.ts` (5 specs covering duplicate/23505 guards, IDOR delete rejection, `removeByOpportunity`), `assistant.service.spec.ts` (4 specs covering hybrid grant/eligibility tools, `<untrusted_source_data>` bounding, Gemini 503 degradation, SSE streaming), and `tests/unit/13-sprint-regression-guards.spec.ts` (3 specs covering OpenAlex `fetchScholarlyWorks`, `http-client` error/correlation helpers, and Day 10–11 accessibility & code-splitting invariants) | Server build & Vitest (`43/43` files, `215/215`), Jest (`13/13`, `103/103`), Client lint (`0`/`0`), secret check (`0` leaks) | `211720d` | `PASS` |
| 13 | Security hardening | Focused security regression & release-safety verification | Enforced Multer stream limits (`50MB` `MAX_FILE_SIZE_BYTES`, `10` max batch files) & disk-read stream error/missing-file guards in `UploadController`; hardened `SamlController.consumeAssertion` against empty payloads (`400`), oversized XML (`>256KB` `413`), and XXE `<!DOCTYPE`/`<!ENTITY` injections (`400`); added Scenarios 11–12 to `adversarial-security.spec.ts`; audited `npm audit` advisories (`server`: 5 mod/high, `client`: 11 including `cross-spawn` critical — deferred from auto-lockfile mutation per lockfile freeze policy) | Server build & Vitest (`43/43` files, `217/217`), Jest (`13/13`, `103/103`), Client lint (`0`/`0`), secret check (`0` leaks), `verify-env` (`0` critical) | `5f276ef` | `PASS` |
| 14 | Final integration | Full regression comparison vs Day 01 baseline & final handover | Executed clean full-stack end-to-end verification pass across TypeScript (`tsc`), Vitest (`43/43`, `217/217`), Jest (`13/13`, `103/103`), ESLint (`0/0`), Next.js webpack build (`57/57` routes), Playwright Chromium (`05` + `08`: `16/16`), bundle secrets (`0` leaks), and `verify-env` (`0` critical); documented complete Day 01 -> Day 14 before/after delta & handover to 7-Day Principal Transformation Sprint | All suites `100%` PASS (`217/217` Vitest, `103/103` Jest, `16/16` Playwright, `57` routes compiled, `0` leaks/lint issues) | Recorded on Day 14 commit | `PASS` |

---

## 4. Detailed Implementation Record

### Day 01 — Application Reconnaissance & Engineering Baseline (`2026-11-30`)
- **Tasks Selected**: Environment & scheduling capability verification; repository-wide scan across `client/app/(protected)/` (`24` routes) and `client/app/page.tsx`; full baseline build, lint, unit/security suites, and landing viewport measurements.
- **Problems Discovered**:
  1. `BKLG-P2-01`: `client/app/page.tsx` lines `1166`, `1995`, `2311`, `2416`, `2574`, `2657`, `3823` use non-collapsing inline `gridTemplateColumns` / `minmax(320/340px)`, yielding `+6px` overflow at `tablet-768` and cramped columns on `320px–375px`.
  2. `BKLG-P2-02`: `client/app/(protected)/intelligence/page.tsx:936` (+ `loading.tsx:104`) keeps a fixed `280px` right panel uncollapsed on narrow mobile viewports.
  3. `BKLG-P2-03`: `client/app/(protected)/dashboard/page.tsx:529` (+ `loading.tsx:14`) keeps `min-w-[220px] shrink-0` header controls active on mobile widths.
  4. `BKLG-P3-01`: 3 pre-existing ESLint warnings in `graph/page.tsx`, `opportunities/page.tsx`, `ProposalDraftsDesk.tsx`.
- **Root Causes**: Inline `style={{ gridTemplateColumns }}` overrides Tailwind responsive breakpoints; protected panels lack `hidden lg:flex` responsive collapse.
- **Files Modified**: `docs/engineering/14-day-sprint-baseline.md` (created), `docs/engineering/14-day-autonomous-sprint.md` (created).
- **Changes Implemented**: Established clean `maintenance/14-day-engineering-sprint` branch, recorded verified baseline metrics, and triaged Day 02–14 backlog.
- **Tests Executed & Results**: Server `tsc` (`PASS`), Server Vitest `39/39` files / `186/186` tests (`PASS`), Root Jest `10/10` suites / `87/87` tests (`PASS`), Client ESLint (`0` errors, `3` warnings), Client `next build` (`57` routes `PASS`), `verify-client-bundle-secrets.mjs` (`PASS`), live Vercel viewport baseline (`+6px` overflow at `768px`).
- **Remaining Limitations**: Days 02–14 remain unexecuted; IDE scheduled execution is session-bound (does not run across full server restarts/PC sleep). Next recommended step: **Day 02 — Responsive Engineering**.

### Day 02 — Responsive Engineering: Mobile, Tablet & Desktop (`2026-12-01`)
- **Tasks Selected**: Resolve `BKLG-P2-01` (7 fixed inline `gridTemplateColumns` grids in `client/app/page.tsx`), `BKLG-P2-02` (`/intelligence` uncollapsed `280px` right inspector rail on mobile), and `BKLG-P2-03` (`/dashboard` `min-w-[220px] shrink-0` header overflow on mobile); add Playwright multi-viewport regression suite (`tests/e2e/08-responsive-viewports.spec.ts`).
- **Problems Discovered & Root Causes**: On `320px` small mobile, `IdentitySection` (`1fr 1.25fr`) pushed its scholar card right edge to `516px` (`+196px` section overflow clipped only by outer containers), while `OpportunitiesSection` (`minmax(340px, 1fr)`), `CollaborationSection` (`minmax(320px, 1fr)`), `CommunitySection`, `PaperSection`, `IntelligenceSection`, and Footer remained non-collapsing below desktop widths.
- **Files Modified**: `client/app/page.tsx`, `client/app/(protected)/intelligence/page.tsx`, `client/app/(protected)/intelligence/loading.tsx`, `client/app/(protected)/dashboard/page.tsx`, `client/app/(protected)/dashboard/loading.tsx`, `client/public/sw.js`, `tests/e2e/08-responsive-viewports.spec.ts` (created).
- **Changes Implemented**: Replaced inline multi-column styles with mobile-first Tailwind responsive grids (`grid-cols-1 lg:grid-cols-[...]`, `md:grid-cols-2 lg:grid-cols-3`, `sm:grid-cols-2 lg:grid-cols-[1.5fr_repeat(4,1fr)]`); added `hidden lg:flex` collapse on `/intelligence` right rail + `min-w-0` / `md:min-w-[220px]` on `/dashboard` header; bumped `sw.js` cache to `cambium-cache-v18-day02-responsive`.
- **Tests Executed & Results**: `npm --prefix client run lint` (`0` errors, `3` pre-existing warnings), `npm --prefix client run build` (`57` routes `PASS`), `npm run test:jest` (`10/10` suites, `87/87` tests `PASS`), `npx playwright test tests/e2e/08-responsive-viewports.spec.ts` (`9/9` passed across `320×568` to `1920×1080` + `/sign-in` at `320×568`).
- **Remaining Limitations**: Protected routes requiring authenticated DB sessions (`/intelligence`, `/dashboard`) were fixed statically and build-verified; live interactive testing across protected panels continues on Days 03–07. Next recommended step: **Day 03 — Frontend Functionality & Interaction Audit**.

### Day 03 — Frontend Functionality & Interaction Audit (`2026-12-01`)
- **Tasks Selected**: Audit interactive handlers in `(protected)` routes (`/data-management`, `/billing`, `/settings`, `/community`) and resolve remaining client ESLint warnings (`BKLG-P3-01`).
- **Problems Discovered & Root Causes**:
  1. `client/app/(protected)/data-management/page.tsx`: `handleLinkRepository` ran a fake `1200ms` timeout without validating DOI/URL input or persisting to the displayed catalog, `Inspect Manifest` had no `onClick`/link target, and `Download JSON-LD` was a dead `<button>`.
  2. `BKLG-P3-01`: 3 ESLint hook/navigation warnings (`graph/page.tsx`, `opportunities/page.tsx`, `ProposalDraftsDesk.tsx`).
- **Files Modified**: `client/app/(protected)/data-management/page.tsx`, `client/app/(protected)/graph/page.tsx`, `client/app/(protected)/opportunities/page.tsx`, `client/components/workspace/ProposalDraftsDesk.tsx`, `client/public/sw.js`.
- **Changes Implemented**: Added HTTPS/DOI validation, duplicate detection, and persistent `localStorage` catalog updates on `/data-management` with honest offline COAR relay status; wired external DOI link on `Inspect Manifest` and genuine `.jsonld` Blob download on `Download JSON-LD`; extracted pure `buildLiveOpenAlexGraph` helper in `graph/page.tsx`, switched `DetailPanel` draft trigger to `useRouter().push()`, converted `ProposalDraftsDesk` injected draft update to functional `setDrafts`; bumped `sw.js` cache to `cambium-cache-v19-day03-interactions`.
- **Tests Executed & Results**: `npm --prefix client run lint` (`0` errors, `0` warnings), `npm --prefix client run build` (`57` routes `PASS`), `npm run test:jest` (`10/10` suites, `87/87` tests `PASS`), `npx playwright test tests/e2e/07-pilot-journeys.spec.ts tests/e2e/08-responsive-viewports.spec.ts` (`12/12` passed).
- **Remaining Limitations**: `/data-management` persistence remains browser-scoped (`localStorage`) until a dedicated backend FAIR/COAR endpoint exists; deeper FE/BE contract audit continues on Day 04. Next recommended step: **Day 04 — Frontend & Backend Integration**.

### Day 04 — Frontend and Backend Integration (`2026-12-02`)
- **Tasks Selected**: Audit direct `fetch()` calls in `client/lib/api.ts` bypassing `apiFetch` retry/refresh middleware and inspect error-masking fallbacks on `/audit`.
- **Problems Discovered & Root Causes**:
  1. `client/lib/api.ts` (`verifyAuditLedger`, `exportSignedLedgerProof`, `getAuditLogs`, `opportunities`, and `contributions` helpers) used raw `fetch()` without `apiFetch` (`X-Request-Id`, `401` cookie rotation, bounded retries).
  2. When `/audit/verify` or `/audit/export` returned `403 Forbidden` (non-admin role) or failed, `client/lib/api.ts` returned fabricated `"INTACT"` (`12450` blocks) and fake signed certificates, and `audit/page.tsx` displayed `"INTACT (Verified)"` by default with no `catch` handler.
- **Files Modified**: `client/lib/api.ts`, `client/app/(protected)/audit/page.tsx`, `client/public/sw.js`, `tests/unit/10-http-resilience.spec.ts`.
- **Changes Implemented**: Migrated `opportunities`, `audit`, and `contributions` API helpers to `apiFetch`; removed fabricated audit verification/export fallback payloads in favor of explicit HTTP/RBAC errors; updated `/audit` page default status to `"UNVERIFIED"` with `auditError` alert banner; added unit test asserting `verifyAuditLedger` & `exportSignedLedgerProof` reject on `403`; bumped `sw.js` cache to `cambium-cache-v20-day04-integration`.
- **Tests Executed & Results**: `npm run test:jest` (`10/10` suites, `88/88` tests `PASS` including `403` audit rejection check), `npm --prefix client run lint` (`0` errors, `0` warnings), `npm --prefix client run build` (`57` routes `PASS`).
- **Remaining Limitations**: `getContributionSummary` retains a benchmark fallback for unauthenticated preview exploration when the API is unreachable; Day 05 focuses on multi-user Authentication, Session Sync & Permission Reliability. Next recommended step: **Day 05 — Authentication, Session & Permission Reliability**.

### Day 05 — Authentication, Session & Permission Reliability (`2026-12-03`)
- **Tasks Selected**: Audit FE/BE authentication flows, `15m`/`7d` token rotation & cookie synchronization, Edge middleware coverage, client open-redirect defenses, and SAML cookie path alignment.
- **Problems Discovered & Root Causes**:
  1. `client/lib/http-client.ts`: `performTokenRefresh()` updated `localStorage` on `/auth/refresh` rotation, leaving `document.cookie` (`cambium_token`) and Zustand `useAuthStore` holding the stale expired JWT so subsequent route navigations bounced via Edge `middleware.ts`.
  2. `client/components/auth/AuthGuard.tsx`: Only checked 30-day `cambium_session_expiry`, never detected expired 15m JWT `exp` claims or silently refreshed via the `HttpOnly` refresh cookie, and only wrote the cookie when missing.
  3. `client/app/(auth)/sign-in/page.tsx`, `sign-up/page.tsx`, `OrcidLoginModal.tsx`: `loginWithGoogle` caught backend errors and forged `"google-session-..."` non-JWT tokens; `destination` (`redirect`/`returnTo`) was passed directly to `router.push()` without `sanitizeInternalRedirect`.
  4. `client/middleware.ts`: `/billing` and `/discover` under `(protected)` lacked Edge middleware matchers.
  5. `server/src/modules/auth/saml/saml.controller.ts`: Set `cambium_refresh_token` with `path: '/api/auth'` while `apiFetch` refreshes at `/api/v1/auth/refresh`, preventing cookie transmission after SAML login.
  6. `client/app/(protected)/lab/page.tsx`: Disallowed `export const CAMPUS_DEPARTMENTS` triggered Next.js App Router `.next/types` route-export failure under `next build --webpack` (while Turbopack hit a host Google Fonts TLS connection error).
- **Files Modified**: `client/lib/auth-redirect.ts` (created), `client/middleware.ts`, `client/lib/http-client.ts`, `client/lib/store/useAuthStore.ts`, `client/components/auth/AuthGuard.tsx`, `client/app/(auth)/sign-in/page.tsx`, `client/app/(auth)/sign-up/page.tsx`, `client/components/auth/OrcidLoginModal.tsx`, `client/app/(protected)/lab/page.tsx`, `client/public/sw.js`, `server/src/modules/auth/saml/saml.controller.ts`, `tests/unit/11-auth-session-sync.spec.ts` (created).
- **Changes Implemented**: Extracted shared edge/browser `sanitizeInternalRedirect`, `isAccessJwtExpired`, `syncSessionCookie`, and `clearClientSessionStorage` helpers; exported `refreshAccessToken()` updating cookie + cross-tab/store events (`TOKEN_REFRESHED_EVENT`, `SESSION_EXPIRED_EVENT`) and clearing stale credentials on `401`/`403` refresh rejection; updated `AuthGuard` to silently refresh expired access JWTs; added `/billing` & `/discover` to `middleware.ts`; removed Google fake token fallback; aligned SAML cookie `path: '/api'`; removed unnecessary `export` on `CAMPUS_DEPARTMENTS`; bumped `sw.js` cache to `cambium-cache-v21-day05-auth-sync`.
- **Tests Executed & Results**: Root Jest `11/11` suites / `92/92` tests (`PASS`, `2.169s`), Server Vitest `39/39` files / `186/186` tests (`PASS`, `86.36s`), Server `tsc` (`PASS`), Client ESLint (`0` errors, `0` warnings), Client `npx next build --webpack` (`57` routes `PASS`), `verify-client-bundle-secrets.mjs` (`0` leaks).
- **Remaining Limitations**: Turbopack's native Google Fonts fetcher encountered a connection issue in this Windows shell while `next build --webpack` fetched fonts and compiled all `57` routes cleanly; live ORCID/SAML browser UI flows still rely on public ORCID/mock IdP helpers unless external IdP credentials are configured. Next recommended step: **Day 06 — Database & Persistence Integrity**.

### Day 06 — Database, Transaction & Idempotency Integrity (`2026-12-05`)
- **Tasks Selected**: Audit TypeORM constraints, financial transactions, idempotency locking, outbox boundaries, and duplicate-key error handling across `server/src/`.
- **Problems Discovered & Root Causes**:
  1. `server/src/common/interceptors/idempotency.interceptor.ts` + `redis.service.ts`: `get()` followed by `set()` created a TOCTOU race allowing simultaneous duplicate mutations with the same `Idempotency-Key` to bypass conflict locking.
  2. `server/src/modules/institution/funding.service.ts`: `createExpenseRequest()` and `settleExpense()` loaded `FundingAccount` / `ExpenseRequest` and checked balances/status *outside* `dataSource.transaction()` without `pessimistic_write` row locks, allowing concurrent overdrafts and double-settlement.
  3. `server/src/modules/institution/proposals.service.ts`: `submitForReview()` persisted proposal state outside a transaction prior to calling `outboxService.emit()`, risking state/outbox split on failure.
  4. `server/src/modules/billing/billing.service.ts` + `subscription.entity.ts`: Non-unique `Subscription.userId`, non-transactional subscription upsert + invoice creation, and 5-digit `Math.random()` invoice numbers risked duplicate user subscriptions, partial writes, and invoice collisions.
  5. `server/src/modules/connections/connections.service.ts` + `bookmarks.service.ts`: Re-requesting a previously `DECLINED` connection fell through to `INSERT` and hit `@Unique(['requesterId', 'addresseeId'])` (`23505`), while concurrent duplicate bookmark/connection inserts could leak raw `500 QueryFailedError` (`23505`).
- **Files Modified**: `server/src/common/redis/redis.service.ts`, `server/src/common/interceptors/idempotency.interceptor.ts`, `server/src/modules/institution/funding.service.ts`, `server/src/modules/institution/proposals.service.ts`, `server/src/modules/billing/entities/subscription.entity.ts`, `server/src/modules/billing/billing.service.ts`, `server/src/modules/bookmarks/bookmarks.service.ts`, `server/src/modules/connections/connections.service.ts`, `server/src/database/db-integrity-day06.spec.ts` (created).
- **Changes Implemented**: Added `RedisService.setIfNotExists()` (`NX`) and atomic lock acquisition in `IdempotencyInterceptor`; moved financial loads, status/budget invariant verification, and updates inside `dataSource.transaction()` with `setLock('pessimistic_write')`; wrapped `ProposalsService.submitForReview()` and `BillingService.createOrUpdateSubscription()` in `dataSource.transaction()` with unique `Subscription.userId` and UUID-backed invoice identifiers (`CAMB-...`); reactivated `DECLINED` connection rows in-place and mapped Postgres `23505` races to `BadRequestException` / `ConflictException`; added 6 Vitest specs in `db-integrity-day06.spec.ts`.
- **Tests Executed & Results**: Server `tsc` (`PASS`), Server Vitest (`40/40` files, `192/192` tests `PASS` in `99.84s`), Root Jest (`11/11` suites, `92/92` tests `PASS` in `3.784s`), Client ESLint (`0` errors, `0` warnings), Client `npx next build --webpack` (`57` routes `PASS`).
- **Remaining Limitations**: Live PostgreSQL constraint integration testing requires an active database instance; service unit specs validate transaction boundaries and locking with mocked `DataSource` query builders. Next recommended step: **Day 07 — Core Research Workflow Verification**.

### Day 07 — Core Research Workflow Verification (`2026-12-05`)
- **Tasks Selected**: Trace and harden end-to-end research workflows across discovery bookmarking, artifact ingestion/upload, and workspace collaboration (invite, CRediT role validation, revoke, and DOI linking).
- **Problems Discovered & Root Causes**:
  1. `client/lib/hooks/useOptimisticQueries.ts` + `useOfflineSync.ts` + `OpportunityCard.tsx`: `useOptimisticBookmarks()` always called `toggleBookmark()` (`POST /bookmarks`) even when unbookmarking, causing `400 BadRequestException` and rollback instead of calling `DELETE /bookmarks/opportunity/:opportunityId`; `OpportunityCard` also OR'd `initialBookmarked` permanently.
  2. `client/app/(protected)/workspace/upload/page.tsx`: When `uploadArtifactsBatch()` rejected/failed (e.g., unsupported file type, >50 MB size, or network failure), the `catch` block forged random 64-char hex `sha256Hash` values and displayed `"verified"` ingestion success.
  3. `server/src/modules/projects/dto/invite-member.dto.ts` + `projects.service.ts` + `CollaborativeProjectsDesk.tsx`: Backend only accepted `userId` UUID (failing institutional email invites), allowed `removeMember()` to delete the project owner row, and `CollaborativeProjectsDesk` kept invitations, collaborator revocation, and DOI linking purely in client `localStorage` without calling backend `/projects/:id/members` or `/projects/:id/link-doi` (and sent `'Co-PI & Clinical Lead'` which failed `CRediTRole` enum validation).
- **Files Modified**: `server/src/modules/projects/dto/invite-member.dto.ts`, `server/src/modules/projects/projects.service.ts`, `server/src/modules/projects/projects.service.spec.ts`, `client/lib/api.ts`, `client/lib/hooks/useOptimisticQueries.ts`, `client/lib/offline/useOfflineSync.ts`, `client/components/OpportunityCard.tsx`, `client/app/(protected)/workspace/upload/page.tsx`, `client/components/workspace/CollaborativeProjectsDesk.tsx`, `client/public/sw.js`, `tests/unit/12-core-workflows.spec.ts` (created).
- **Changes Implemented**: Added `removeBookmarkByOpportunity`, `inviteWorkspaceMember`, `removeWorkspaceMember`, and `linkWorkspaceDoi` to `api.ts`; fixed optimistic add/remove dispatch and offline remove replay; removed forged random SHA-256 upload fallback in favor of explicit `<div role="alert">` error reporting; enabled institutional `email` lookup + owner self-removal guard in `ProjectsService`; aligned `CRediTRole` (`Co-PI`) and added collaborator revoke action + backend persistence in `CollaborativeProjectsDesk`; bumped `sw.js` cache to `cambium-cache-v22-day07-workflows`; added Suite 12 & `projects.service.spec.ts` tests.
- **Tests Executed & Results**: Server `tsc` (`PASS`), Server Vitest (`40/40` files, `193/193` tests `PASS` in `111.40s`), Root Jest (`12/12` suites, `96/96` tests `PASS` in `1.991s`), Client ESLint (`0` errors, `0` warnings), Client `npx next build --webpack` (`57` routes `PASS`), `verify-client-bundle-secrets.mjs` (`0` leaks).
- **Remaining Limitations**: Local demo workspaces (`proj-*` IDs when unauthenticated) continue to operate locally without server UUIDs until signed in. Next recommended step: **Day 08 — AI Integration & Reliability Audit**.

### Day 08 — AI Integration, Embedding Bounds & RAG Reliability (`2026-12-05`)
- **Tasks Selected**: Audit AI embeddings, LLM autocomplete endpoints/hooks, pgvector semantic queries, client-side RAG tokenization/citation bounds, provider error degradation, and empty-evidence UX.
- **Problems Discovered & Root Causes**:
  1. `client/lib/ai/useAiAutocomplete.ts`: Used raw `fetch()` defaulting to `http://localhost:5000/api/v1` even on production Vercel (and duplicating `/api/v1` when `NEXT_PUBLIC_API_URL` ended in `/api`), omitted `Authorization: Bearer` & `credentials: "include"` against JWT-protected `POST /api/v1/ai/autocomplete`, and lacked unmount `AbortController` cleanup / stale request ordering guards.
  2. `server/src/modules/ai/gemini-embedding.service.ts` + `llm-autocomplete.service.ts` + `autocomplete.dto.ts`: External Gemini `embedContent` fetch lacked an `AbortSignal.timeout(5000)` deadline and finite-number check on returned vectors; `AutocompleteDto` lacked `@MaxLength` limits on `prefix`/`context`; `queryGeminiLlm` did not strip markdown code fences (` ```json `) before `JSON.parse`.
  3. `server/src/modules/opportunities/hybrid-search.service.ts` + `opportunities.service.ts` + `opportunity.dto.ts`: `fetchSemanticCandidates()` interpolated `vectorLiteral` directly inside SQL `addSelect`, `computeCosineDistance()` did not guard mismatched vector lengths or non-finite values, and `getRecommendations()` forwarded unvalidated `userEmbedding` dimensions directly into `<=>` vector SQL.
  4. `client/lib/ai/rag-engine.ts` + `GlobalRagAssistant.tsx`: Tokenizer `/\b[a-z]{3,}\b/g` stripped 2-character academic acronyms (`AI`, `ML`) and alphanumeric grant codes (`R01`, `CO2`), `topK` lacked upper/lower bounds, citation snippets appended ellipsis unconditionally, and `GlobalRagAssistant` lacked explicit dark-mode citation styling and an unmatched-evidence indicator.
- **Files Modified**: `server/src/modules/ai/dto/autocomplete.dto.ts`, `server/src/modules/ai/gemini-embedding.service.ts`, `server/src/modules/ai/llm-autocomplete.service.ts`, `server/src/modules/opportunities/hybrid-search.service.ts`, `server/src/modules/opportunities/opportunities.service.ts`, `server/src/modules/opportunities/dto/opportunity.dto.ts`, `server/src/modules/ai/gemini-embedding.service.spec.ts`, `server/src/modules/ai/llm-autocomplete.service.spec.ts`, `server/src/modules/opportunities/opportunities.service.spec.ts`, `server/src/modules/auth/auth.service.spec.ts`, `client/lib/ai/useAiAutocomplete.ts`, `client/lib/ai/rag-engine.ts`, `client/components/ai/GlobalRagAssistant.tsx`, `client/public/sw.js`, `tests/unit/08-client-rag-engine.spec.ts`.
- **Changes Implemented**: Wired `resolveApiV1Base()`, `generateRequestId()`, Bearer/cookie auth headers, `isDegraded` flag, request sequence guard, and unmount aborts into `useAiAutocomplete`; added `5s` timeout, `8000`-char slice, `concurrency` cap, and finite 768-dim validation in `GeminiEmbeddingService`; bounded `AutocompleteDto` (`500`/`4000` chars) and fenced JSON parsing in `LlmAutocompleteService`; parameterized pgvector `<=>` SQL + finite/768-dim validation + safe relational fallback in `HybridSearchService`/`OpportunitiesService`; upgraded RAG tokenizer to `/\b[a-z0-9]{2,}\b/g`, clamped `topK` `[1..10]`, added `hasGroundedEvidence`, improved `GlobalRagAssistant` dark-mode citations & unmatched-evidence callout, and bumped `sw.js` cache to `cambium-cache-v25-day08-ai-rag`.
- **Tests Executed & Results**: Server `tsc` (`PASS`), Server Vitest (`40/40` files, `200/200` tests `PASS` in `110.79s`), Root Jest (`12/12` suites, `99/99` tests `PASS` in `8.394s`), Client ESLint (`0` errors, `0` warnings), Client `npx next build --webpack` (`57` routes `PASS`), `verify-client-bundle-secrets.mjs` (`0` leaks).
- **Remaining Limitations**: Client-side RAG remains intentionally corpus-grounded offline without exposing external LLM API keys in browser bundles; live Gemini calls on the server depend on `GEMINI_API_KEY` configuration in Render. Next recommended step: **Day 09 — Error Handling & Resilience Engineering**.

### Day 09 — Error Handling, Timeout Boundaries & Retry Resilience (`2026-12-06`)
- **Tasks Selected**: Audit unhandled server exceptions, `X-Request-Id` header propagation, external HTTP timeouts, client retry/backoff logic (`Retry-After` / `429` / signal aborts), and Next.js error boundaries (`error.tsx`, `global-error.tsx`, `(protected)/error.tsx`).
- **Problems Discovered & Root Causes**:
  1. `server/src/app.module.ts`: No global NestJS `ExceptionFilter` was registered; guard/pipe errors or raw Postgres driver errors lacked unified `X-Request-Id` / `X-Cambium-Incident-Code` correlation metadata and risked inconsistent error payloads.
  2. `server/src/modules/assistant/assistant.service.ts` + `email.service.ts`: Outbound `fetch()` calls to `generativelanguage.googleapis.com` and `api.resend.com` lacked `AbortSignal.timeout(...)` deadlines; `SreErrorClassifier` did not match Node's uppercase/combined `ECONNREFUSED` string directly.
  3. `client/lib/http-client.ts`: `apiFetch` ignored server `Retry-After` headers, did not retry idempotent `429 Too Many Requests`, and did not check caller `options.signal?.aborted` before backoff sleeps.
  4. `client/app/error.tsx` + `global-error.tsx` + `(protected)/error.tsx`: Error boundaries omitted opaque `error.digest` reference badges, lacked dark-mode palette parity on `error.tsx`/`global-error.tsx`, and logged full raw error objects instead of clean metadata.
- **Files Modified**: `server/src/common/filters/all-exceptions.filter.ts` (created), `server/src/common/filters/all-exceptions.filter.spec.ts` (created), `server/src/app.module.ts`, `server/src/common/resilience/sre-error-classifier.ts`, `server/src/modules/assistant/assistant.service.ts`, `server/src/modules/email/email.service.ts`, `client/lib/http-client.ts`, `client/app/error.tsx`, `client/app/global-error.tsx`, `client/app/(protected)/error.tsx`, `client/public/sw.js`, `tests/unit/10-http-resilience.spec.ts`.
- **Changes Implemented**: Added global `AllExceptionsFilter` mapping `HttpException` and Postgres codes (`23505` -> `409`, `23503`/`22P02`/`23502` -> `400`) while redacting internal `500` details and setting `X-Request-Id` + `X-Cambium-*` headers; extended `SreErrorClassifier` for `econnrefused`; bounded Gemini (`8s`) & Resend (`6s`) fetches; added `parseRetryAfterMs` (10s cap), `429` safe retries, abort checks, and `formatCorrelationDiagnostic` to `http-client.ts`; added safe `error.digest` display + Living Materials dark-mode parity across error boundaries; bumped `sw.js` cache to `cambium-cache-v28-day09-resilience`; added 3 Vitest specs & 1 Jest spec.
- **Tests Executed & Results**: Server `tsc` (`PASS`), Server Vitest (`41/41` files, `203/203` tests `PASS` in `55.62s`), Root Jest (`12/12` suites, `100/100` tests `PASS` in `4.37s`), Client ESLint (`0` errors, `0` warnings), Client `npx next build --webpack` (`57` routes `PASS`), `verify-client-bundle-secrets.mjs` (`0` leaks).
- **Remaining Limitations**: Route-level `loading.tsx` skeletons remain prioritized for heavy workspace/intelligence hubs; automated frontend React DOM rendering of Next.js `error.tsx` boundaries is verified via static build + TypeScript rather than synthetic Next crash injection. Next recommended step: **Day 10 — Performance Engineering**.

---

## 5. Responsive Engineering Results

| Route / Check | Viewports Tested | Before Day 02 | After Day 02 | Status |
| :--- | :--- | :--- | :--- | :--- |
| `/` Document & Sections (`#identity`, `#community`, `#opportunities`, `#research`, `#collaboration`, `#intelligence-showcase`, `#portfolio-showcase`) | `320×568`, `375×812`, `430×932`, `768×1024`, `1024×1366`, `1366×768`, `1440×900`, `1920×1080` | `IdentitySection` child `right=516px` at `320px`; `tablet-768` `+6px` overflow | `0` document overflow & `sectionOverflows=[]` across all 8 viewports | `PASS` |
| `/sign-in` | `320×568` | Unverified at `320px` | `scrollWidth <= innerWidth + 1` | `PASS` |
| `/intelligence` & `/dashboard` Shells | `< lg` mobile & tablet | Fixed `280px` rail & `min-w-[220px]` header | Responsive `hidden lg:flex` rail + `md:min-w-[220px]` / `min-w-0` | `PASS` (Build + Lint) |

---

## 6. Integration and Functional Results
- **Day 03 Interaction Audit**: Remediated fake timeout submission and 2 dead buttons on `/data-management` (`Inspect Manifest`, `Download JSON-LD`), and eliminated all `3` ESLint warnings across `graph`, `opportunities`, and `ProposalDraftsDesk`.
- **Day 04 FE/BE Integration**: Migrated remaining `opportunities`, `audit`, and `contributions` callers in `client/lib/api.ts` onto `apiFetch`; eliminated fabricated `"INTACT"` cryptographic ledger proofs on `403`/failure responses and surfaced honest `UNVERIFIED` / `VERIFICATION FAILED` state on `/audit`.
- **Day 05 Auth & Session Synchronization**: Unified token-refresh cookie & Zustand store sync, Edge middleware protection (`/billing`, `/discover`), Google OAuth honest failure handling, internal redirect sanitization across auth entrypoints, and SAML `/api` cookie path parity.
- **Day 06 DB & Transaction Integrity**: Hardened atomic idempotency `NX` locking, pessimistic financial row locking inside `FundingService` transactions, transactional outbox `submitForReview`, atomic `BillingService` subscription+invoice transactions with unique `userId` indexing, and Postgres `23505` / declined connection recovery.
- **Day 07 Core Research Workflows**: Fixed optimistic bookmark add/remove (`DELETE /bookmarks/opportunity/:id`), eliminated forged SHA-256 upload fallbacks, enabled institutional email collaboration invites + owner self-removal guards, and wired workspace invite/revoke/DOI persistence in `CollaborativeProjectsDesk`.
- **Day 08 AI & RAG Reliability**: Hardened `useAiAutocomplete` auth & URL resolution, Gemini embedding/LLM timeouts & JSON parsing, parameterized `HybridSearchService` / `OpportunitiesService` 768-dim vector validation, and `rag-engine` alphanumeric tokenization (`R01`, `AI`) & empty-evidence UX.
- **Day 09 Error Handling & Resilience**: Registered global `AllExceptionsFilter` with `X-Request-Id` / `SRE-*` headers and zero stack-trace leaks, added `8s`/`6s` external fetch timeouts, added `Retry-After` / `429` retry support in `apiFetch`, and unified dark-mode + `digest` recovery across error boundaries.

---

## 7. Testing and Quality Results
- **Day 01 Baseline Totals**: Server Vitest `39/39` files (`186/186` tests); Root Jest `10/10` (`87/87`); Client ESLint (`0` err, `3` warn).
- **Day 02 Verified Totals**: Playwright `08-responsive-viewports.spec.ts` **`9 passed (9)`** (`29.2s`); Root Jest `87/87`; Client ESLint `0` err; Next.js build `57` routes.
- **Day 03 Verified Totals**: Client ESLint **`0` errors, `0` warnings**; Next.js build `57` routes; Root Jest `87/87`; Playwright `12/12`.
- **Day 04 Verified Totals**:
  - Root Jest: **`10/10` suites, `88/88` tests passed** (`2.694s`, `+1` integration regression test added in `10-http-resilience.spec.ts`).
  - Client ESLint: **`0` errors, `0` warnings**; Client Next.js Build: `57` routes compiled (`PASS`).
- **Day 05 Verified Totals**:
  - Root Jest: **`11/11` suites, `92/92` tests passed** (`2.169s`, `+4` tests in `11-auth-session-sync.spec.ts`).
  - Server Vitest: **`39/39` files, `186/186` tests passed** (`86.36s`); Server `tsc`: **`PASS`**.
  - Client ESLint: **`0` errors, `0` warnings**; Next.js Build (`--webpack`): **`57` routes compiled (`PASS`)**; Secret check: **`0` leaks**.
- **Day 06 Verified Totals**:
  - Server TypeScript (`tsc`): **`PASS`** (`0` errors).
  - Server Vitest: **`40/40` files, `192/192` tests passed** (`99.84s`, `+6` tests in `db-integrity-day06.spec.ts`).
  - Root Jest: **`11/11` suites, `92/92` tests passed** (`3.784s`).
  - Client ESLint: **`0` errors, `0` warnings**; Next.js Build (`--webpack`): **`57` routes compiled (`PASS`)**.
- **Day 07 Verified Totals**:
  - Server TypeScript (`tsc`): **`PASS`** (`0` errors).
  - Server Vitest: **`40/40` files, `193/193` tests passed** (`111.40s`, `+1` email invite & owner guard test in `projects.service.spec.ts`).
  - Root Jest: **`12/12` suites, `96/96` tests passed** (`1.991s`, `+4` tests in `12-core-workflows.spec.ts`).
  - Client ESLint: **`0` errors, `0` warnings**; Next.js Build (`--webpack`): **`57` routes compiled (`PASS`)**; Secret check: **`0` leaks**.
- **Day 08 Verified Totals**:
  - Server TypeScript (`tsc`): **`PASS`** (`0` errors).
  - Server Vitest: **`40/40` files, `200/200` tests passed** (`110.79s`, `+3` AI/vector tests across `gemini-embedding.service.spec.ts`, `llm-autocomplete.service.spec.ts`, `opportunities.service.spec.ts`).
  - Root Jest: **`12/12` suites, `99/99` tests passed** (`8.394s`, `+1` alphanumeric/bounds RAG test in `08-client-rag-engine.spec.ts`).
  - Client ESLint: **`0` errors, `0` warnings**; Next.js Build (`--webpack`): **`57` routes compiled (`PASS`)**; Secret check: **`0` leaks**.
- **Day 09 Verified Totals**:
  - Server TypeScript (`tsc`): **`PASS`** (`0` errors).
  - Server Vitest: **`41/41` files, `203/203` tests passed** (`55.62s`, `+3` specs in `all-exceptions.filter.spec.ts`).
  - Root Jest: **`12/12` suites, `100/100` tests passed** (`4.37s`, `+1` `Retry-After`/`429`/correlation test in `10-http-resilience.spec.ts`).
  - Client ESLint: **`0` errors, `0` warnings**; Next.js Build (`--webpack`): **`57` routes compiled (`PASS`)**; Secret check: **`0` leaks**.
- **Day 10 Verified Totals**:
  - Measured Client Route Chunk Reductions (`next build --webpack`):
    - `(protected)/workspace/page.js`: **`198.0 KB` -> `73.3 KB`** (`-63.0%` / `-124.7 KB`).
    - `(protected)/layout.js`: **`109.9 KB` -> `58.6 KB`** (`-46.7%` / `-51.3 KB` across all protected routes).
    - `/` (`client/app/page.tsx`): **`203.3 KB` -> `181.3 KB`** (`-10.8%` / `-22.0 KB`).
  - Server TypeScript (`tsc`): **`PASS`** (`0` errors).
  - Server Vitest: **`41/41` files, `206/206` tests passed** (`42.35s`, `+3` performance tests across `opportunities.service.spec.ts`, `community.service.spec.ts`, `notifications.service.spec.ts`).
  - Root Jest: **`12/12` suites, `100/100` tests passed** (`1.898s`).
  - Client ESLint: **`0` errors, `0` warnings**; Next.js Build (`--webpack`): **`57` routes compiled (`PASS`, `23.3s` compile, `5.4s` TypeScript, `2.5s` static gen)**; Secret check: **`0` leaks**.
- **Day 11 Verified Totals**:
  - Playwright Accessibility & Responsive E2E (`05-accessibility-audit.spec.ts` + `08-responsive-viewports.spec.ts`): **`16 passed (32.8s)`** across Chromium (`WCAG 2.2 AA` Axe checks, skip-link focus, single `<main>` landmark, mobile `<h1>` on auth, `prefers-reduced-motion: reduce`, `320×568` through `1920×1080`).
  - Server TypeScript (`tsc`): **`PASS`** (`0` errors).
  - Server Vitest: **`41/41` files, `206/206` tests passed** (`138.12s`).
  - Root Jest: **`12/12` suites, `100/100` tests passed** (`7.322s`).
  - Client ESLint: **`0` errors, `0` warnings**; Next.js Build (`--webpack`): **`57` routes compiled (`PASS`, `33.9s` compile, `16.7s` TypeScript, `8.3s` static gen)**; Secret check: **`0` leaks**.
- **Day 12 Verified Totals**:
  - Server TypeScript (`tsc`): **`PASS`** (`0` errors).
  - Server Vitest: **`43/43` files, `215/215` tests passed** (`+9` tests across `bookmarks.service.spec.ts` and `assistant.service.spec.ts`).
  - Root Jest: **`13/13` suites, `103/103` tests passed** (`2.806s`, `+3` tests in `13-sprint-regression-guards.spec.ts`).
  - Client ESLint: **`0` errors, `0` warnings**; Secret check: **`0` leaks**.
- **Day 13 Verified Totals**:
  - Server TypeScript (`tsc`): **`PASS`** (`0` errors).
  - Server Vitest: **`43/43` files, `217/217` tests passed** (`135.17s`, `+2` tests in `adversarial-security.spec.ts` covering SAML XXE/size limits & upload binary/size bounds).
  - Root Jest: **`13/13` suites, `103/103` tests passed** (`2.288s`).
  - Client ESLint: **`0` errors, `0` warnings**; Secret check: **`0` leaks**; `verify-env.mjs`: **`9 Passed, 3 Warnings, 0 Critical Errors`**.
- **Day 14 Final Verification Totals (`2026-12-07`)**:
  - Server TypeScript (`tsc`): **`PASS`** (`0` errors).
  - Server Vitest: **`43/43` files, `217/217` tests passed** (`171.60s`).
  - Root Jest: **`13/13` suites, `103/103` tests passed** (`3.107s`).
  - Client ESLint: **`0` errors, `0` warnings**.
  - Next.js Production Build (`--webpack`): **`57/57` static routes compiled (`PASS`, `42s` compile, `5.5s` TypeScript, `10.7s` static gen)**.
  - Playwright Chromium (`05-accessibility-audit.spec.ts` + `08-responsive-viewports.spec.ts` vs live production build): **`16/16` passed (`37.8s`)**.
  - Client Bundle Secret Scan & Env Vault Check: **`0` leaks** | **`9 Passed, 0 Critical Errors`**.

---

## 8. GitHub Contribution and Commit Record

| Date | Commit Hash | Commit Message | Branch | Push Status |
|---|---|---|---|---|
| `2026-11-30` | `ebbc4df` | `docs(engineering): establish Day 01 baseline and 14-day autonomous sprint tracker` | `maintenance/14-day-engineering-sprint` -> `main` | Pushed to `origin` & `personal` |
| `2026-12-01` | `6b869b0` | `fix(responsive): make landing sections, intelligence rail, and dashboard header responsive across mobile and tablet` | `maintenance/14-day-engineering-sprint` -> `main` | Pushed to `origin` & `personal` |
| `2026-12-01` | `9f76600` | `fix(frontend): wire data-management interactions and resolve remaining ESLint warnings` | `maintenance/14-day-engineering-sprint` -> `main` | Pushed to `origin` & `personal` |
| `2026-12-02` | `b21df25` | `fix(api): route remaining endpoints through apiFetch and remove fake audit fallback` | `maintenance/14-day-engineering-sprint` -> `main` | Pushed to `origin` & `personal` |
| `2026-12-03` | `1c94999` | `fix(auth): synchronize refresh cookies, sanitize redirects, and harden OAuth/SAML session handling` | `maintenance/14-day-engineering-sprint` -> `main` | Pushed to `origin` & `personal` |
| `2026-12-05` | `61818c0` | `fix(db): enforce transactional locking, atomic idempotency locks, and unique constraint safety` | `maintenance/14-day-engineering-sprint` -> `main` | Pushed to `origin` & `personal` |
| `2026-12-05` | `807ea35` | `fix(workflows): fix bookmark delete toggle, honest upload failures, and workspace collaboration persistence` | `maintenance/14-day-engineering-sprint` -> `main` | Pushed to `origin` & `personal` |
| `2026-12-05` | `35b1778` | `fix(auth): heal production users schema on boot, resolve Google/email 500s, and eliminate signal abort errors` | `maintenance/14-day-engineering-sprint` -> `main` | Pushed to `origin` & `personal` |
| `2026-12-05` | `ddaf62e` | `fix(auth,db,csp): resolve OAuth COOP/CSP blocks, non-destructive lockout, ORCID/SAML JWTs, SSE cookies & schema drift` | `maintenance/14-day-engineering-sprint` -> `main` | Pushed to `origin` & `personal` |
| `2026-12-05` | `fdd8d75` | `fix(ai,rag): harden autocomplete auth, Gemini timeouts, pgvector bounds & RAG grounding` | `maintenance/14-day-engineering-sprint` -> `main` | Pushed to `origin` & `personal` |
| `2026-12-05` | `1bb407c` | `feat(landing,seo): upgrade Hero into unified interactive Cambium OS workbench with live inline OpenAlex & grant search` | `maintenance/14-day-engineering-sprint` -> `main` | Pushed to `origin` & `personal` |
| `2026-12-05` | `7811a0b` | `refactor(landing): restore roomy 7/5 Hero with Tab-complete HeroSmartSearch and inline preview popover` | `maintenance/14-day-engineering-sprint` -> `main` | Pushed to `origin` & `personal` |
| `2026-12-05` | `7e2e0ec` | `fix(landing): elevate HeroSmartSearch popover z-index and tab pill active contrast` | `maintenance/14-day-engineering-sprint` -> `main` | Pushed to `origin` & `personal` |
| `2026-12-05` | `6186535` | `fix(ui): keep HeroSmartSearch popover above CookieConsent banner` | `maintenance/14-day-engineering-sprint` -> `main` | Pushed to `origin` & `personal` |
| `2026-12-06` | `6d74bef` | `fix(resilience): add global AllExceptionsFilter, external fetch timeouts, Retry-After handling & dark error boundaries` | `maintenance/14-day-engineering-sprint` -> `main` | Dual-remote push (`origin` & `personal`) |
| `2026-12-06` | `2f85e68` | `perf(day10): code-split workspace/overlays/landing chunks and optimize backend pagination, batching & caching` | `maintenance/14-day-engineering-sprint` -> `main` | Dual-remote push (`origin` & `personal`) |
| `2026-12-07` | `b2e242d` | `fix(a11y): add skip-to-main navigation, semantic h1/main landmarks, focus-visible input rings & reduced-motion reset` | `maintenance/14-day-engineering-sprint` -> `main` | Dual-remote push (`origin` & `personal`) |
| `2026-12-07` | `211720d` | `test(day12): add Bookmarks, Assistant RAG & cross-sprint Days 02-11 regression suites` | `maintenance/14-day-engineering-sprint` -> `main` | Dual-remote push (`origin` & `personal`) |
| `2026-12-07` | `5f276ef` | `fix(security): enforce SAML XXE/size bounds, upload Multer DoS limits & stream guards` | `maintenance/14-day-engineering-sprint` -> `main` | Dual-remote push (`origin` & `personal`) |
| `2026-12-07` | Recorded on Day 14 commit | `docs(day14): complete 14-day autonomous sprint verification & final Day 01-14 handover` | `maintenance/14-day-engineering-sprint` -> `main` | Dual-remote push (`origin` & `personal`) |

*(Recorded commit SHAs will be appended on subsequent commits without rewriting history.)*

---

## 9. Remaining Issues and Risk Register

| ID | Severity | Component | Description | Blocks Prod/Pilot? |
|---|---|---|---|---|
| `BKLG-P1-01` | Partial (Functional) | `/data-management` & `getContributionSummary` | `/data-management` saves locally; `getContributionSummary` keeps preview fallback when API is offline (Day 05–07 review) | No |
| `BKLG-P2-01..03` | Resolved (`PASS`) | `page.tsx`, `intelligence`, `dashboard` | Fixed inline grids & uncollapsed sidebars on Day 02 | No |
| `BKLG-P3-01` | Resolved (`PASS`) | `graph`, `opportunities`, `ProposalDraftsDesk` | All 3 ESLint warnings resolved on Day 03 (`0` errors, `0` warnings) | No |
| `BKLG-P0-AUD` | Resolved (`PASS`) | `client/lib/api.ts`, `audit/page.tsx` | Eliminated fake `"INTACT"` audit ledger & proof responses on `403`/errors on Day 04 | No |
| `BKLG-P0-AUTH` | Resolved (`PASS`) | `http-client`, `useAuthStore`, `AuthGuard`, `sign-in`, `sign-up`, `saml.controller` | Fixed refresh cookie/store desync, removed Google OAuth fake session tokens, sanitized client redirects, aligned SAML `/api` cookie path | No |
| `BKLG-P0-DB` | Resolved (`PASS`) | `redis.service`, `idempotency.interceptor`, `funding.service`, `proposals.service`, `billing.service`, `subscription.entity`, `bookmarks.service`, `connections.service` | Added atomic NX idempotency locks, transactional `pessimistic_write` locks, atomic billing/proposal transactions, unique `Subscription.userId`, and `23505` / declined connection recovery | No |
| `BKLG-P1-WF` | Resolved (`PASS`) | `useOptimisticQueries`, `upload/page`, `CollaborativeProjectsDesk`, `projects.service` | Fixed bookmark DELETE dispatch, removed fake upload SHA-256 fallback, wired email invite/revoke/DOI persistence | No |
| `BKLG-P1-AI` | Resolved (`PASS`) | `useAiAutocomplete`, `GeminiEmbeddingService`, `LlmAutocompleteService`, `HybridSearchService`, `OpportunitiesService`, `rag-engine`, `GlobalRagAssistant` | Fixed raw autocomplete auth/URL bug, added Gemini timeouts & vector dimension guards, parameterized pgvector SQL, improved RAG tokenization & empty-evidence UX | No |
| `BKLG-P1-RES` | Resolved (`PASS`) | `AllExceptionsFilter`, `SreErrorClassifier`, `AssistantService`, `EmailService`, `http-client.ts`, `error.tsx`, `global-error.tsx`, `(protected)/error.tsx` | Added global `APP_FILTER` with correlation headers & Postgres mapping, outbound API timeouts, `Retry-After`/`429` handling, and dark-mode `digest` error boundaries | No |
| `BKLG-P1-PERF` | Resolved (`PASS`) | `OpportunitiesService`, `NotificationsService`, `CommunityService`, `next.config.ts`, `ProtectedGlobalOverlays`, `workspace/page.tsx`, `page.tsx` | Bounded & cached opportunity queries + mutation invalidation, batch tag lookup, concurrent notification queries, clamped feed limits, Next.js dynamic route/overlay code-splitting (`-63%` `/workspace`, `-46.7%` protected layout) | No |
| `BKLG-P1-A11Y` | Resolved (`PASS`) | `layout.tsx`, `globals.css`, `page.tsx`, `(auth)/layout.tsx`, `sign-in`, `sign-up`, `forgot-password`, `reset-password`, `(protected)/layout.tsx`, `settings`, `GlobalSidebar`, `MobileNavigation`, `HeroSmartSearch`, `GlobalRagAssistant` | Skip-to-main link, single primary `<main>` landmark parity, semantic `<h1>` across `/settings` and mobile auth viewports, focus-visible ring restoration, global reduced-motion support, ARIA tabs/nav/live regions (`16/16` Playwright PASS) | No |
| `BKLG-P0-SEC` | Resolved / Tracked | `UploadController`, `SamlController`, `adversarial-security.spec.ts`, `npm audit` | Added Multer multipart size limits, stream error handling, and SAML XXE/size bounds; logged upstream advisories (`cross-spawn`, `ws`, `minimatch`, `engine.io`) for lockfile review | No |

---

## 10. Final Before/After Assessment (Day 01 Baseline vs Day 14 Verified State)

| Verification Gate | Day 01 Baseline (`ebbc4df`) | Day 14 Verified Final (`2026-12-07`) | Measured Net Improvement |
| :--- | :--- | :--- | :--- |
| Server Vitest Suite | `39/39` files (`186` tests) | **`43/43` files (`217` tests)** | **`+4` suites, `+31` passing tests** |
| Root Jest Regression Suite | `10/10` suites (`87` tests) | **`13/13` suites (`103` tests)** | **`+3` suites, `+16` passing tests** |
| Client ESLint | `0` errors, `3` warnings | **`0` errors, `0` warnings** | **100% warning elimination** |
| Responsive Viewports (`320px–1920px`) | `+6px` overflow @ `768px` | **`0px` overflow across all `8` viewports + `/sign-in`** | **`8` responsive grids + mobile nav fixed** |
| Client Initial Route Chunks | `/workspace`: `198.0 KB`, Layout: `109.9 KB`, `/`: `203.3 KB` | **`73.3 KB` (`-63%`), `58.6 KB` (`-46.7%`), `181.3 KB` (`-10.8%`)** | **Up to `-63.0%` initial route JS reduction** |
| Accessibility (Playwright Axe Chromium) | `6` basic page checks | **`16/16` Playwright E2E checks (`05` + `08`) PASS** | **Skip-link, `<main>`, mobile `<h1>`, focus rings, reduced motion** |
| Security & Secrets Hygiene | `verify-client-bundle-secrets`: `0` leaks | **`0` leaks, `0` critical env errors, XXE/Upload DoS guards** | **Verified IDOR, DB TX locking, SAML XXE & Upload hardening** |

---

## 11. Final Handover
- **Status**: `COMPLETE (PASS)` — All **14 Days** of `maintenance/14-day-engineering-sprint` executed, verified, merged to `main`, and pushed to `origin` and `personal`.
- **Next Recommended Action**: Ready to cut `engineering/7-day-system-transformation` from updated `main` and begin **Day 1** of the approved **7-Day Principal Engineering Transformation Sprint** upon user trigger (note remaining lockfile `npm audit` dependency triage & `/data-management` local persistence `BKLG-P1-01` are queued cleanly into the 7-day transformation scope).
