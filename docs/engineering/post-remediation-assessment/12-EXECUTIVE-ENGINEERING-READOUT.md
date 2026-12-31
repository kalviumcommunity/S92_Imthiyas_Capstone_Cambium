# 12 — Executive Engineering Readout (Reassessment 002)

**Document ID:** `CAMBIUM-EER-2026-V2` · **Date:** `2026-12-31` · **Baseline:** `efa6d11` (`origin/main`)

---

## 1. Actual Remediation Completion Status (`001`–`008`)
- **`Verified resolved`:** **`RSK-09`** (billing receipt DOM XSS via sandboxed `textContent` iframe).
- **`Implemented but insufficiently verified` (code/unit level, live PG16/prod pending):** Remediations **`001`**, **`002`**, **`003` (`RSK-05`, checkout blocked `503`)**, **`005` (`RSK-11`, `RSK-02`)**, **`007`** (DR/storage infra blocked), and **`008`** (ops/cron, **plus `RSK-25` missing migration index**).
- **`Partially resolved`:** Remediation **`004`** (`RSK-10`, `RSK-13`; `RSK-12` SAML gated `503`) and **`006`** (`RSK-15`, **with `RSK-21` regression**).
- **`Not implemented`:** **`RSK-04`** (circular RLS recursion + disabled interceptor, `0` callers of `getActiveRlsManager()`).
- **`Regression introduced`:** Full `server` Vitest suite is **RED (`5/87` failing files)** due to 4 stale specs + 1 `process.cwd()` path bug (`disaster-recovery.spec.ts`); Slice 6 dual-table AI spend **double-counting** + missing `actorId` on `HybridSearch`/`Ingestion` embeddings under `AI_DAILY_COST_CAP_USD > 0`.

## 2. Remaining P0 / P1 Defects
- **P0:** **`RSK-04`** (inactive/recursive RLS — zero DB tenant backstop).
- **P1:**
  1. **Live Render deploy lag:** Production still serves **`0bb97fb18e62`** (`appliedMigrations: 24`), missing Slices 4–8.
  2. **5 failing `server` Vitest specs** (`EXIT=1`, breaking CI gate).
  3. **`RSK-25`:** `idx_bg_jobs_idemp` missing from migrations `001`–`027` (`schema.sql:411` only) → `archiveExpired` PG `42P10`.
  4. **`RSK-21`:** AI cost-cap double-counting + missing `actorId` in `HybridSearchService`/`IngestionService`.
  5. **Auth/AuthZ edges:** `TOTP_ENCRYPTION_KEY` fallback, Google `userinfo` `aud`/`azp`, `forgotPassword` `deliveryMode` oracle, `submitComplianceProtocol` FK check, `targetGrantId` ownership, `assertWorkspaceAccess` `revokedAt`, deleted-inviter edge, in-memory `pendingTotpSecrets`, `inviteUrl` scheme check.
  6. **Ops/DR:** Zero live PG16 restore drills, `backup_runs` has `0` writers + RLS mismatch, ephemeral Render disk, no external uptime/Sentry/OTel sink, `idempotency.interceptor.ts` fail-open `pgAcquire`, deferred `opportunities/page.tsx` synthetic defaults, and SAML gated (`503`).

## 3. Updated Maturity Scores (22 Dimensions, L0–L5)
- **Distribution:** `0` at L0/L1/L1+ · **`15` at L2/L2+** (`L2`: 8, `L2+`: 7) · **`7` at L3/L3+** (`L3`: 5, `L3+`: 2) · **`0` at L4/L5**.
- **Top improvements:** `Multi-Tenancy` (`L1+` → `L2`), `RBAC/ABAC` (`L2` → `L3`), `Audit/Provenance` (`L3` → `L3+`), `CI/CD & DevEx` (`L3` → `L3+`), `Testing & QA` (`L2–L3` → `L3`), `AI Engineering` (`L2` → `L2+`), `Reliability` & `Observability` (`L2` → `L2+`).
- **Honest re-baselines:** `Identity & Auth` (`L2+`) and `Distributed Correctness` (`L2+`) weighed against newly confirmed auth edges and multi-replica gaps.

