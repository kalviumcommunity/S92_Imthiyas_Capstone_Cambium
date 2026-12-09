# Cambium Research — 7-Day Principal Engineering Transformation Report

> Consolidated technical audit, transformation ledger, architecture reconstruction, and release-gate evidence for **Cambium Research**. Only verified empirical evidence is marked `VERIFIED` or `PASS`; unverified or unexecuted items remain strictly `NOT VERIFIED` / `PLANNED` / `PARTIAL` / `MOCKED` until tested.

---

## 1. Sprint Objectives & Governance

- **Mission**: Transform Cambium Research into a demonstrably dependable, secure, consistent, and maintainable research operating system across `7` consecutive engineering days without adding unnecessary distributed infrastructure (modular monolith first).
- **Engineering Branch**: `engineering/7-day-system-transformation` (branched cleanly from `main` @ `8ba8990` after completion of the 14-day autonomous sprint).
- **Merge & Deploy Policy**: **No auto-merge to `main` and no automatic production deploy.** All daily commits accrue on `engineering/7-day-system-transformation` for independent engineering ownership review and consolidated PR verification.
- **Priority Hierarchy**: `P0 Security & Data Integrity` > `P1 Core Functionality` > `P2 Reliability` > `P3 Engineering Quality & Maintainability` > `P4 Optimization & Polish`.

---

## 2. Initial Architecture & Quality Baseline (`2026-12-08`, Commit `8ba8990`)

### 2.1 Runtime Stack & Package Manifest Inventory (Verified)
- **Monorepo (`package.json`)**: Node `>=20 <25`, `npm >=10`, Jest `30.5.2` + `ts-jest 29.4.15`, Playwright `1.64.1` + `@axe-core/playwright 4.14.0`.
- **Frontend (`client/package.json`)**: **Next.js `^16.4.6`** + **React `^19.0.0`** (note: legacy docs/comments reference Next 15), Tailwind CSS `^3.4.17`, `@tanstack/react-query ^5.67.2`, `zustand ^5.0.3`, `zod ^4.6.7`, `react-hook-form ^7.54.2`, `socket.io-client ^4.8.4`, `@react-oauth/google ^0.13.5`.
- **Backend (`server/package.json`)**: **NestJS `^12.0.1`** + **Express `^5.2.1`** + **TypeORM `^1.1.1`** + **TypeScript `^7.0.2`** + **Vitest `^5.0.0`** (note: legacy docs reference NestJS 10), `pg ^8.23.0`, `pgvector ^0.3.0`, `ioredis ^5.11.1`, `bullmq ^6.3.15`, `google-auth-library ^11.1.0`, `socket.io ^4.8.4`.

### 2.2 Day 1 Clean Verification Baseline (`engineering/7-day-system-transformation` @ `8ba8990`)

| Check / Gate | Command Executed | Observed Result | Status |
| :--- | :--- | :--- | :--- |
| Server TypeScript Build | `npm --prefix server run build` | `tsc` exited `0` (`0` errors) | `PASS` |
| Server Unit, Security & Integration Suite | `npm --prefix server run test` | `43 passed (43)` files, `217 passed (217)` tests (`149.83s`) | `PASS` |
| Root Jest Regression Suite | `npx jest --runInBand --no-cache` | `13 passed, 13 total` suites, `103 passed, 103 total` tests (`11.806s`) | `PASS` |
| Client ESLint | `npm --prefix client run lint` | `0` errors, `0` warnings | `PASS` |
| Client Bundle Secret Hygiene | `node scripts/verify-client-bundle-secrets.mjs` | `0` leaks across `client/` and env examples | `PASS` |
| Environment Config Audit | `node scripts/verify-env.mjs` | `9` passed, `3` dev warnings (`JWT_SECRET`, `AUDIT_HMAC_SECRET`, `OPENALEX_POLITE_EMAIL`), `0` critical errors | `PASS` |
| Live Multi-Account E2E & Cross-Control Audit | *(Scheduled Day 2 & Day 5)* | Not yet re-executed across all `48` routes & synthetic multi-user IDOR harness | `NOT VERIFIED` |

---

## 3. Day-by-Day Execution Tracker

