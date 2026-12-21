# Workstream 2 — Backend, Database and Distributed Systems

- **Mission:** Eliminate race conditions, lost retries, stuck workers, missing DB constraints, N+1 loops, and silent fallback divergences without adding Kafka, Kubernetes, or microservices.
- **Current State:** `VERIFIED` (`EW-201`, `EW-202`, `EW-203`, `EW-206` verified; `EW-204`, `EW-205` `PARTIALLY VERIFIED` with durable PG idempotency fallback and Redis-backed rate limiter noted as follow-ups). Migration `015_integrity_and_reliability_constraints.sql` applied on local PostgreSQL 16 (15 migrations tracked).
- **Exclusions:** No framework/DB migration, no new message broker, no editing `auth.service.ts` or `client/`.
- **Agent Roles:** Backend / Data Engineer (primary writer), Failure-Injection Tester (spec files only), Independent Reviewer.

## Verified Findings & Task Sequence
1. **`EW-201` [P1] Migration Advisory Lock** (`server/scripts/run-migrations.js:76-181`): Acquire PostgreSQL `pg_advisory_lock` around migration checks/reconciliation/apply and release in `finally`.
2. **`EW-202` [P1] Migration `015` Integrity Constraints** (`server/src/database/migrations/015_integrity_and_reliability_constraints.sql`):
   - `UNIQUE (document_id, version)` on `workspace_document_revisions` (`010:20-34`).
   - Add `pm.expires_at IS NULL OR pm.expires_at > NOW()` to `010` RLS policies.
   - Partial unique index `(post_id, reporter_id) WHERE status = 'OPEN'` + `CHECK` constraints on `reason`/`status` on `community_reports` (`011:11-23`).
   - Add `next_attempt_at` and `locked_at` on `outbox_events` (for `EW-203`).
3. **`EW-203` [P1] Outbox & Queue Durability** (`outbox-relay.service.ts:109-155`, `outbox-event.entity.ts`, `queue.service.ts:161-277`): Add exponential backoff + jitter (`next_attempt_at`), reaper for stuck `PROCESSING` outbox rows & stuck `RUNNING` PG queue jobs, dead-letter telemetry/log hook at `FAILED`/`DEAD`, and catch `23505` in `enqueueDurableJob` to return `{ deduplicated: true }`.
4. **`EW-204` [P2] Idempotency, Timeouts & Safe Cache Invalidation** (`idempotency.interceptor.ts:25-150`, `cloudflare-purge.service.ts:22,58`, `multi-tier-cache.service.ts:121,143-148`): Add `AbortSignal.timeout` on Cloudflare `fetch()`; replace blocking Redis `KEYS` with cursor `SCAN` and log cache-invalidation failures; document/add durable PG fallback option for idempotency when Redis is degraded.
5. **`EW-205` [P2] N+1 Tag Loops & Rate Limiter Keying** (`users.service.ts:163-183`, `opportunities.service.ts:274-287,445-454`, `ingestion.service.ts:163-171`, `network-rate-limiter.guard.ts:30-70`): Batch tag lookup/insert (reuse `opportunities.service.ts` batching pattern); evaluate Redis-backed limiter & post-auth user keying.
6. **`EW-206` [P2] API Contract & Filter Parity** (`upload.controller.ts:188`, `saml.controller.ts:39`, `opportunities.controller.ts:53-65`, `opportunities.service.ts:51-82`): Normalize error envelope on direct Express writes; add `class-validator` DTO for `GET /opportunities/hybrid`; apply `filters.category` in `opportunities.service.ts:findAll()` (already in cache key `:81`).

## Acceptance Criteria & Test Matrix
- Live PG16 tests verify: two concurrent `run-migrations.js` invocations serialize cleanly; duplicate concurrent `enqueueDurableJob` returns `{ deduplicated: true }`; stuck `PROCESSING`/`RUNNING` rows are reclaimed; `015` rejects duplicate `(document_id, version)` and duplicate open report; invalid `/hybrid` params return `400`; `category` filter alters SQL results.
- **Rollback Note:** Migration `015` must be purely additive (`IF NOT EXISTS` / nullable columns with defaults) so rollback requires no table drops.
