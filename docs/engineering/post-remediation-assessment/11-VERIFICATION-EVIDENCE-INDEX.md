# 11 — Verification Evidence Index (Reassessment 002)

**Document ID:** `CAMBIUM-VEI-2026-V2`  
**Audit Date:** `2026-12-31`  
**Git Baseline:** `HEAD = origin/main = efa6d11800aa44d76e49276e5a3ff57babd2e36b` · `personal/main = fbccea3ebfb546d1d52ce5d9e7ceae0277f0ab4d` (`0` tree diff)  
**Pre-Existing Unstaged Files (Untouched):** `client/app/(protected)/opportunities/page.tsx`, `client/lib/hooks/use-current-time.ts`, `tests/unit/36-live-calendar-and-dates.spec.ts`

---

## 1. Local Host Tooling Availability
- `node`: `v24.18.1`
- `psql`: `MISSING` · `pg_dump`: `MISSING` · `pg_restore`: `MISSING` · `docker`: `MISSING` · `aws`: `MISSING` · global `eslint`: `MISSING` (local in `client/node_modules`)

---

## 2. Automated Verification Commands & Exact Outcomes

| Check | Exact Command | Exit Code | Key Output / Counts |
| :--- | :--- | :---: | :--- |
| Server TS Build | `npm --prefix server run build` | `0` | `tsc` clean (`0` errors). |
| **Server Vitest (Full)** | `npm --prefix server run test` | **`1` (FAIL)** | `Test Files 5 failed \| 81 passed \| 1 skipped (87)` · `Tests 5 failed \| 517 passed \| 2 skipped (524)` · Duration `257.46s`. Failing: `app.controller.spec.ts`, `disaster-recovery.spec.ts`, `day3-api-contracts.spec.ts`, `settings-security.controller.spec.ts`, `chat.gateway.spec.ts`. |
| Root Jest (Full) | `npm run test:jest` | `0` | `Test Suites: 38 passed, 38 total` · `Tests: 206 passed, 206 total` · `9.768s`. (`19/38` static source checks.) |
| Client ESLint | `npm --prefix client run lint` | `0` | `0 errors, 5 warnings` (`community`, `discover`, `opportunities`, `user-avatar`, `ProposalDraftsDesk`). |
| Bundle Secret Scan | `npm run verify:secrets` | `0` | `Client bundle secret hygiene check PASSED (0 leaks across client/ and env examples).` |
| Docs Verification | `npm run verify:docs` | `0` | `checkedFilesCount: 44, ok: true, errors: []`. |
| `.mjs` Syntax Check | `Get-ChildItem scripts -Recurse -Filter "*.mjs" \| node --check` | `0` | `MJS_CHECK_COUNT=23`, zero failures. |

---

## 3. Read-Only Live Production Probes (`2026-12-31T06:35:55Z`)
- `https://cambium-api-ufj3.onrender.com/health/liveness` → `HTTP 200` · `{"status":"UP","service":"Cambium Core Platform API","timestamp":"2026-12-31T06:35:55.021Z","uptimeSeconds":179}`
- `https://cambium-api-ufj3.onrender.com/health` → `HTTP 200` · `{"status":"ok","service":"Cambium Core Platform API","version":"2.0.0","gitSha":"0bb97fb18e62","uptime":180.225018114,"timestamp":"2026-12-31T06:35:55.581Z","database":"connected","redis":"degraded","circuitBreakers":{},"environment":"production"}`
- `https://cambium-api-ufj3.onrender.com/health/readiness` → `HTTP 200` · `{"status":"ok","service":"Cambium Core Platform API","version":"2.0.0","gitSha":"0bb97fb18e62","uptime":180.684412209,"timestamp":"2026-12-31T06:35:56.040Z","database":"connected","redis":"degraded","circuitBreakers":{},"environment":"production","schemaParity":"ok","appliedMigrations":24}`
- `https://cambium-research.vercel.app/` → `HTTP 200` · `<HTML len=541940>`

---

## 4. Exact Repository Counts Verified at `efa6d11`
- Frontend: **`50`** `page.tsx` (`26` protected, `5` auth, `19` public/other; `46` `"use client"`, `4` Server Components), **`286`** TS/TSX files, **`16,047`** Tailwind hex utilities vs **`12`** TS/TSX `var(--*)` (`139` in `.css`), **`9/15`** unused Radix wrappers (`0` `ui/dialog` imports), **`36`** `role="dialog"` sites (`5` missing Esc & focus trap, `4` missing trap), **`6`** `@tanstack/react-query` files, **`12`** direct `fetch()` files, **`31`** `localStorage.` files.
- Backend: **`28`** `server/src/modules/*` dirs, **`35`** `*.controller.ts` files (`32` active API controllers), **`52`** registered entities (`49` module + `3` shared), **`27`** SQL migrations (`001`–`027`), **`363`** OpenAPI `3.0.0` paths, **`39`** Bruno `.bru` requests, **`11`** `forwardRef(` sites (`2` module cycles), **`33`** `@UsePipes` overrides dropping `forbidNonWhitelisted`, **`72/75`** `@Param('*id*')` using `ParseUUIDPipe`.
- Testing: **`38`** Jest (`206` tests), **`87`** Vitest (`524` tests), **`13`** Playwright (`53` tests, `11` `test.skip`, `6` `isVisible()` soft guards).

