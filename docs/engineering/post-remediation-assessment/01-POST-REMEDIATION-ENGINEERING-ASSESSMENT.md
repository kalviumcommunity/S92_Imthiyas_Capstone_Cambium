# 01 — Post-Remediation Engineering Assessment (Reassessment 002)

**Document ID:** `CAMBIUM-PRA-2026-V2`  
**Assessment Date:** `2026-12-31`  
**Reassessed Commit:** `efa6d11` (`origin/main`), synced to `personal/main` `fbccea3` (`0` tree diff)  
**Previous Baseline:** `44b9aa9` (`docs/engineering/maturity-assessment/`)  
**Live Deployed Backend:** `https://cambium-api-ufj3.onrender.com` serving **`gitSha: "0bb97fb18e62"`** (`appliedMigrations: 24`, `redis: "degraded"`)  
**Mode:** Strictly read-only evidence-driven audit (zero app, schema, or infra edits)

---

## 1. Executive Diagnosis

Remediations `001`–`008` delivered **substantial, genuine security and architecture improvements** at the code level — eliminating `document.write` XSS (`RSK-09`), default `rejectUnauthorized: false` TLS, unsigned `jwt.decode()` logouts, client-mutable billing stores (`RSK-05`), fictional RAG citations (`RSK-15`), and adding canonical `v2` audit hashing + append-only triggers (`025`), pluggable storage (`027`), rotatable cron auth (`CronOrAdminGuard`), and SSRF-guarded alerting.

However, **completing eight prompts did NOT yield a production-ready platform.** Independent code review and full-suite test execution uncovered:

1. **Unresolved P0 Database Isolation (`RSK-04`):** PostgreSQL RLS remains **off by default** (`ENABLE_RLS_INTERCEPTOR !== 'true'`), **`getActiveRlsManager()` has `0` callers**, and circular recursion in `020_sprint2_rls_and_integrity.sql:177-215` remains unfixed.
2. **Production Deploy Lag (P1):** Live Render backend (`https://cambium-api-ufj3.onrender.com/health/readiness`) is still running **`0bb97fb18e62`** (`appliedMigrations: 24`). **Slices 4, 5, 6, 7, and 8 are NOT live in production yet.**
3. **Full `server` Vitest Suite is RED (`EXIT=1`):** Running the full suite (`npm --prefix server run test`) exposed **`5` failing spec files** (`5 failed | 81 passed | 1 skipped` of `87` files; `5 failed | 517 passed | 2 skipped` of `524` tests) caused by Slices 4, 7, and 8 changing behavior/contracts without updating older specs (and a `process.cwd()` path bug in `disaster-recovery.spec.ts`).
4. **Three Newly Discovered Cross-Slice Defects (P1):**
   - **`RSK-25` (Mig gap):** `idx_bg_jobs_idemp` exists only in `schema.sql:411` (missing from migrations `001`–`027`), causing `archiveExpired`'s `ON CONFLICT` to fail with PG `42P10` on migration-only DBs.
   - **`RSK-21` (Slice 6 cost-cap regressions):** `AssistantService.recordTelemetry()` writes to both AI telemetry tables while `AiObservabilityService.isDailyCostCapReached()` sums both (**double-counting spend**), and `HybridSearchService`/`IngestionService` omit `actorId` (forcing fallback whenever `AI_DAILY_COST_CAP_USD > 0`).
   - **`RSK-24` (Elevated runtime crash):** `notifications.service.ts:255,288` still queries unquoted camelCase columns (`userId`/`isRead`) against `user_id`/`is_read`, crashing `markAllAsRead`/`clearUserNotifications` with PG `42703`.

Overall maturity moved from **~L2** to **~L2+ (with `L3`/`L3+` pockets in Audit/Provenance, CI/CD, RBAC, and AppSec)**, and **0 of 22 dimensions reach `L4`** because live telemetry, executed DR drills, active RLS, and production rollout verification do not exist yet.

---

## 2. Actual Repository Baseline (`efa6d11`)