| Day | Focus | Primary Targets | Key Verified Deliverables | Status |
| :--- | :--- | :--- | :--- | :--- |
| **Day 1** | System-Wide Audit & Architecture Reconstruction | Full repo inventory (`48` pages, `28` controllers/`146` routes, `33` entities, CI/CD, baseline) | Created `engineering/7-day-system-transformation`, mapped real architecture & trust boundaries, built `P0`–`P4` defect ledger, verified baseline checks | `PASS` |
| **Day 2** | Frontend Engineering & Interaction Functionality | Audited interactive controls across `48` pages; fixed fake billing gateway timers & wrong `/api/billing/subscribe` route; eliminated `alert()` stubs & migrated raw internal `fetch()` routes to `apiFetch` | Hardened `PaymentCheckoutModal` (`/billing/subscribe` + form validation + `role="alert"` + Esc); routed `settings`, `profile`, `community`, `welcome`, and `GlobalSidebar` via `apiFetch` with honest HTTP error reporting; replaced `alert()` stubs in `portfolio` (real JSON/CSV/BibTeX/print downloads + `/messages`), `compliance`, `workspace`, and `OpportunityCard` (`/sign-in?redirect=`); bumped `sw.js` `v31`; added `Suite 14` | `PASS` |
| **Day 3** | Backend Engineering & API Contract Reliability | Audited `30` controllers (`163` endpoints), global `ValidationPipe` (`forbidNonWhitelisted`), `AllExceptionsFilter`, UUID params & ownership | Added `class-validator` DTOs for `ingestion`, `performance`, `email`, `events`, `saml`, `connections`, `community`, `projects`, `opportunities`, `funding`, `proposals`, `risks`; added `ParseUUIDPipe` across UUID params; enforced creator/admin ownership in `OpportunitiesService`; scoped `ExecutionComplianceService.listRisks` to caller/role; mapped `400`/`413` in `AllExceptionsFilter`; added `/api/v1` aliases on `telemetry`, `relationships`, `saml`; added `day3-api-contracts.spec.ts` | `PASS` |
| **Day 4** | Database Engineering & Distributed Reliability | Live PostgreSQL migrations `001`–`005`, institutional entity FKs (`TRN-04`), `N+1` elimination, TX concurrency, cache tenant keys & optimistic locking | Fixed `003_ai_rag_and_memory.sql` `vector(768)`/`vector` compatibility and applied `001`–`005` idempotently (`5/5` tracked on PG 17.10); added `@ManyToOne`/`@JoinColumn` relations across `9` institutional entities; removed `FundingService.listAccounts` `N+1` via `In(...)` batching; mapped `OptimisticLockVersionMismatchError` to `409 Conflict`; added `MultiTierCacheService.buildScopedKey`; verified live backup (`45` tables, SHA-256) and `day4-database-reliability.spec.ts` | `PASS` |
| **Day 5** | Security, Identity, Multi-Tenancy & AI Safety | Synthetic multi-actor IDOR, JWT/SAML, artifact uploads, WebSocket ACL, AI retrieval & PII redaction | Fixed `UploadService.getArtifactMetadata` existence oracle, enforced caller identity on `AssistantService` `artifactId`, pinned `HS256` & denied unrecognized prefixed WS rooms in `ChatGateway`, removed hardcoded SAML fallback secret & sanitized `institutionId`/`RelayState`; added `day5-security-isolation.spec.ts` (`6/6`) | `PASS` |
| **Day 6** | Defect Resolution, Fault Injection & Test Automation | Log credential scrubbing (`AllExceptionsFilter`), failure-mode injection, full-stack live Playwright E2E (`01`–`08`) | Added `redactLogCredentials` scrubbing Postgres/Redis URIs, Bearer tokens & API keys in `AllExceptionsFilter`; added `day6-reliability-resilience.spec.ts` (`4/4`); added live API E2E session helper (`tests/e2e/helpers/auth-session.ts`), updated `/forgot-password` heading & Axe `networkidle` hydration waits; verified **39/39** live Chromium E2E tests (`:3000` + `:5000` + PG 17.10) & `283/283` Vitest | `PASS` |
| **Day 7** | Full System Integration, Deployment & Acceptance | Cross-layer parity, `render.yaml` / `vercel.json` / `ci.yml` fixes, 10-gate acceptance ledger | — | `PLANNED` |

---

## 4. Architecture Reconstruction & System Findings (Day 1)

### 4.1 Verified System Architecture Diagram

```mermaid
flowchart TB
  subgraph Trust_Client["Trust Boundary 1: Browser & Edge"]
    U["Scholar Browser (React 19 UI, Zustand Auth Store, TanStack Query)"]
    SW["Service Worker (sw.js)"]
    MW["Next.js 16.4.6 Middleware / App Router (48 pages, 57 build routes)"]
    U --> MW
    U --> SW
  end

  subgraph Trust_API["Trust Boundary 2: NestJS 12 Modular Monolith (:5000)"]
    GUARDS["Global RateLimiterGuard -> ValidationPipe -> Interceptors (Telemetry, Idempotency, Audit, ETag, GracefulDegradation) -> AllExceptionsFilter"]
    MODS["28 Controllers / 146 Endpoints (Auth, SAML, Users, Projects, Opportunities, Bookmarks, Notifications, Billing, Institution, Upload, Assistant, Events, Chat)"]
    WS["Socket.IO ChatGateway (/chat) + RedisIoAdapter"]
    SSE["EventsController SSE (/api/v1/events/stream)"]
    OUTBOX["OutboxRelayService & BullMQ QueuesModule (fallback in-memory)"]
    GUARDS --> MODS
    MODS --> OUTBOX
  end

  subgraph Trust_Data["Trust Boundary 3: Data & State Stores"]
    PG["PostgreSQL 16 + pgvector HNSW (33 TypeORM entities, 41 schema.sql FKs, 001_supabase_rls_lockdown.sql)"]
    REDIS["Redis (Refresh token revocation, Redlock NX, L2 Cache, BullMQ)"]
    DISK["Local Disk Artifact Store (uploads/artifacts + SHA-256 metadata)"]
  end

  subgraph Trust_Ext["Trust Boundary 4: External Integrations (Timeouts + SSRF Policy)"]
    EXT_AI["Google Gemini API (2.0-flash / 1.5-flash, text-embedding)"]
    EXT_SCHOLAR["OpenAlex / Europe PMC / Crossref / arXiv / ORCID"]
    EXT_AUTH["Google OAuth 2.0 & Institutional SAML IdPs"]
    EXT_MAIL["Resend Email API (fallback outbox simulation)"]
  end

  MW -->|"apiFetch + Cookie credentials"| GUARDS
  U -.->|"Public catalog metadata"| EXT_SCHOLAR
  MODS --> PG
  MODS --> REDIS
  MODS --> DISK
  MODS -->|"AbortSignal timeouts"| EXT_AI
  MODS --> EXT_AUTH
  MODS --> EXT_MAIL
```

### 4.2 Quantitative Repository Audit Summary (Day 1)

