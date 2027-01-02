# 11 — Verification Evidence Index

**Document ID:** `CAMBIUM-PERF-11`

## Verified Checks
- `npm --prefix client run lint` → `CLIENT_LINT_EXIT=0` (`0` errors, `5` pre-existing warnings).
- `npm --prefix client run build` → `CLIENT_BUILD_EXIT=0` (`59/59` routes).
- `node scripts/perf/check-perf-budgets.mjs` → `BUDGET_EXIT=0` (`chunkCount: 108`, `totalBytes: 3608727`, `largestChunk: 234535`, `warnings: []`).
- `npm --prefix server run build` → `SERVER_BUILD_EXIT=0`.
- `Vitest` (10 suites incl. `p2-prog006-cache-and-perf.spec.ts` `8/8`) → re-verified after deterministic `alertCheckErrors` fix in `analytics.controller.ts`.
- `npm run verify:docs` → verified `0` broken links/errors.

## Deliverables (`docs/engineering/performance-engineering/`)
- `sprint-1/{01-PERFORMANCE-BASELINE.md,02-CRITICAL-WORKFLOW-PERFORMANCE-MATRIX.md,03-PERFORMANCE-BOTTLENECK-REGISTER.md}`
- `01-PERFORMANCE-ENGINEERING-OVERVIEW.md` through `11-VERIFICATION-EVIDENCE-INDEX.md`

## Unverified Externally
- Live PG16 `EXPLAIN (ANALYZE, BUFFERS)` query plans & index additions (`PERF-10`).
- Live Render/Vercel TTFB, LCP, INP, CLS (`0bb97fb18e62` deploy lag).