| Layer | Verified Reality |
| :--- | :--- |
| **Frontend (`client/`)** | Next.js `16.4.6` / React `19.0.0`, `286` TS/TSX files, `50` `page.tsx` (`26` protected, `5` auth, `19` public/other; `46` `"use client"`, `4` Server Components). Live HTML: `541,940` bytes (`HTTP 200`). |
| **Backend (`server/`)** | NestJS `12.0.1` modular monolith, `28` module dirs, `35` `*.controller.ts`, `52` registered entities, `2` circular `forwardRef` module cycles, `33` `@UsePipes` overrides dropping `forbidNonWhitelisted`. |
| **Database** | PostgreSQL `16` + `pgvector`, `27` SQL migrations (`001`–`027`), `schema.sql` drift (`idx_bg_jobs_idemp`), `DB_POOL_MAX=20`, `statement_timeout=15s`. |
| **Automated Tests** | `server` build: `EXIT=0` · **`server` Vitest: `FAIL (EXIT=1)` (`5 failed | 81 passed | 1 skipped` files; `5 failed | 517 passed | 2 skipped` tests)** · Root Jest: `PASS (38/38 suites, 206/206 tests)` · `client` lint: `PASS (0 errors, 5 warnings)` · `verify:secrets`: `PASS` · `verify:docs`: `PASS (44 files)` · `.mjs` syntax: `23/23` OK · Playwright: `13` files (`53` tests, `11` `test.skip`, not run locally without live DB/app). |
| **Local Host Tooling** | `node v24.18.1`; `psql`, `pg_dump`, `pg_restore`, `docker`, `aws` are all **MISSING** locally. |

---

## 3. Navigation Across All 12 Deliverables
- [`02-REMEDIATION-VERIFICATION-MATRIX.md`](02-REMEDIATION-VERIFICATION-MATRIX.md) — Status of Remediations `001`–`008` and `RSK-01..21`
- [`03-UPDATED-ENGINEERING-MATURITY-MATRIX.md`](03-UPDATED-ENGINEERING-MATURITY-MATRIX.md) — 22-dimension L0–L5 scoring vs prior baseline
- [`04-SECURITY-AND-AUTHORIZATION-REASSESSMENT.md`](04-SECURITY-AND-AUTHORIZATION-REASSESSMENT.md) — Two-tenant threat matrix, `RSK-04`, open P0/P1 findings
- [`05-ARCHITECTURE-INTEGRITY-REASSESSMENT.md`](05-ARCHITECTURE-INTEGRITY-REASSESSMENT.md) — Modular monolith verdict, cycles, drift, coupling
- [`06-INTEGRATION-AND-REGRESSION-ASSESSMENT.md`](06-INTEGRATION-AND-REGRESSION-ASSESSMENT.md) — Cross-slice interactions & the **5 failing Vitest specs**
- [`07-PRODUCTION-READINESS-ASSESSMENT.md`](07-PRODUCTION-READINESS-ASSESSMENT.md) — Local vs CI vs Prod-configured vs Prod-verified matrix
- [`08-CONSOLIDATED-P2-P3-BACKLOG.md`](08-CONSOLIDATED-P2-P3-BACKLOG.md) — Prioritized `BL-01..11`, `P2-01..18`, `P3-01..09`, `P4`
- [`09-P2-ENGINEERING-EXECUTION-ROADMAP.md`](09-P2-ENGINEERING-EXECUTION-ROADMAP.md) — Dependency-aware Programmes `0`–`6`
- [`10-UPDATED-ENGINEERING-RISK-REGISTER.md`](10-UPDATED-ENGINEERING-RISK-REGISTER.md) — Updated `RSK-01`–`RSK-25`
- [`11-VERIFICATION-EVIDENCE-INDEX.md`](11-VERIFICATION-EVIDENCE-INDEX.md) — Exact commands, exit codes, probes, and counts
- [`12-EXECUTIVE-ENGINEERING-READOUT.md`](12-EXECUTIVE-ENGINEERING-READOUT.md) — 10-point executive summary