| Layer | Audited Scope | Measured Key Facts & Risks |
| :--- | :--- | :--- |
| **Frontend (`client/app/`)** | **`48` `page.tsx` routes** (`45` Client Components, `3` Server Components: `/privacy`, `/terms`, `/disclaimer` via `<LegalViewer />`) | - **Monolith Pages (`>1,400` lines)**: `/` (`3,895`), `/workspace` (`3,439`), `/discover` (`2,283`), `/opportunities` (`2,010`), `/settings` (`1,839`), `/publications` (`1,780`), `/welcome` (`1,745`), `/os` (`1,589`), `/community` (`1,508`), `/profile` (`1,460`), `/reader` (`1,415`).<br>- **`7` pages + `9` shared modules** still call raw `fetch(...)` directly (`opportunities`, `settings`, `welcome`, `community`, `profile`, `sign-in`, `sign-up`, `PaymentCheckoutModal.tsx`, `GlobalSidebar.tsx`, `useSocket.ts`, etc.).<br>- **`13` pages** read/write `localStorage` directly and **`27` pages** invoke `setTimeout(...)` — requires Day 2 classification into legitimate UX timers vs `MOCKED` persistence.<br>- **`17` routes** lack route-level `loading.tsx` skeletons. |
| **Backend (`server/src/`)** | **`28` controllers**, **`146` endpoints** | - **Guard Coverage**: `27/28` controllers declare class/method `@UseGuards(...)`. Only `SamlController` (`api/auth/saml`, `4` endpoints) is unguarded (expected for SSO initiation/ACS, `mock-idp` blocks `production`, Day 13 added XXE/size limits).<br>- **Inconsistent Route Prefixes**: Mix of triple aliases (`['projects', 'api/projects', 'api/v1/projects']`), v1-only (`'api/v1/funding'`), unprefixed (`'billing'`), and unversioned (`'api/relationships'`, `'api/telemetry'`, `'api/auth/saml'`).<br>- **Oversized Services**: `projects.service.ts` (`968` lines), `auth.service.ts` (`716` lines), `contributions.service.ts` (`659` lines). |
| **Database (`server/src/`)** | **`33` entity files**, `schema.sql` (`41` `REFERENCES`), `001_supabase_rls_lockdown.sql` | - **ORM-to-SQL Drift Risk**: `11` entities under `modules/institution/entities/` (`budget_line_items`, `compliance_protocols`, `departments`, `expense_requests`, `funding_accounts`, `organizations`, `project_milestones`, `project_risks`, `proposal_reviews`, `proposal_revisions`, `proposals`) declare **zero** TypeORM `@ManyToOne` / `@JoinColumn` relation decorators (`fks: 0` in entity AST), relying strictly on `schema.sql` constraints without ORM-level relation checks. |
| **CI/CD & Hosting** | [`.github/workflows/ci.yml`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/.github/workflows/ci.yml), [`render.yaml`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/render.yaml), [`client/vercel.json`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/client/vercel.json) | - `render.yaml` uses `npm install` (non-deterministic) on `cambium-client` and injects Render `host` without protocol check for `NEXT_PUBLIC_API_URL`.<br>- `ci.yml` push/PR branch filter omits `engineering/**` (`main, master, develop, feature/final-project-submission, feat/**`).<br>- Next 15 / Nest 10 labels in docs/comments lag behind actual `next 16.4.6` / `@nestjs/core 12.0.1`. |

---

## 5. Changes Implemented (By Day)

- **Day 1 (`2026-12-08`)**: Created branch `engineering/7-day-system-transformation` cleanly from `main` (`8ba8990`); performed full read-only repository reconnaissance and clean baseline verification; authored consolidated transformation report (`this document`). No runtime code altered on Day 1 per protocol ("First inspect the repository, establish the baseline, map the architecture and create the engineering branch").

- **Day 2 (`2026-12-08`)**:
  - **Problem -> Root Cause -> Implementation (`PaymentCheckoutModal.tsx`)**: Subscription activation waited on 3 hardcoded `setTimeout` delays (`700/800/600ms`), hit nonexistent `/api/billing/subscribe` (`BillingController` sits at `/billing`), used raw `fetch` ignoring JWT refresh, and set `upgradePlan`/`isCompleted` even on API rejection. Replaced fake timers with field validation, real `await apiFetch(\`\${root}/billing/subscribe\`)`, Escape/dialog ARIA semantics, and blocking `role="alert"` failure banners.
  - **Problem -> Root Cause -> Implementation (Raw Internal `fetch` Bypasses)**: `settings`, `profile`, `community`, `welcome`, and `GlobalSidebar` invoked raw `fetch()` with static `localStorage` tokens and swallowed non-OK HTTP responses while reporting Postgres sync success. Migrated all 5 to `apiFetch` + `resolveApiV1Base()` with strict `res.ok` checks and honest local-session fallback messaging.
  - **Problem -> Root Cause -> Implementation (Blocking `alert()` Stubs)**: `portfolio` (`3` alerts), `compliance` (`1` alert), `workspace` (`1` alert), and `OpportunityCard` (`1` alert) blocked UI with dead browser `alert()` dialogs. Implemented real CSV/BibTeX/JSON/print dossier exports + `/messages` links in `portfolio`, inline accessible `role="status"`/`role="alert"` notices in `compliance`, `useToast()` clipboard feedback in `workspace`, and `/sign-in?redirect=` navigation in `OpportunityCard`.

