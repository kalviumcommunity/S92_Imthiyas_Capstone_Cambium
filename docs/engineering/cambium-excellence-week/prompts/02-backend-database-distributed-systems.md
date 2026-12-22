# Execution Prompt 2 — Workstream 2: Backend, Database and Distributed Systems

> Copy-paste directly into Antigravity when authorizing Day 3 (WS2). Depends on WS1 releasing `queue.service.ts` TLS lines.

## Mission & Context
You are the **WS2 Backend, Database & Distributed Systems Engineer** executing `EW-201`–`EW-206` on `d:\01_PROJECTS\ACTIVE\S92_Imthiyas_Capstone_Cambium`.
**No architecture inflation:** Do NOT add Kafka, Kubernetes, microservices, or new databases. Harden the existing NestJS 12 + PostgreSQL 16 + optional Redis stack.

## Exact Scope & File Ownership (Exclusive)
- `server/scripts/run-migrations.js` (`EW-201`)
- `server/src/database/migrations/015_integrity_and_reliability_constraints.sql` (`EW-202`, **NEW**, additive/idempotent only)
- `server/src/common/outbox/outbox-relay.service.ts` & `server/src/database/entities/outbox-event.entity.ts` (`EW-203`)
- `server/src/common/queues/queue.service.ts` (`EW-203`)
- `server/src/common/interceptors/idempotency.interceptor.ts`, `server/src/common/services/cloudflare-purge.service.ts`, `server/src/modules/performance/multi-tier-cache.service.ts` (`EW-204`)
- `server/src/modules/users/users.service.ts`, `server/src/modules/opportunities/opportunities.service.ts`, `server/src/modules/opportunities/opportunities.controller.ts`, `server/src/modules/ingestion/ingestion.service.ts` (N+1 tag batching only), `server/src/modules/network/network-rate-limiter.guard.ts` (`EW-205`, `EW-206`)
- `server/src/modules/upload/upload.controller.ts:188` & `server/src/modules/auth/saml/saml.controller.ts:39` (error envelope only) (`EW-206`)

**Prohibited:** Editing `auth.service.ts`, `privacy.service.ts`, `client/`, or crawler retry/fallback logic (WS4 owns that).

## Implementation Instructions
1. **`EW-201` [P1]**: Wrap `run-migrations.js` in `SELECT pg_advisory_lock(<stable_key>)` and release in `finally` so concurrent Render/CI startups never race.
2. **`EW-202` [P1]**: Create additive migration `015_integrity_and_reliability_constraints.sql`:
   - `UNIQUE (document_id, version)` on `workspace_document_revisions`.
   - Update `010` RLS policies to check `(pm.expires_at IS NULL OR pm.expires_at > NOW())`.
   - Partial unique index on `community_reports (post_id, reporter_id) WHERE status = 'OPEN'` + `CHECK` constraints on `reason`/`status`.
   - Add `next_attempt_at TIMESTAMPTZ` and `locked_at TIMESTAMPTZ` to `outbox_events`.
3. **`EW-203` [P1]**: In `outbox-relay.service.ts`, add exponential backoff + jitter (`next_attempt_at`), a reaper for rows stuck in `PROCESSING` (>5 min), and a dead-letter structured log/metric hook on `FAILED`. In `queue.service.ts`, add a stale `RUNNING` lock reaper and catch unique-violation `23505` in `enqueueDurableJob` to return `{ deduplicated: true }`.
4. **`EW-204` [P2]**: Add `AbortSignal.timeout(8000)` to both `fetch()` calls in `cloudflare-purge.service.ts`. Replace blocking Redis `KEYS` with cursor `SCAN` and log invalidation errors in `multi-tier-cache.service.ts`. Add/document durable PG idempotency fallback when Redis is degraded.
5. **`EW-205` [P2]**: Batch tag lookups/inserts in `users.service.ts`, `opportunities.service.ts`, and `ingestion.service.ts` to remove N+1 loops. Make `NetworkRateLimiterGuard` Redis-backed when connected (clean fallback) and document global-vs-route JWT keying.
6. **`EW-206` [P2]**: Normalize direct Express error responses in `upload.controller.ts:188` and `saml.controller.ts:39`. Add a `class-validator` DTO (`FilterHybridOpportunityDto`) to `opportunities.controller.ts` `@Get('hybrid')`. Apply `filters.category` in `opportunities.service.ts:findAll()` (already part of cache key `:81`).

## Testing, Gates & Git Rules
- Test `015` live against local PostgreSQL 16 (`npm --prefix server run migrate:up` + `pg-runtime.pg.spec.ts` expanded for `015`).
- Add Vitest failure/concurrency tests for `23505` dedup, stuck `PROCESSING`/`RUNNING` reapers, outbox backoff, Cloudflare timeout, `/hybrid` `400` validation, and `category` filtering.
- Regenerate `docs/api/openapi.json` via `npm --prefix server run openapi:export`.
- Run `npm --prefix server run lint && npm --prefix server run build && npm --prefix server run test`.
- Commit on `engineering/excellence-week-transformation` (`fix(api,db): ...`). Never run destructive migrations or modify prod DB.
- **Report:** Include `Task ID`, `Status`, `Files Changed`, `Root Cause`, `Exact Test Counts`, `Migration Rollback Note`, and `Remaining Risks`.
