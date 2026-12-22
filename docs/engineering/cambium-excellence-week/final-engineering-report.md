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

## Honest Deferred / Follow-Up Items
- `EW-104` / `EW-106`: Full XML-DSig `xml-crypto` library upgrade & optional managed Redis TLS CA pinning when Redis is enabled.
- `EW-204` / `EW-205`: Durable PG fallback for `idempotency.interceptor.ts` and Redis-backed `NetworkRateLimiterGuard`.
- `EW-402`: `ResearchOpportunity.embeddingModel` DB column (deferred while `GeminiEmbeddingService` tags fallback models explicitly).
- `EW-503` / `EW-506`: Tightening conditional E2E assertions in `tests/e2e/02..06`, Vitest coverage thresholds, and optional Prometheus scrape endpoint.
- Full interactive Playwright E2E suite (`tests/e2e`) and GitHub Actions UI run inspection (`gh` CLI not installed locally).