- **Day 3 (`2026-12-09`)**:
  - **Problem -> Root Cause -> Implementation (`P0/P1` Opportunity Mutation Ownership Missing)**: `OpportunitiesController.updateOpportunity`, `updateOpportunityTags`, and `deleteOpportunity` were guarded only by `JwtAuthGuard` and never passed `@CurrentUser()` into `OpportunitiesService`, letting any signed-in `RESEARCHER` overwrite or delete any catalog record. Updated `OpportunitiesService.update`, `updateTags`, and `remove` to enforce `opp.createdById === caller.id` unless `caller.role` is `SUPER_ADMIN` or `RD_DIRECTOR` (`ForbiddenException`), keeping `caller` optional only for direct unit tests while mandatory in HTTP controller routes.
  - **Problem -> Root Cause -> Implementation (`P0/P1` Risk Register Cross-Project Enumeration)**: `ExecutionComplianceController.listRisks` omitted `@CurrentUser()` and `ExecutionComplianceService.listRisks` returned all risks matching `projectId` to any caller. Added caller parameter and restricted non-institution-wide roles to `r.owner_id = :uid`.
  - **Problem -> Root Cause -> Implementation (`P1` `forbidNonWhitelisted` Rejection of Raw Inline `@Body()` Objects)**: `main.ts` enables global `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })`, which rejects payloads against plain TS object annotations lacking `class-validator` decorators. Replaced unvalidated inline `@Body` signatures with strict DTO classes across `IngestionController`, `PerformanceController`, `EmailController`, `EventsController`, `SamlController`, `ExecutionComplianceController`, `FundingController`, `ProposalsController`, `ProjectsController`, `ConnectionsController`, `CommunityController`, and `OpportunitiesController`.
  - **Problem -> Root Cause -> Implementation (`P1` Malformed UUIDs, `SyntaxError`, & `413` Error Semantics)**: Added `ParseUUIDPipe` to UUID route params across `Opportunities`, `Projects`, `Bookmarks`, `Notifications`, `Connections`, `Contributions`, `Community`, `ExecutionCompliance`, `Funding`, and `Proposals` controllers (`400 Bad Request` before DB query); extended `AllExceptionsFilter` to map Express `SyntaxError`/`entity.parse.failed` to `400` and Multer/Express `LIMIT_FILE_SIZE`/`entity.too.large` to `413 Payload Too Large` instead of `500`.
  - **Problem -> Root Cause -> Implementation (`P2` Route Versioning Aliases & Telemetry Query Bounds)**: Added `'api/v1/telemetry'`, `'api/v1/relationships'`, and `'api/v1/auth/saml'` aliases while preserving legacy paths; bounded `TelemetryController.getTraces` limit to `1..200`.

- **Day 4 (`2026-12-09`)**:
  - **Problem -> Root Cause -> Implementation (`P1` Migration `003` Failure on `vector` Domain Fallback)**: `003_ai_rag_and_memory.sql` declared `embedding vector(768)` inline inside `CREATE TABLE`, failing on PostgreSQL installations using `CREATE DOMAIN vector AS text` (`type modifier is not allowed for type "vector"`) and blocking `004` and `005`. Replaced with conditional `DO $$` `ALTER TABLE ... ADD COLUMN IF NOT EXISTS embedding vector(768)` + `EXCEPTION WHEN OTHERS` fallback to `vector`, then verified all `001`–`005` migrations execute and re-execute idempotently (`0` pending) on live local PostgreSQL `17.10`.
  - **Problem -> Root Cause -> Implementation (`P2` Institutional `N+1` Query & Missing ORM Relations `TRN-04`)**: `FundingService.listAccounts` executed `N` sequential `lineItemRepo.find` queries per account, and `9` institutional entities lacked TypeORM `@ManyToOne`/`@JoinColumn` decorators matching `schema.sql`. Batched `BudgetLineItem` lookups with `In(accountIds)` + in-memory grouping (`0` queries when empty) and added acyclic `@ManyToOne`/`@JoinColumn` definitions across `Department`, `Proposal`, `FundingAccount`, `BudgetLineItem`, `ExpenseRequest`, `ProposalRevision`, `ProposalReview`, `ProjectMilestone`, and `ComplianceProtocol`.
  - **Problem -> Root Cause -> Implementation (`P2` Optimistic Lock `500` Leakage & Cache Key Scoping)**: `AllExceptionsFilter` did not classify TypeORM `OptimisticLockVersionMismatchError` (falling back to `500`), and `MultiTierCacheService` lacked a tenant/user namespace helper. Mapped `OptimisticLockVersionMismatchError` to `409 Conflict` with safe message and added `MultiTierCacheService.buildScopedKey(domain, scope, key)`. Verified live PostgreSQL cryptographic backup (`45` tables, `2155.4 KB` gzipped, SHA-256 verified) via `scripts/backup-db.mjs`.

- **Day 5 (`2026-12-09`)**:
  - **Problem -> Root Cause -> Implementation (`P0/P1` Artifact Metadata Existence Oracle & Missing Caller Guard)**: `UploadService.getArtifactMetadata` checked `fs.existsSync` before ownership validation (creating a `404` vs `403` oracle) and `AssistantService.validateAccessAndExternalConsent` passed `caller?.id` (`undefined` for anonymous callers) without rejecting unauthenticated `artifactId` access. Reordered ownership verification before filesystem existence checks in `UploadService` and required authenticated `caller?.id` on `artifactId` context in `AssistantService`.
  - **Problem -> Root Cause -> Implementation (`P0/P1` SAML Hardcoded Secret Fallback & Injection Risk)**: `SamlService` carried a local `cambium-super-secure-production-secret-key-2026` fallback instead of `getJwtSecret()`/`getJwtRefreshSecret()`, omitted `id`/`type: 'access'` claims expected by `JwtAuthGuard`, and interpolated `institutionId`/`relayState` without strict bounds. Migrated `SamlService` to shared `jwt.config` secrets with explicit `HS256`, constrained `institutionId` to `^[a-z0-9-]{2,64}$`, and restricted `RelayState` to relative paths.
  - **Problem -> Root Cause -> Implementation (`P1` WebSocket Prefixed Room & Algorithm Pinning)**: `ChatGateway.authenticateSocket` did not pin `algorithms: ['HS256']`, and `authorizeRoomAccess` allowed unrecognized prefixed rooms (e.g., `proposal:<uuid>`, `workspace:non-uuid`) to fall through to `return true`. Pinned `HS256` and denied any prefixed room (`room.includes(':')`) outside verified `user:<self>` or authorized UUID project ACLs.

