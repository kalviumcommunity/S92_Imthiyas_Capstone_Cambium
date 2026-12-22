# Integration and QA Strategy

## 1. Test Pyramid Targets
- **Unit & Security Regressions (Vitest + Jest):** Fast deterministic checks for authz, token revocation, DTO validation, privacy SQL queries, crawl retry/fallback tagging, output schema validation, and frontend redirect/API helpers.
- **Real PostgreSQL 16 + pgvector Integration (`*.pg.spec.ts`):** Verify migrations `001`–`015` idempotency, `pg_advisory_lock`, `privacy.service.ts` real erasure tx, `015` unique constraints, `outbox`/`queue` reapers, FTS + cosine retrieval, and RLS role policies.
- **Contract Parity:** `npm --prefix server run openapi:export` zero-drift check in CI against `docs/api/openapi.json` (`318+` paths).
- **Playwright Browser E2E (`tests/e2e/01`–`12`):** Run against `next start` + NestJS + PG16 + Redis with `E2E_STRICT_API=1` — zero silent `isVisible()` bypasses and zero forged client JWTs on production-mode runs.
- **Accessibility:** `@axe-core/playwright` (`05-accessibility-audit.spec.ts`) + modal `role="dialog"` / `Escape` / focus-trap assertions.

## 2. Independent Review Gate
Every PR batch requires:
1. Author confirms targeted test command + exact pass/fail/skip count.
2. Independent Reviewer inspects diff for scope creep, swallowed exceptions, unguarded `JSON.parse`, PII exposure, or missing server-side authz.
3. No task moves to `VERIFIED` while any assertion is skipped or marked `NOT VERIFIED`.

## 3. Iteration Loop
`Discover → Reproduce → Evidence → Root Cause → Smallest Fix → Single-Owner Edit → Targeted Tests → Independent Review → Integration & Regression → Commit`