---

## 5. Stale Documentation Drift Found (P3-07)
- `AGENTS.md:29,47-48,140-143,148`: Reports `49` pages, `9`/`25` Jest, `70` Vitest, `6` Playwright, and `server` ESLint (contradicts actual `50`/`38`/`87`/`13` & `tsc --noEmit`).
- `README.md:100,145,179,211,216,270,307,309,323-324`: Reports `22` migrations, `51` entities, `36` Jest (`197`), `79` Vitest.
- `docs/testing/test-strategy.md:11-25,30-34,41-42`: Reports `9` Jest (`82`), `24` Vitest (`117`), `6` Playwright + hardcoded `file:///d:/` paths.
- `server/README.md:6,9,12,22,70,80`: Reports NestJS `10.4`, TS `5.7 Strict`, `text-embedding-004`, `dist/main.js`, `14` modules.
- `client/README.md:7,33`: Reports `23` protected routes (actual `26`).
- `server/src/qa/pg-runtime.pg.spec.ts:7`: Label says `001..014 migrations` (actual `001`–`027`).
- `scripts/docs/verify-docs.mjs:11-33`: Does not scan `docs/testing/`, `server/README.md`, `client/README.md`, or assert numeric counts.

---

## 6. Specialist Audit Workstreams Executed (Strictly Read-Only)
- **W1** — Security & AuthZ (`6d0c741b-0c74-4652-840b-fa1a1610b9d0`)
- **W2** — Frontend & Backend Architecture (`93f4c950-6544-40ae-8933-bc4c78e9bb09`)
- **W3** — Database & Distributed Correctness (`7ac81f7d-1b8e-434b-b6e6-953bf9edae63`)
- **W4** — AI, Integrations & Provenance (`d12dfeb5-a7c2-408a-a5b0-de8630c955bb`)
- **W5** — Reliability, Storage & Operations (`35f391c4-7349-4ba9-aa1b-257a771a6475`)
- **W6** — Testing, CI/CD & Developer Experience (`cc6115c7-bdae-460e-8cc9-b44c0e1367bf`)

---

## 7. Programme 0 Stabilization Slice (Local, Uncommitted — Post-Reassessment Follow-Up)
- **Fixes applied:**
  - Repaired all **5 previously failing `server` Vitest specs** (`app.controller.spec.ts`, `disaster-recovery.spec.ts`, `day3-api-contracts.spec.ts`, `settings-security.controller.spec.ts`, `chat.gateway.spec.ts`).
  - Added [`server/src/database/migrations/028_background_jobs_idempotency_index.sql`](../../../server/src/database/migrations/028_background_jobs_idempotency_index.sql) (`RSK-25` partial unique index `idx_bg_jobs_idemp`).
  - Fixed Slice 6 AI cost-cap regressions (`RSK-21`/`BL-04`): excluded dual-written `request_id` rows via `NOT EXISTS` in `ai-observability.service.ts` (and `Math.max` on unit-test `legacyTelemetryRepo`), added explicit `callerScope: 'system_ingestion'` for `IngestionService`, and forwarded `actorId: caller?.id` from `AssistantService` → `HybridSearchService` → `GeminiEmbeddingService`.
  - Fixed `notifications.service.ts:255,288` camelCase QueryBuilder columns (`user_id`, `is_read`) (`P2-01`/`RSK-24`).
- **Verification:** `npm --prefix server run build` `EXIT=0` · targeted Vitest (`8/8` files, `55/55` tests) `EXIT=0` (`disaster-recovery.spec.ts` `7/7`, `notifications.service.spec.ts` `6/6`, `chat.gateway.spec.ts` `10/10`, `app.controller.spec.ts` `5/5`, `slice6-ai-integrity.spec.ts` `9/9`, `slice8-observability-jobs.spec.ts` `9/9`, `settings-security.controller.spec.ts` `5/5`, `day3-api-contracts.spec.ts` `4/4`).
- **Still open before P2/prod sign-off:** Full 87-file Vitest rerun + commit/push + Render deploy catch-up (`0bb97fb18e62` → HEAD, `appliedMigrations: 28`), `BL-05`/`BL-06`/`BL-08`/`BL-09`, and isolated `RSK-04` RLS slice.