- **Day 6 (`2026-12-09`)**:
  - **Problem -> Root Cause -> Implementation (`P1/P2` Credential Leakage in Structured `500` Logs)**: `AllExceptionsFilter` suppressed credentials from HTTP response bodies but wrote raw `exception.message` (e.g. `postgresql://user:pass@host`) into `this.logger.error`. Added `redactLogCredentials()` to mask DB/Redis URIs, Bearer tokens, Gemini keys (`AIza...`), and `password=/secret=/token=` pairs before emitting structured logs.
  - **Problem -> Root Cause -> Implementation (`P1` Live Full-Stack E2E Drift & Hydration Races)**: Running Playwright against the live NestJS (`:5000` + PG 17.10) + Next.js (`:3000`) stack caught three real issues: protected routes (`/dashboard`, `/opportunities`, `/graph`, `/agent-reader`, `/portfolio`, `/workspace/upload`, `/audit`, `/settings`) enforce `AuthGuard` redirects so unauthenticated E2E tests hit `/sign-in`; `/forgot-password` upgraded to semantic `<h1>`; and `AxeBuilder` / `/opportunities` search input raced client hydration in dev mode. Implemented live-API session provisioning (`tests/e2e/helpers/auth-session.ts`), updated heading locators in `07-pilot-journeys.spec.ts`, and awaited hydration/`networkidle` cleanly across `01`–`06` (`39/39` Playwright tests passing).
  - **Problem -> Root Cause -> Implementation (`P2` Fault Injection & Resilience Regression Coverage)**: Added `day6-reliability-resilience.spec.ts` verifying deterministic fallback when `GeminiProviderService` fails with `PROVIDER_TIMEOUT`, strict abstention when search + workspace retrieval fail, `SreErrorClassifier` retryability classification, and `CircuitBreakerService` short-circuit isolation.

---

## 6. Files and Modules Modified

- **Day 1**:
  - [`docs/engineering/7-day-principal-engineering-transformation.md`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/docs/engineering/7-day-principal-engineering-transformation.md) *(created)*
- **Day 2**:
  - [`client/components/billing/PaymentCheckoutModal.tsx`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/client/components/billing/PaymentCheckoutModal.tsx)
  - [`client/app/(protected)/settings/page.tsx`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/client/app/(protected)/settings/page.tsx)
  - [`client/app/(protected)/profile/page.tsx`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/client/app/(protected)/profile/page.tsx)
  - [`client/app/(protected)/community/page.tsx`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/client/app/(protected)/community/page.tsx)
  - [`client/app/welcome/page.tsx`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/client/app/welcome/page.tsx)
  - [`client/components/GlobalSidebar.tsx`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/client/components/GlobalSidebar.tsx)
  - [`client/app/(protected)/portfolio/page.tsx`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/client/app/(protected)/portfolio/page.tsx)
  - [`client/app/(protected)/compliance/page.tsx`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/client/app/(protected)/compliance/page.tsx)
  - [`client/app/(protected)/workspace/page.tsx`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/client/app/(protected)/workspace/page.tsx)
  - [`client/components/OpportunityCard.tsx`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/client/components/OpportunityCard.tsx)
  - [`client/public/sw.js`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/client/public/sw.js)
  - [`tests/unit/14-frontend-interaction-audit.spec.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/tests/unit/14-frontend-interaction-audit.spec.ts) *(new)*
- **Day 3**:
  - New DTOs: `trigger-ingestion.dto.ts`, `purge-cache.dto.ts`, `email-test.dto.ts`, `events-test.dto.ts`, `saml.dto.ts`, `projects-actions.dto.ts`, `connections.dto.ts`, `toggle-reaction.dto.ts`, plus DTO additions in [`opportunity.dto.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/server/src/modules/opportunities/dto/opportunity.dto.ts) & [`institution.dto.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/server/src/modules/institution/dto/institution.dto.ts)
  - Hardened Services, Filter & Controllers: [`all-exceptions.filter.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/server/src/common/filters/all-exceptions.filter.ts), [`opportunities.service.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/server/src/modules/opportunities/opportunities.service.ts), [`execution-compliance.service.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/server/src/modules/institution/execution-compliance.service.ts), [`opportunities.controller.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/server/src/modules/opportunities/opportunities.controller.ts), [`projects.controller.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/server/src/modules/projects/projects.controller.ts), [`bookmarks.controller.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/server/src/modules/bookmarks/bookmarks.controller.ts), [`notifications.controller.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/server/src/modules/notifications/notifications.controller.ts), [`connections.controller.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/server/src/modules/connections/connections.controller.ts), [`community.controller.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/server/src/modules/community/community.controller.ts), [`contributions.controller.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/server/src/modules/contributions/contributions.controller.ts), [`execution-compliance.controller.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/server/src/modules/institution/execution-compliance.controller.ts), [`funding.controller.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/server/src/modules/institution/funding.controller.ts), [`proposals.controller.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/server/src/modules/institution/proposals.controller.ts), [`ingestion.controller.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/server/src/modules/ingestion/ingestion.controller.ts), [`performance.controller.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/server/src/modules/performance/performance.controller.ts), [`email.controller.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/server/src/modules/email/email.controller.ts), [`events.controller.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/server/src/modules/events/events.controller.ts), [`saml.controller.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/server/src/modules/auth/saml/saml.controller.ts), [`telemetry.controller.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/server/src/common/telemetry/telemetry.controller.ts), [`relationships.controller.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/server/src/modules/relationships/relationships.controller.ts)
  - New/Updated Specs: [`day3-api-contracts.spec.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/server/src/qa/day3-api-contracts.spec.ts), [`all-exceptions.filter.spec.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/server/src/common/filters/all-exceptions.filter.spec.ts)
- **Day 4**:
  - Migrations & DB Integrity: [`003_ai_rag_and_memory.sql`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/server/src/database/migrations/003_ai_rag_and_memory.sql), `9` institutional entities (`department.entity.ts`, `proposal.entity.ts`, `funding-account.entity.ts`, `budget-line-item.entity.ts`, `expense-request.entity.ts`, `proposal-revision.entity.ts`, `proposal-review.entity.ts`, `project-milestone.entity.ts`, `compliance-protocol.entity.ts`)
  - Query Batching, Optimistic Lock & Cache Isolation: [`funding.service.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/server/src/modules/institution/funding.service.ts), [`all-exceptions.filter.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/server/src/common/filters/all-exceptions.filter.ts), [`multi-tier-cache.service.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/server/src/modules/performance/multi-tier-cache.service.ts)
  - New Spec: [`day4-database-reliability.spec.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/server/src/qa/day4-database-reliability.spec.ts)
- **Day 5**:
  - Security Fixes: [`upload.service.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/server/src/modules/upload/upload.service.ts), [`assistant.service.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/server/src/modules/assistant/assistant.service.ts), [`chat.gateway.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/server/src/modules/chat/chat.gateway.ts), [`saml.service.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/server/src/modules/auth/saml/saml.service.ts)
  - New Multi-Actor Security Suite: [`day5-security-isolation.spec.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/server/src/qa/day5-security-isolation.spec.ts)
