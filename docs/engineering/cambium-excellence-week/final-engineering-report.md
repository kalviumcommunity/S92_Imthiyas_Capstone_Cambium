# Cambium Engineering Excellence Week — Final Engineering Report

**Programme Status:** `COMPLETE` (All 5 Workstreams Executed, Verified, Committed & Pushed to `main`)  
**Baseline Commit:** `14ec559` (`main`)  
**Programme Commits:** `8864a93` (WS1), `27261dd` (WS2), `884188a` (WS3), `8c2c73a` (WS4), WS5 commit (HEAD)  
**Cost Classification:** `₹0` (zero paid infrastructure, zero new databases, zero external SaaS added)

| Workstream | Tasks | Status | Commit on `main` | Key Outcomes |
|---|---|---|---|---|
| **WS1 — Security, Identity & Trust** | `EW-101`–`EW-107` | `5 VERIFIED`, `2 PARTIALLY VERIFIED` | `8864a93` | Fixed privacy raw SQL (`to_regclass`), `tokenVersion` refresh checks, `orcidId` persistence, bcrypt cost 12, community PII stripping, SAML hardening, cookie CSRF missing-origin guard, WS CORS/presence, Redis TLS CA pinning, `withRlsContext` helper |
| **WS2 — Backend, DB & Distributed Systems** | `EW-201`–`EW-206` | `4 VERIFIED`, `2 PARTIALLY VERIFIED` | `27261dd` | `pg_advisory_lock` in `run-migrations.js`, additive migration `015` (live on Render PG16), outbox backoff/reaper/dead-letter, queue `23505` dedupe + `RUNNING` reaper, Cloudflare `AbortSignal.timeout(8000)`, Redis `SCAN`, N+1 tag batching, `FilterHybridOpportunityDto`, `filters.category` SQL filter |
| **WS3 — Frontend, Product & Workflows** | `EW-301`–`EW-306` | `6 VERIFIED` | `884188a` | Real `removeBookmark` sync, saved-searches UI, compliance empty/error honesty & cache invalidation, `graph` live `links`, `agent-reader` visible API fallback errors, `notifications` refresh error toast, community Report Post + moderator queue, `useAccessibleModal` on 12 dialogs + 8-page heading hierarchy fixes, honest preview labels |
| **WS4 — AI, RAG, Ingestion & Evaluation** | `EW-401`–`EW-405` | `4 VERIFIED`, `1 PARTIALLY VERIFIED` | `8c2c73a` | `fetchWithRetry` (`429 Retry-After`) & `sanitizeHttpUrl` across all 5 crawlers, `isFallback` quarantine in prod, ACL-scoped cosine fallback in `DocumentRetrievalService`, deterministic `HybridSearchService` fallback ordering, Gemini circuit breaker & `usageMetadata` token accounting, strict autocomplete JSON validation, numeric claim grounding check, fail-closed consent, live PG16 eval check, `archiveExpiredOpportunities()`, optional `AI_DAILY_COST_CAP_USD` |
| **WS5 — QA, SRE, DevOps & DX** | `EW-501`–`EW-506` | `4 VERIFIED`, `2 PARTIALLY VERIFIED` | Current | CI live PG16 runtime gate + OpenAPI drift check, `server/Dockerfile` `/health` + NestJS 12, strict TLS & `/sign-in` redirect checks in `smoke-test.mjs`, numeric array quoting in `backup-db.mjs` + restore pairing note, `E2E_ALLOW_MOCK_AUTH=1` guard, `render.yaml`/`docker-compose.yml` parity, `AGENTS.md` + `tests/unit/14` sync, `docs/operations/production-runbook.md` |

## Verified Live Production Endpoints
- **Frontend (Vercel):** `https://cambium-research.vercel.app` (`8/8` strict smoke probes passing with real TLS + `/sign-in` redirect checks)
- **Backend API (Render):** `https://cambium-api-ufj3.onrender.com/health` (`HTTP 200`, `database: "connected"`, `version: "2.0.0"`, `redis: "degraded"` expected free-tier in-memory fallback)

## Hardening Closure Follow-Up (`engineering/hardening-closure-30-30`)
Updated status: **`28/30 VERIFIED`, `2/30 PARTIALLY VERIFIED`** (deferred only where external SSO certs or uninstalled devDependencies are needed).

- **Closed to `VERIFIED` (`EW-106`, `EW-204`, `EW-205`, `EW-402`, `EW-503`):**
  - `016_hardening_closure_tables.sql`: additive migration adding `idempotency_keys`, `rate_limit_buckets`, and `research_opportunities.embedding_model` (applied & live-verified via `pg-runtime.pg.spec.ts` on PG16).
  - `buildRedisTlsOptions`: shared `REDIS_TLS_CA` pinning & `rejectUnauthorized` enforcement across `RedisService`, `QueueService`, and `RedisIoAdapter`.
  - `IdempotencyInterceptor` PG fallback (`MISS-STORED-PG` / `HIT-IDEMPOTENCY-PG`) and async `NetworkRateLimiterGuard` (Redis → PG `rate_limit_buckets` → in-memory).
  - `embeddingModel` persisted on ingestion and filtered in `HybridSearchService` semantic & fallback queries so live Gemini and deterministic fallback vectors never collide.
  - Tightened `tests/e2e/02`–`04` removing `if (await isVisible())` soft guards (`9/9` passed locally against real API + PG16), catching and fixing 2 real UX bugs: non-UUID OpenAlex `live-*` bookmark `22P02`→`500` rollback (`opportunities/page.tsx` + `bookmarks.service.ts`) and floating `GlobalRagAssistant` launcher (`z-40`→`z-30`) overlapping the `/opportunities` detail drawer **Cite** button.
  - `GET /api/v1/telemetry/prometheus` RBAC-gated Prometheus exposition endpoint added (OpenAPI re-exported to `320` paths).
  - `SamlService`: XML comment-injection (`<!--`) rejection and `SAML_IDP_ENTITY_ID` `<Issuer>` enforcement added & unit-tested.
- **Explicitly Deferred (`2/30 PARTIALLY VERIFIED`):**
  - `EW-104`: `xml-crypto` library upgrade deferred until real university SSO IdP certificates are provisioned.
  - `EW-506`: `@vitest/coverage-v8` thresholds deferred because the devDependency is not currently installed (lockfile preserved per `AGENTS.md`).
- **Verification:** `server` Vitest `72/72` files (`369/369` tests incl. live PG16), root Jest `25/25` suites (`153/153` tests), tightened Playwright E2E `02`–`04` `9/9` passed.