## 4. Architecture Integrity Findings
The **NestJS 12 modular monolith remains the right architecture** (`28` module dirs, `35` controllers, `52` entities). Structural debt sits **inside** the monolith: `2` `forwardRef` module cycles, `33` `@UsePipes` overrides dropping `forbidNonWhitelisted`, `3` offline storage layers (1 dead, 2 split IDB), `4` API prefix styles, `2` competing AI telemetry tables, unsanitized `User` projections on default-`PUBLIC` projects, and `2k–4k`-line frontend pages (`16,047` raw hexes, `9/15` unused Radix wrappers).

## 5. Production Readiness Status
**Not yet ready for multi-institution production.** Vercel (`HTTP 200`) is live; Render (`HTTP 200`) lags at `0bb97fb18e62` (`appliedMigrations: 24`, `redis: "degraded"`). Ready for a **single-replica controlled pilot** once Programme 0 lands (CI green, Render caught up, mig `028`, AI cap fix, `RSK-04` RLS active, external uptime/backup verified).

## 6. Top P2 Priorities
1. Fix `notifications.service.ts:255,288` camelCase QueryBuilder crash (`P2-01`).
2. Sanitize `User` projections in `ProjectsService`/`CommunityService` (`P2-02`) & remove `33` `@UsePipes` overrides (`P2-03`).
3. Un-skip `11` E2E security/collab specs in CI (`P2-05`), add container CVE + root/`nginx` CI builds (`P2-06`), gate `release-verify.yml` on CI + coverage (`P2-07`), and add a PG16 CI restore drill (`BL-06`).
4. Close `5` modals missing Esc/focus trap + `AuthGuard` `<Suspense>` + `/bookmarks` & `/reader` route layout + `grants` false toast (`P2-13`, `P2-14`).
5. Consolidate dual AI telemetry + wire `CircuitBreakerService`/SSRF helper into crawlers + fix OpenAlex abstracts + Europe PMC drift (`P2-04`, `P2-15`).
6. Bound in-memory maps, `PENDING_DELETE` sweeper + `storageState` filter, TTL purge & missing FKs (`P2-08`, `P2-10`, `P2-11`), and align Compose TLS + backup formats (`P2-12`).

## 7. P3 Improvements
Enable `server/` ESLint + incremental `strictNullChecks` (`P3-01`), Firefox/WebKit E2E + Axe `serious` (`P3-02`), break `2` `forwardRef` cycles (`P3-03`), unify `3` offline layers (`P3-04`), incrementally decompose 2k–4k-line frontend monoliths (`P3-05`), standardize `/api/v1` + response envelope (`P3-06`), and fix stale docs (`P3-07`).

## 8. Dependency-Aware Execution Order
**Programme 0 (P0/P1 & Prod Rollout)** → **Programme 1 (API, PII & Runtime Crash)** & **Programme 2 (CI, DR Drills & Quality Gates)** → **Programme 3 (Storage & Distributed Scale)**, **Programme 4 (FE Honesty & A11y)**, **Programme 5 (AI Telemetry & Integrations)** → **Programme 6 (P3 Maintainability)**.

## 9. What Cambium Should Explicitly NOT Build Yet
Microservices, Kafka/NATS, Kubernetes/Helm/Terraform multi-region orchestration, GraphQL federation, custom LLM hosting/fine-tuning, native mobile apps, or an extension marketplace. None are justified until `RSK-04`, production rollout, live DR drills, and real institutional pilots validate workload demand.

## 10. Single Highest-Leverage Next Engineering Programme
**Programme 0 — Stabilization, Live Rollout & `RSK-04` RLS Activation:** Repair the **5 failing Vitest specs** (restoring green CI), add **migration `028` (`idx_bg_jobs_idemp`)**, fix **Slice 6 AI cost-cap regressions**, **unblock the Render deploy** from `0bb97fb18e62` to HEAD, wire **`backup_runs` + free R2/S3 + webhook**, and then land **`RSK-04` (non-recursive RLS under a non-superuser role)** as its own isolated DB slice.
