# 05 — Architecture Integrity Reassessment

**Document ID:** `CAMBIUM-AIR-2026-V2`  
**Baseline Commit:** `efa6d11` · **Auditor:** W2 (FE/BE Arch) + W3 (DB/Distributed) + W4 (AI/Integrations) + W6 (CI/DevEx)

---

## 1. Verdict on the Modular Monolith

**Keep the NestJS 12 modular monolith.** Domain boundaries across `28` module directories (`35` controllers, `52` registered entities, `27` migrations) map naturally to Cambium's research OS product surface. Splitting into microservices, Kafka, or Kubernetes today would **not** fix any verified defect — it would multiply the existing `forwardRef` coupling, single-replica state assumptions, and envelope inconsistencies.

The architectural debt sits **inside** the monolith, not in its deployment topology.

---

## 2. Structural Coherence Findings

### A. Circular Dependencies (`11` `forwardRef` sites; `2` real module cycles)
1. **3-module cycle:** `AiModule` (`ai.module.ts:26`) → `PrivacyModule` (`privacy.module.ts:25`) → `UploadModule` (`upload.module.ts:14`) → `AiModule`.
2. **2-module cycle:** `ChatModule` (`chat.module.ts:13`) ↔ `NotificationsModule` (`notifications.module.ts:14`).
3. **Additional `forwardRef` edges:** `AnalyticsModule` → `PrivacyModule` (`analytics.module.ts:18`), `AssistantModule` → `OpportunitiesModule` (`assistant.module.ts:17`).

*Recommendation:* Break cycles via NestJS internal domain events / outbox handlers or narrow port interfaces rather than microservices.

### B. Duplicate & Divergent Abstractions
| Concern | Current Duplication | Impact |
| :--- | :--- | :--- |
| **Input validation** | Global `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform` at `main.ts:150-155`) overridden **`33` times across `9` controllers** dropping `forbidNonWhitelisted`. | Unexpected properties silently stripped instead of rejected with `400`; inconsistent contract across API. |
| **SSRF protection** | `ssrf-validator.ts` (`0` prod callers), inline logic in `alert-notifier.service.ts:15-86`, minimal check in `s3-compatible-storage.provider.ts:94`. | Protection drift across outbound `fetch()` paths; crawlers bypass all three. |
| **AI telemetry** | `ai_telemetry_events` (`004`) AND `ai_request_telemetry` (`003`) both written per chat turn (`assistant.service.ts:414-475`) and summed together (`ai-observability.service.ts:246-271`). | **Double-counts spend** against `AI_DAILY_COST_CAP_USD`. |
| **Offline storage (FE)** | `client/lib/offline-queue.ts` (dead in app code), `client/lib/offline/offlineStorage.ts` (outbox), `client/lib/storage/offline-store.ts` (banner). | Status banner inspects a different IndexedDB store than queued optimistic mutations. |
| **AuthZ mechanisms** | `RolesGuard` (`43` refs), `PolicyGuard` (`13` refs), `AuthorizationPolicyService` (`14` refs), plus inline service ownership checks. | Increases odds of missing edge checks (e.g., `assertWorkspaceAccess` omitting `revokedAt`, `submitComplianceProtocol` skipping FK validation). |
| **Backup script formats** | `scripts/backup-db.sh` (`.dump` + `.sha256`) vs `scripts/backup-db.mjs` (`.dump` + `.meta.json`). | Operators cannot interchange artifacts between shell and Node restore scripts. |
| **API route prefixes** | No `setGlobalPrefix`; `4` conventions (`api/v1/*`: `11`, dual `api/`+`api/v1/`: `14`, triple: `6`, quadruple: `opportunities.controller.ts:40`). | Swagger bloat (`363` paths) and ambiguous client targets (`status/page.tsx` still mentions `/api/*`). |
| **Response envelopes** | No global response-shaping interceptor (`app.module.ts:98-124`). | Mix of `{ success, count, data }`, `{ success, data, ... }`, and bare entity arrays. |

### C. Frontend Monolith & Design-System Drift
- **Monolith sizes:** `HomePageClient.tsx` (`4,030`), `workspace/page.tsx` (`3,442`), `opportunities/page.tsx` (`3,013` WT / `1,992` HEAD), `settings/page.tsx` (`2,379`), `discover/page.tsx` (`2,370`), `os/page.tsx` (`1,980`), `community/page.tsx` (`1,893`), `publications/page.tsx` (`1,787`), `welcome/page.tsx` (`1,748`), `profile/page.tsx` (`1,610`), `client/lib/api.ts` (`1,550`).
- **Token bypass:** `16,047` arbitrary Tailwind hex utilities vs `12` TS/TSX `var(--*)` refs (`139` `var(--*)` inside `.css` files).
- **Component bypass:** `9/15` Radix wrappers in `client/components/ui/` have **`0` imports** (including `dialog.tsx`), while `36` raw `role="dialog"` sites exist across `30` files.
- **Route layout split:** `client/app/bookmarks/page.tsx` and `client/app/reader/page.tsx` are listed in `PROTECTED_PREFIXES` (`client/proxy.ts:27,30`) but live **outside** `(protected)/`, losing `ProtectedLayout`, `AuthGuard`, and `GlobalSidebar`. `AuthGuard.tsx:20` calls `useSearchParams()` without `<Suspense>` in `(protected)/layout.tsx:27`.
- **Data-fetching split:** `@tanstack/react-query` used in `6` files (`3` pages) vs `12` direct `fetch()` files and `31` `localStorage.` files.

### D. Backend Hygiene & Hidden Infrastructure Assumptions
- **Orphan folder:** `server/src/modules/reader/` contains only `document-parser.service.ts` (no module/controller).
- **Private field coupling:** `multi-tier-cache.service.ts:141` reaches into `(this.redisService as any).client`.
- **Hidden Redis/single-replica assumptions:** `EventsService` SSE `Subject`, `ChatGateway` `roomPresence`/`sectionLocks`, `MultiTierCacheService` L1 FIFO cache, `pendingTotpSecrets`, `seenAssertionIds`, `DeadlineDigestWorker.lastDispatchedWeekKey`, and `AlertNotifierService.lastSentAt` all assume **exactly 1 API process**.
- **Hidden non-strict TS:** `server/tsconfig.json:15-19` disables `strictNullChecks`, `noImplicitAny`, `strictBindCallApply`, `forceConsistentCasingInFileNames`, and `noFallthroughCasesInSwitch` (contradicting `server/README.md`!).
- **Transaction & audit boundary split:** `BillingService.appendBillingAudit` writes inside the DB transaction (`billing.service.ts:74-129`); `AuditInterceptor` writes asynchronously in RxJS `tap()` (`audit.interceptor.ts:91-106`), risking silent loss on crash/shutdown.

---

## 3. Architectural Strengths to Preserve
1. Clean domain separation across NestJS feature modules (`auth`, `opportunities`, `proposals`, `peer-review`, `projects`, `funding`, `institution`, `audit`, `billing`, `privacy`, `upload`, `ingestion`, `ai`, `assistant`, `analytics`).
2. Pluggable `ArtifactStorageProvider` (`LocalDiskStorageProvider` / `S3CompatibleStorageProvider`) landed cleanly in Slice 7.
3. Shared single-source-of-truth helpers where applied (`audit-hash.util.ts`, `db-tls.mjs`, `plan-entitlements.ts`, `institution-access.util.ts`).
4. Graceful ₹0 fallback design (PG `background_jobs`, outbox relay, deterministic fallback AI when keys unset).