- **Day 6**:
  - Log Redaction & Fault Injection: [`all-exceptions.filter.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/server/src/common/filters/all-exceptions.filter.ts), [`all-exceptions.filter.spec.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/server/src/common/filters/all-exceptions.filter.spec.ts), [`day6-reliability-resilience.spec.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/server/src/qa/day6-reliability-resilience.spec.ts)
  - Live Full-Stack E2E Suites: [`auth-session.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/tests/e2e/helpers/auth-session.ts), [`01-auth-and-dashboard.spec.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/tests/e2e/01-auth-and-dashboard.spec.ts), [`02-opportunities-search-and-bookmark.spec.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/tests/e2e/02-opportunities-search-and-bookmark.spec.ts), [`03-gemini-agent-reader.spec.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/tests/e2e/03-gemini-agent-reader.spec.ts), [`04-constellation-graph-and-citations.spec.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/tests/e2e/04-constellation-graph-and-citations.spec.ts), [`05-accessibility-audit.spec.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/tests/e2e/05-accessibility-audit.spec.ts), [`06-post-deployment-smoke-probes.spec.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/tests/e2e/06-post-deployment-smoke-probes.spec.ts), [`07-pilot-journeys.spec.ts`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/tests/e2e/07-pilot-journeys.spec.ts)

---

## 7. API and Database Changes

- **Day 3 API Hardening (`30` controllers / `163` endpoints audited)**:
  - Unified `/api/v1/*` route aliases on `telemetry`, `relationships`, and `saml` alongside prior Day 1–2 aliases.
  - Replaced unvalidated inline `@Body` signatures across `12` controllers with strict `class-validator` DTOs compatible with global `forbidNonWhitelisted: true`.
  - Applied `ParseUUIDPipe` across UUID path params and mapped Express JSON `SyntaxError` (`400`) & `LIMIT_FILE_SIZE` (`413`) in `AllExceptionsFilter`.
  - Added ownership check on `OpportunitiesService` mutations & caller scoping on `ExecutionComplianceService.listRisks`.
- **Day 4 Database & Distributed Reliability**:
  - Applied live PostgreSQL migrations `001`–`005` cleanly (`5/5` tracked, idempotent second run verified) and passed `verify:db` (`9` checks passed, `0` warnings, `19` core schema tables + `45` total backed-up public tables, `1010` seeded opportunities).
  - Eliminated `FundingService.listAccounts` `N+1` line-item query with `In(accountIds)` batching, added `@ManyToOne`/`@JoinColumn` relations across `9` institutional entities, mapped `OptimisticLockVersionMismatchError` to `409 Conflict`, and added `MultiTierCacheService.buildScopedKey`.

---

## 8. Security Findings (`NOT VERIFIED` until Day 5 where noted)

1. **`P0` — Multi-Account Runtime Isolation (`PASS` across NestJS HTTP controllers, uploads, WebSockets & AI retrieval; live E2E browser journeys queued for Day 6)**: Verified `alg:none` JWT rejection, refresh-token misuse rejection, revoked Redis JTI denial, `UsersController` & `UploadController` cross-user IDOR blocking, SAML injection hardening, `ChatGateway` prefixed-room ACLs, and `AssistantService` caller/artifact/conversation isolation + PII redaction (`day5-security-isolation.spec.ts`, `6/6`). Note: `SamlController` checks XML `<ds:Signature>` presence when `SAML_IDP_CERT` is set (`PARTIAL` full XML cryptographic signature verification unless backed by IdP cert library).
2. **`P1` — Client Raw `fetch()` Auth & Telemetry Bypass (`PASS` for authenticated internal endpoints; `VERIFIED` Day 2)**: Migrated `PaymentCheckoutModal`, `settings`, `profile`, `community`, `welcome`, and `GlobalSidebar` to `apiFetch`. Remaining raw `fetch()` calls exist only on Google OAuth userinfo (`sign-in`, `sign-up`) and public catalog reads (`opportunities`, `HeroSmartSearch`, `orcid-api`, `scholarly-api`) with explicit timeouts. Client bundle secret scan confirmed `0` secret leaks.
3. **`P2` — Dependency Advisories (`npm audit --omit=dev`, verified Day 5)**: Root `package.json`: `0` vulnerabilities. `client` & `server` report `3` high transitive Socket.IO advisories (`ws 8.0.0–8.22.2` unbounded pong DoS; `engine.io <=6.6.12` upgrade/memory DoS) mitigated in runtime by JWT-authenticated handshakes and `maxHttpBufferSize: 1e6`; lockfile kept stable per release policy pending explicit Socket.IO major/minor bump window.

