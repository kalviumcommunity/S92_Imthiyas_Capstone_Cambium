# Architecture Baseline (Verified at `14ec559`, 2026-12-20)

> Status keys: `VERIFIED` · `PARTIALLY VERIFIED` · `NOT VERIFIED` · `NOT IMPLEMENTED` · `MOCKED` · `BLOCKED`

## 1. Repository & Stack Inventory
- **Repo Root:** `d:\01_PROJECTS\ACTIVE\S92_Imthiyas_Capstone_Cambium`
- **Branch / HEAD:** `main` @ `14ec559` (clean working tree; remotes: `origin` = `kalviumcommunity/S92_Imthiyas_Capstone_Cambium`, `personal` = `shaikimthiyas/cambium-research`)
- **Frontend (`client/`):** Next.js `^16.4.6` (App Router, Turbopack), React `19.0.0`, TS `^5.7.3`, ESLint `^9.39.5`, `client/proxy.ts` (`middleware.ts` migrated), **50** `page.tsx` routes.
- **Backend (`server/`):** NestJS `^12.0.1` modular monolith, TypeORM `^1.1.1`, TS `^7.0.2`, Vitest `^5.0.0`, **25** modules, **14** SQL migrations (`001`–`014`), **318** OpenAPI paths in `docs/api/openapi.json`.
- **Tests:** **68** server Vitest spec files, **24** root Jest unit specs, **12** Playwright E2E specs, **39** Bruno `.bru` requests.
- **Live Probes:**
  - `https://cambium-api-ufj3.onrender.com/health`: `NOT VERIFIED` in this planning turn (timed out at 8s; prior session saw `gitSha: "643769a34d57"`, `database: "connected"`, `redis: "degraded"` — Render still needs manual redeploy confirmation).
  - `https://cambium-research.vercel.app`: `VERIFIED` in prior session (`8/8` smoke probes).

## 2. Subsystem Status Matrix

| Subsystem | Status | Key Verified Evidence / Remaining Gap |
|---|---|---|
| Local Auth (register/login/logout/OTP/reset/revoke-sessions) | `PARTIALLY VERIFIED` | `resetToken` fail-closed & `revoke-sessions` work; **gap**: `refreshSession` skips `tokenVersion` check (`auth.service.ts:623-678`); `changePassword` leaves caller un-refreshed; `orcidLogin` omits writing `orcidId` (`auth.service.ts:552-575`). |
| SAML 2.0 SSO | `MOCKED` / `PARTIALLY VERIFIED` | Custom regex XML-DSig without C14N/replay cache/Issuer/Audience checks; attributes parsed across full XML; unpersisted synthetic UUID (`saml.service.ts:124-319`). |
| Privacy & GDPR Erasure | `PARTIALLY VERIFIED` | **CRITICAL bug**: `privacy.service.ts:320,339,343,422-423` queries wrong table/column names (`connections`, `contributions.user_id`, `ai_conversations.persona`) with swallowed `catch {}` causing PG `25P02` tx abort. |
| CSRF & Rate Limiting | `PARTIALLY VERIFIED` | `main.ts:106` bypasses Origin check when both `Origin` & `Referer` are absent; `NetworkRateLimiterGuard` runs as `APP_GUARD` before `JwtAuthGuard` and uses in-memory `Map`. |
| RLS Enforcement | `PARTIALLY VERIFIED` | `013` fixed `011` role strings and 8 policy-less tables; `set_config('app.current_user_id', ...)` is still `NOT IMPLEMENTED` in `server/src`. `010`/`011` miss unique/expiry constraints. |
| Community & Connections | `PARTIALLY VERIFIED` | Moderation reports & trust signals exist; `community.service.ts:56-117` exposes full joined `User` objects (`email`, `organizationId`, `status`, `tokenVersion`); `toggleReaction` lacks `HIDDEN` check & atomicity; `respondToConnection` skips `PENDING` check. |
| Distributed Reliability (Outbox / Queues / Idempotency / Cache) | `PARTIALLY VERIFIED` | `run-migrations.js` lacks `pg_advisory_lock`; `outbox-relay.service.ts` lacks exponential backoff/stuck-claim reaper/DLQ hook; `queue.service.ts` lacks stale `RUNNING` reaper & `23505` catch; `idempotency.interceptor.ts` falls back to process-local memory; `multi-tier-cache.service.ts:143` uses `KEYS`. |
| Core Frontend Persistence (`/profile`, `/settings`, `/audit`, `/billing`, `/bookmarks`, `/community`) | `PARTIALLY VERIFIED` | Major contracts repaired in `3798ac4`–`14ec559`; **gap**: `bookmarks/page.tsx:6` imports `removeBookmark` without calling it (local-only remove/clear); `compliance` silently swaps empty API with seeds & drops errors. |
| Mocked / Preview-Only Frontend Surfaces | `MOCKED` | `messages`, `lab` (`useOptimisticLab`), `data-management`, `publications`, `peer-review`, `changelog`, `CollaborativeProjectsDesk`, `ProjectDigitalTwinOverview`, 7 secondary `settings` controls. |
| Accessibility (Modals / Headings / Labels) | `PARTIALLY VERIFIED` | 8 modals lack `role="dialog"`/`Escape`/focus trap; 4 lack `Escape`/trap; 3 lack focus trap; 8 pages skip `h1 → h3` with zero `h2`. |
| AI / RAG / Hybrid Search / Ingestion | `PARTIALLY VERIFIED` | ACL & prompt delimiters `VERIFIED`; **gaps**: semantic RAG has no fallback when pgvector is absent; `hybrid-search` fallback takes arbitrary 100 rows; `opportunities.findAll` ignores `filters.category`; all 5 crawlers silently insert synthetic fallback grants without `isFallback` flag or retry/backoff; eval harness is 100% synthetic/in-memory; `citation-verifier` lacks entailment check. |
| CI/CD, Observability & Docs | `PARTIALLY VERIFIED` | `ci.yml` skips `pg-runtime.pg.spec.ts` in `server-verification`; `smoke-test.mjs` ignores TLS certs & treats `307` as PASS; `TelemetryService` is in-memory only (`SENTRY_DSN`/`OTEL_EXPORTER_OTLP_ENDPOINT` unused); `README.md`/`AGENTS.md` have stale counts (`Next 15`, `Nest 10`, `23` routes, `199` tests). |

## 3. Disconnected Backend / Unused Client Exports
- **Unwired Backend Endpoints:** `bookmarks` `GET/POST/DELETE saved-searches`, `community` `POST posts/:id/reports`.
- **Missing Backend Controllers:** `workspace_documents`, `messages`, `peer-review`, `fair-datasets`.
- **Unused `client/lib/api.ts` Exports (20):** `getOpportunities`, `hybridSearchOpportunities`, `getOpportunityStats`, `deleteOpportunity`, `deleteContribution`, `acceptWorkspaceInvitation`, `declineWorkspaceInvitation`, `getUnreadNotificationCount`, `deleteNotificationItem`, `createFundingAccount`, `submitComplianceProtocol`, `getMilestones`, `createMilestone`, `completeMilestone`, `createProposal`, `exportPersonalPrivacyArchive`, `submitPrivacyRequest`, `hasOptionalAnalyticsConsent`, `sanitizeClientErrorPayload`, `trackOptionalClientEvent`.
