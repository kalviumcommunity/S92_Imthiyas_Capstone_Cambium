# 06 — Integration and Regression Assessment

**Document ID:** `CAMBIUM-IRA-2026-V2`  
**Baseline Commit:** `efa6d11`  
**Critical Discovery:** Targeted slice test runs in Slices 4, 7, and 8 stayed green, **but the full `npm --prefix server run test` suite currently FAILS (`EXIT=1`, 5 failing files).**

---

## 1. Full Automated Test Execution Results (`2026-12-31`)

| Check | Command | Result | Details |
| :--- | :--- | :---: | :--- |
| Server TS Build | `npm --prefix server run build` | **PASS (`0`)** | Zero `tsc` errors. |
| **Server Vitest (Full)** | `npm --prefix server run test` | **FAIL (`1`)** | **`5 failed \| 81 passed \| 1 skipped (87)` files**; **`5 failed \| 517 passed \| 2 skipped (524)` tests** (`257.46s`). |
| Root Jest (Full) | `npm run test:jest` | **PASS (`0`)** | `38/38` suites, `206/206` tests (`9.768s`). *(Note: `19/38` = static `fs.readFileSync` checks.)* |
| Client ESLint | `npm --prefix client run lint` | **PASS (`0`)** | `0 errors, 5 warnings` (pre-existing `exhaustive-deps` / unused disable). |
| Secret Hygiene | `npm run verify:secrets` | **PASS (`0`)** | `0` leaks across `client/` and env examples. |
| Docs Link Gate | `npm run verify:docs` | **PASS (`0`)** | `44` files checked, `0` errors. |
| `.mjs` Syntax | `node --check scripts/**/*.mjs` | **PASS (`0`)** | `23/23` files valid. |
| Playwright E2E | `npm run test:e2e` | **Not Run Locally** | Live local DB/API stack absent on Windows host (`psql`/`docker` missing). |
| PG16 Migrations / DR | `migrate:up` / `backup-db.mjs` | **Not Run Locally** | `psql`/`pg_dump`/`pg_restore`/`docker` missing on Windows host. |

---

## 2. Five Failing Server Vitest Specs (Root Causes)

| # | Failing Spec | Exact Failure | Classification & Slice Owner | Fix Required |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `src/app.controller.spec.ts` | `AssertionError: expected undefined to be 'cambium'` | **Intentional contract change (stale spec)** — Slice 8 removed `targetDb` from public `GET /`. | Update spec to assert `targetDb` is omitted/undefined. |
| 2 | `src/database/disaster-recovery.spec.ts:164` | `ENOENT: open '...\server\scripts\backup-db.mjs'` | **Test path regression (Slice 7)** — Resolves `scripts/...` against `process.cwd()` (`server/` under `npm --prefix server run test`) instead of repo root. | Resolve via `path.resolve(__dirname, '../../..', relPath)`. |
| 3 | `src/qa/day3-api-contracts.spec.ts` | `AssertionError: expected 403 to be 200` on `/api/v1/telemetry` | **Intentional RBAC tightening (stale spec)** — Slice 8 restricted `/telemetry/*` strictly to `SuperAdmin`. | Update spec to assert `SuperAdmin` = `200` and non-`SuperAdmin` admin/officer/researcher = `403`. |
| 4 | `src/modules/auth/settings-security.controller.spec.ts:217` | `UnauthorizedException: User account not found.` in `setupTwoFactor` | **Behavior change (stale mock)** — Slice 4 added step-up DB lookup inside `setupTwoFactor`. | Update unit mock to return account row + supply `currentPassword`. |
| 5 | `src/modules/chat/chat.gateway.spec.ts` | `AssertionError: expected undefined to be false` (section soft-lock on disconnect) | **Behavior change (stale mock)** — Slice 4 added `isSocketSessionActive` check blocking handlers without active mocked session state. | Update socket test fixture to satisfy active session check or mock `isSocketSessionActive`. |

---

## 3. Cross-Slice Interaction Matrix (10 Critical Boundaries)

| Boundary | Status | Verified Finding |
| :--- | :---: | :--- |
| **Auth ↔ Tenant AuthZ** | **Partial** | `PolicyGuard` & `resolveEffectiveRoles` isolate cross-org roles cleanly, **but** `assertWorkspaceAccess` omits `revokedAt` and `submitComplianceProtocol` skips FK validation. |
| **AuthZ ↔ Database RLS** | **Broken (`RSK-04`)** | Interceptor disabled (`0` callers of `getActiveRlsManager()`), circular recursion in mig `020`, and `backup_runs` RLS conflicts with `AnalyticsController`'s bare `dataSource.query`. |
| **Audit Logging ↔ Tx Boundaries** | **Partial** | `BillingService.appendBillingAudit` runs inside DB tx with `v2` hash; `AuditInterceptor` runs async inside RxJS `tap()` (drop risk on shutdown/crash). |
| **Billing ↔ Entitlements** | **Strong (app)** | Server-authoritative `PLAN_ENTITLEMENTS` + `SubscriptionGuard` DB check; prod checkout fail-closed `503`. Pending live PG16 mig `024`. |
| **AI Retrieval ↔ Document Permissions** | **Strong (app)** | `DocumentRetrievalService` enforces ACL scope before ranking and skips semantic fallback vectors. **Minor:** `DocumentParserService:199` pre-check omits `ownerId`. |
| **AI Cost Cap ↔ Multi-Caller Telemetry** | **Broken (Regression)** | Dual-table write + dual-table sum double-counts chat spend (`isDailyCostCapReached()`); `HybridSearchService` & `IngestionService` omit `actorId`, triggering fail-closed fallback when cap > 0. |
| **Backups ↔ Upload Storage ↔ GDPR** | **Incomplete** | Post-commit GDPR unlink avoids dangling DB rows, **but** no `PENDING_DELETE` sweeper exists, `listArtifacts*` omits `storageState`, `backup_runs` has `0` writers, and no live PG16 restore drill exists. |
| **Scheduled Jobs ↔ Machine Auth ↔ DB Schema** | **Broken on mig-only DB** | `CronOrAdminGuard` + `IngestionController` method guards work cleanly, **but** `idx_bg_jobs_idemp` exists only in `schema.sql:411` (missing from migs `001`–`027`), causing PG `42P10`. |
| **Observability ↔ Redaction** | **Strong (app)** | `StructuredLoggerService` scrubs normalized sensitive keys, DSNs, URI creds, Bearer/Basic/Cookie/JWT/API keys, and `Error` instances. Remaining minor gaps: `totpsecret`/`otp`/`csrf`, unauthenticated `circuit-breakers` route. |
| **Redis ↔ Multi-Replica Coordination** | **Unsafe >1 Replica** | Single-replica SSE, WS `sectionLocks`/`roomPresence`, L1 cache, `pendingTotpSecrets`, `seenAssertionIds`, `lastDispatchedWeekKey`, and alert cooldowns break on horizontal scale-out. |

---

## 4. Infrastructure & CI Limitations (Honest Scope)
- **Not verified via live execution:** PostgreSQL `16` runtime tests for migrations `023`–`027`, 2-tenant RLS enforcement, live `pg_dump -Fc` → `pg_restore` drill, live `GEMINI_API_KEY` vector retrieval, live S3/R2 uploads, live webhook delivery, and Playwright E2E (`11` `test.skip` also skipped in CI).
- **CI Red Risk:** Because `.github/workflows/ci.yml` executes `npm --prefix server run test`, the **5 failing Vitest specs above must be repaired immediately** as part of Programme 0 before any green release gate is claimed.