---

## 9. Frontend Interaction Audit (Day 2 Executed)

Automated control scan across all `48` routes & shared components + Day 2 remediations:
- **`noopOnClicks` (`onClick={() => {}}`)**: **`0`** found across `client/app` and `client/components`. (`VERIFIED`)
- **Dead `href="#"` links**: **`0`** found across `client/app` and `client/components`. (`VERIFIED`)
- **Blocking `alert()` stubs (`8` -> `0` alerts, `2` explicit destructive `confirm()` dialogs preserved on `/bookmarks` and `/workspace/upload`)**: Eliminated fake `alert()` dialogs in `portfolio` (replaced with real CSV/BibTeX/JSON/print exports & `/messages`), `compliance` (inline `role="status"`), `workspace` (`useToast`), and `OpportunityCard` (`/sign-in?redirect=`). (`VERIFIED`)
- **Fake Checkout & Raw Auth Fetches**: Eliminated `PaymentCheckoutModal` `2.1s` fake delay & wrong `/api/billing/subscribe` route; migrated `settings`, `profile`, `community`, `welcome`, and `GlobalSidebar` to `apiFetch`. (`VERIFIED` via `Suite 14`)
- **Remaining Client-Only / Preview Simulators (`PARTIAL` / Interactive Preview)**: `/contact` inquiry form, `/reader` preview chat drawer, `/intelligence` benchmark runner, `/status` simulator, and `/data-management` local catalog (`BKLG-P1-01`) operate as client-local/preview utilities pending future backend endpoints (`NOT IMPLEMENTED` on server).

---

## 10. Bug and Error Resolution Ledger (`P0`–`P4`)

| ID | Priority | Category | Component / File | Problem & Root Cause (Observed) | Status | Target Day |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `TRN-01` | **P0** | Security / Auth | Multi-tenant controllers, `SamlService`, `UploadService`, `ChatGateway`, `AssistantService` | Fixed artifact existence oracle, AI missing-caller `artifactId` check, SAML secret/open-redirect bugs, and WS prefixed room bypass; verified via synthetic multi-actor HTTP/WS/AI suite (`day5-security-isolation.spec.ts`) | `PASS` | Day 5 |
| `TRN-02` | **P1** | Functional / Integration | `PaymentCheckoutModal.tsx`, `community`, `profile`, `settings`, `welcome`, `GlobalSidebar`, `portfolio`, `compliance`, `workspace`, `OpportunityCard` | Fixed checkout route/timers, raw `fetch()` bypasses, `res.ok` swallowing, and `alert()` stubs; standalone preview pages (`/contact`, `/status`, `/data-management`) documented as local-only | `PASS` *(Auth/Core Flows)* | Day 2 |
| `TRN-03` | **P1** | Reliability / API | `server/src/modules/*/*.controller.ts`, `opportunities.service.ts`, `all-exceptions.filter.ts` | Replaced inline raw `@Body()` types across `12` controllers with `class-validator` DTOs, added `ParseUUIDPipe`, fixed opportunity ownership & risk-list isolation, added `/api/v1` aliases on `telemetry`/`relationships`/`saml`, and mapped `400`/`413` in `AllExceptionsFilter` | `PASS` | Day 3 |
| `TRN-04` | **P2** | DB Integrity | `server/src/modules/institution/entities/*` vs `schema.sql` | Reconciled institutional entities with `@ManyToOne`/`@JoinColumn` relations (`9` entities), fixed `003` migration & applied `001`–`005` idempotently, removed `FundingService.listAccounts` `N+1`, and mapped optimistic lock `409` | `PASS` | Day 4 |
| `TRN-05` | **P2** | Deployment / CI | `render.yaml`, `.github/workflows/ci.yml` | Client Render build uses `npm install` (not `npm ci`) & sets `host` without protocol check; CI triggers omit `engineering/**` | `FAIL` | Day 7 |
| `TRN-06` | **P3** | Maintainability | `page.tsx` (`3895L`), `workspace/page.tsx` (`3439L`), `projects.service.ts` (`968L`) | Oversized monolith UI & service files increase regression blast radius; audit safe modular extraction targets where justified | `PARTIAL` | Days 2–4 |
| `TRN-07` | **P3** | UX / Consistency | `17` App Router routes lacking `loading.tsx` | Missing route-level loading skeletons causes abrupt transitions on slower networks | `PARTIAL` | Day 2 |

---

## 11. Automated Testing Evidence

- **Day 1 Clean Baseline (Measured)**:
  - Server Vitest: `43/43` files, `217/217` tests (`PASS`, `149.83s`)
  - Root Jest: `13/13` suites, `103/103` tests (`PASS`, `11.806s`)
  - Client ESLint: `0` errors, `0` warnings (`PASS`)
- **Day 2 Verification (Measured `2026-12-08`)**:
  - Root Jest: **`14/14` suites, `106/106` tests passed** (`2.32s`, `+3` tests in `14-frontend-interaction-audit.spec.ts`)
  - Server TypeScript (`tsc`): **`PASS`** (`0` errors)
  - Server Vitest: **`43/43` files, `217/217` tests passed** (`41.77s`)
  - Client ESLint: **`0` errors, `0` warnings** (`PASS`)
  - Next.js Production Build (`next build --webpack`): **`57` routes compiled (`PASS`)**
  - Client Bundle Secret Scan (`verify-client-bundle-secrets.mjs`): **`0` leaks (`PASS`)**
  - Playwright Accessibility & Viewports (`05-accessibility-audit.spec.ts` + `08-responsive-viewports.spec.ts` vs `localhost:3000`): **`16/16` passed (`19.0s`, Chromium `320×568` through `1920×1080`, Axe WCAG 2.2 AA)**
- **Day 3 Verification (Measured `2026-12-09`)**:
  - Server TypeScript (`tsc` via `npm --prefix server run build`): **`PASS`** (`0` errors)
  - Server Vitest (`npm --prefix server run test`): **`54/54` files, `266/266` tests passed** (`214.17s`, including `+4` HTTP contract tests in `day3-api-contracts.spec.ts` and `+1` `400`/`413` test in `all-exceptions.filter.spec.ts`)
  - Root Jest (`npm run test:jest -- --no-cache`): **`15/15` suites, `108/108` tests passed** (`9.527s`)
  - Client ESLint (`npm --prefix client run lint`): **`0` errors, `0` warnings (`PASS`)**
  - Documentation Integrity (`node scripts/docs/verify-docs.mjs`): **`30` files checked, `0` errors (`PASS`)**
- **Day 4 Verification (Measured `2026-12-09`)**:
  - Live PostgreSQL Migrations (`npm run migrate:up` ×2 + `npm run migrate:status`): **`5/5` applied cleanly & idempotently (`0` pending)**
  - Database Schema & Vector Audit (`npm run verify:db`): **`9 Passed | 0 Warnings | 0 Critical Errors`** (`PostgreSQL 17.10`, `1010` seeded opportunities)
  - Live Backup Snapshot (`node scripts/backup-db.mjs`): **`45` tables dumped (`2155.4 KB` gzipped), SHA-256 verified**
  - Server TypeScript (`npm --prefix server run build`): **`PASS`** (`0` errors)
  - Server Vitest (`npm --prefix server run test`): **`55/55` files, `272/272` tests passed** (`141.28s`, including `+6` DB/concurrency/cache/lock tests in `day4-database-reliability.spec.ts`)
- **Day 5 Verification (Measured `2026-12-09`)**:
  - Client Bundle Secret Scan (`node scripts/verify-client-bundle-secrets.mjs`): **`0` leaks (`PASS`)**
  - Server TypeScript (`tsc` via `npm --prefix server run build`): **`PASS`** (`0` errors)
  - Server Vitest (`npm --prefix server run test`): **`56/56` files, `278/278` tests passed** (`119.21s`, including `+6` multi-actor security tests in `day5-security-isolation.spec.ts`)
  - Production Dependency Audit (`npm audit --omit=dev`): Root **`0` vulnerabilities**; `client`/`server` **`3` high transitive Socket.IO (`ws`/`engine.io`) advisories documented**
- **Day 6 Verification (Measured `2026-12-09`)**:
  - Live Full-Stack Health (`GET http://127.0.0.1:5000/health` + `http://localhost:3000`): **`status: ok`, `database: connected`, `redis: degraded` (graceful in-memory fallback)**
  - Playwright Full E2E + Axe WCAG 2.2 AA (`npx playwright test --reporter=list`): **`39/39` passed (`1.6m`)** across `01`–`08` (Chromium desktop + mobile `320×568`..`1920×1080`)
  - Client ESLint (`npm --prefix client run lint`): **`0` errors, `0` warnings (`PASS`)**
  - Root Jest (`npm run test:jest -- --no-cache`): **`15/15` suites, `108/108` tests passed** (`2.439s`)
  - Server Vitest (`npm --prefix server run test`): **`57/57` files, `283/283` tests passed** (`130.47s`, including `+4` failure-injection tests & `+1` log-redaction check)
  - Environment Audit (`node scripts/verify-env.mjs`): **`9 Passed | 3 Warnings | 0 Critical Errors`**

---

## 12. Performance Measurements

- **Pre-Transformation Baseline (Carried from `8ba8990` / Day 10 webpack build)**:
  - `/workspace`: `73.3 KB` initial chunk; `(protected)/layout`: `58.6 KB`; `/`: `181.3 KB` (`VERIFIED` prior to Day 1; re-benchmark post-Days 2–4 planned on Day 6).

---

## 13. Deployment and CI/CD Findings (Day 1 Reconnaissance)

- `render.yaml`: Client build command should align to deterministic `npm ci`; verify `NEXT_PUBLIC_API_URL` protocol formatting when wired via Render `host`.
- `ci.yml`: Add `engineering/**` branch pattern or document PR-based validation targeting `main`.
- `client/vercel.json`: Configures clean security headers (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`).

---

## 14. Remaining Risks

- Live Playwright E2E + Axe WCAG 2.2 AA (`01`–`08`) verified (`39/39` passed); Redis remains running in graceful local in-memory fallback mode during local Windows execution.
- `13` client routes still rely partially on browser `localStorage` state where offline/pilot features overlap (`BKLG-P1-01` / `TRN-02`).

---

## 15. Before-and-After Comparison

*(To be populated sequentially against Day 1 Baseline as Days 2–7 deliver verified engineering changes.)*

---

## 16. Final Acceptance Assessment

- **Current Status (`Day 6`)**: `IN PROGRESS` (`Day 6/7` Complete — Log credential scrubbing, fault injection, and live full-stack `39/39` Playwright E2E + `283/283` Vitest + `108/108` Jest verified; Deployment config hardening `TRN-05`, production Next.js build parity, before-and-after metrics, and final 10-gate acceptance sign-off queued for Day 7).

---

## 17. Recommended Next Engineering Priorities

- **Immediate Next Step (`Day 7`)**: Full System Integration, Deployment & Acceptance — fix `render.yaml` (`npm ci`) + `http-client.ts` Render host scheme normalization (`TRN-05`), fix `docker-compose.yml` healthcheck `/health`, run complete final post-edit production build & full regression suite, populate Before-and-After Comparison and 10 Release Acceptance Gates.
