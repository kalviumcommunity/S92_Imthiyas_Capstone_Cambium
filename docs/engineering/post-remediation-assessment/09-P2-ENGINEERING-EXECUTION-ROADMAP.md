# 09 — Consolidated P2 Engineering Execution Roadmap

**Document ID:** `CAMBIUM-RM-2026-V2`  
**Core Sequencing Rule:** Do **not** begin broad P2 feature/refactor work until **Programme 0 (P0/P1 Closure & Live Rollout)** resolves `RSK-04`, the Render deploy lag (`0bb97fb` → `efa6d11`), migration `028` (`idx_bg_jobs_idemp`), and Slice 6 AI cost-cap regressions.

---

## 1. Dependency-Aware Programme Graph

```mermaid
flowchart LR
    P0["Prog 0: P0/P1 Closure & Prod Rollout<br/>BL-01..09 (RLS, Deploy, Mig 028, AI Cap, Auth Edges)"] --> P1["Prog 1: API, PII & Runtime Defect Closure<br/>P2-01..04, P2-16, P2-17"]
    P0 --> P2["Prog 2: CI/CD, DR Drills & Quality Gates<br/>P2-05..07, P2-12, P2-18"]
    P1 --> P3["Prog 3: Multi-Replica Scale & Storage Hygiene<br/>P2-08..11 (conditional Redis for >1 replica)"]
    P1 --> P4["Prog 4: Frontend Honesty, Routes & A11y<br/>P2-13, P2-14 (+ BL-07)"]
    P2 --> P5["Prog 5: AI Telemetry & Integration Quality<br/>P2-15 (+ BL-11)"]
    P4 & P5 --> P6["Prog 6 (P3): Maintainability, Strict TS & Monolith Split<br/>P3-01..09"]
```

---

## 2. Engineering Programmes

### Programme 0 — P0/P1 Closure, Live Rollout & RLS Activation *(MANDATORY FIRST)*
- **Mission:** Close every open P0/P1 security, migration, and regression gap and bring live production up to date.
- **Problem:** Production runs `0bb97fb18e62` (`appliedMigrations: 24`), `RSK-04` RLS is disabled/recursive, `idx_bg_jobs_idemp` is missing from migrations, and Slice 6 double-counts AI spend / omits `actorId`.
- **Scope:** `BL-01` (`RSK-04` non-recursive `SECURITY DEFINER` helpers + non-owner DB role + `rlsManager`), `BL-02` (Render env & rollout to `efa6d11`), `BL-03` (mig `028` `idx_bg_jobs_idemp`), `BL-04` (AI cost-cap double-count + `actorId`), `BL-05` (auth/FK/`revokedAt`/`TOTP_ENCRYPTION_KEY`/Google `aud`/`azp`/`forgotPassword`), `BL-06` (`backup_runs` writers + RLS context + free R2/Supabase S3), `BL-08` (free uptime/alert webhook), `BL-09` (`idempotency.interceptor.ts` fail-closed `pgAcquire`).
- **Sequence:** (1) Land `BL-03`, `BL-04`, `BL-05`, `BL-09` + push; (2) Verify Render `AUDIT_HMAC_SECRET` + cron secrets & roll live (`BL-02`); (3) Attach R2/S3 & webhook (`BL-06`, `BL-08`); (4) Execute isolated `RSK-04` DB slice (`BL-01`).
- **Acceptance Criteria:** Live `/health/readiness` matches HEAD with `appliedMigrations: 28` and `schemaParity: "ok"`; 2-tenant PG16 tests prove RLS denial under non-superuser role; `archiveExpired` upserts cleanly on migration-only DB; hybrid search works with `AI_DAILY_COST_CAP_USD > 0`.
- **Risks:** Non-superuser RLS activation can break any endpoint using bare `dataSource.query` — gate behind staging/CI PG16 full suite first.

### Programme 1 — API Contract, Validation & PII Closure *(MANDATORY)*
- **Mission:** Eliminate runtime SQL crashes, mass-property stripping, PII leaks, and audit-read races.
- **Scope:** `P2-01` (`notifications.service.ts` camelCase fix), `P2-02` (`User` projections in `Projects`/`Community`), `P2-03` (remove `33` `@UsePipes` overrides, tighten DTOs, add `3` `ParseUUIDPipe`), `P2-04` (unified SSRF helper + `S3` `redirect: 'error'` + NAT64/DNS), `P2-16` (TOTP replay + 2FA rate limit + `JwtAuthGuard` `503`), `P2-17` (`REPEATABLE READ` audit scan + sync/outbox interceptor).
- **Testing:** PG16 runtime test for `notifications` mark-all/clear; negative tests sending extra DTO properties (`400`) & checking `PUBLIC` project JSON omits `email`/`tokenVersion`; SSRF matrix tests.

### Programme 2 — CI/CD Hardening, DR Drills & Quality Gates *(MANDATORY)*
- **Mission:** Ensure CI actually proves deployability, recoverability, and security hygiene.
- **Scope:** `P2-05` (un-skip `11` E2E specs + `E2E_SEED_PASSWORD` + seed roles), `P2-06` (Trivy/Grype CVE scan + root/`nginx` Dockerfiles + root `Dockerfile` fix), `P2-07` (gate `release-verify.yml` on CI + Vitest/Jest coverage thresholds), `P2-12` (Compose TLS + `render.yaml` `/health/readiness` + unified backup format), `P2-18` (move `@types/*` + `typescript` to `devDependencies`, prune unused deps), plus CI PG16 `backup-db.mjs` → `restore-db.mjs` drill (`BL-06`).
- **Acceptance Criteria:** `0` skipped tests in `13-sprint2-security-and-collab.spec.ts`; PG16 restore drill runs green in CI on every PR; container CVE scan reports no unmitigated CRITICALs.

### Programme 3 — Distributed Scale & Storage Lifecycle *(CONDITIONAL ON >1 REPLICA FOR PUB/SUB)*
- **Mission:** Make horizontal scaling (>1 API replica) safe and eliminate unbounded growth.
- **Scope (Mandatory now):** `P2-08` (`PENDING_DELETE` sweeper + `storageState` filter on `listArtifacts*`), `P2-10` (bound memory maps, LRU L1 cache, `QueueService` probe/reconnect/BullMQ timeout), `P2-11` (TTL purge on `idempotency_keys`/`rate_limit_buckets`, missing FKs in `018`/`019`/`023`, `listRisks` immutable `org_id`).
- **Scope (Conditional on scaling >1 replica):** `P2-09` (Redis pub/sub for SSE, L1 invalidation, `@socket.io/redis-adapter`, shared alert cooldowns & `pendingTotpSecrets`).

### Programme 4 — Frontend Honesty, Routing & WCAG 2.2 AA *(MANDATORY)*
- **Mission:** Remove remaining synthetic/misleading UX and close keyboard/route gaps.
- **Scope:** `BL-07` (`opportunities/page.tsx` synthetic defaults), `P2-13` (`<Suspense>` around `AuthGuard`, move `/bookmarks` & `/reader` into `(protected)/`, fix `grants` toast, label/wire `reader` & `useOptimisticLab`), `P2-14` (`5` modals missing Esc/focus trap, `4` missing trap, `notifications:194,198` dark mode).
- **Acceptance Criteria:** Zero fabricated funding/deadline/matchScore defaults; zero misleading sync toasts; Axe passes with `0` `critical`/`serious` violations on modal-bearing routes.

### Programme 5 — AI Telemetry Consolidation & Integration Resilience *(MANDATORY)*
- **Mission:** Establish single-source AI accounting, resilient external crawlers, and accurate documentation.
- **Scope:** `P2-15` (merge `ai_request_telemetry` → `ai_telemetry_events`, wire `CircuitBreakerService` + SSRF helper into all 5 crawlers, reconstruct OpenAlex abstracts, preserve per-crawler provenance, reconcile Europe PMC claims), `BL-11` (live PG16 vector SQL eval CI job).

### Programme 6 (P3) — Maintainability, Strict TypeScript & Monolith Decomposition *(INCREMENTAL)*
- **Scope:** `P3-01`..`P3-09` (`server/` ESLint + incremental `strictNullChecks`, Firefox/WebKit E2E, break `2` `forwardRef` cycles, unify `3` offline layers, split 2k–4k-line pages, standardize `/api/v1` + envelope, fix stale docs & expand `verify-docs.mjs`).
- **Note:** Execute strictly incrementally alongside feature work — never as a risky big-bang rewrite.

---

## 3. Mandatory vs Conditional Investments
- **Mandatory Now (Single-Replica Institution Pilot):** Programmes `0`, `1`, `2`, `4`, `5`, and non-Redis subset of `3` (`P2-08`, `P2-10`, `P2-11`).
- **Conditional on Real Institutional Demand / Traffic:** `P2-09` (multi-replica Redis pub/sub/adapter), `BL-10` (full SAML `xml-crypto` when an IdP pilot commits), live Stripe/Razorpay checkout (`RSK-05`), and Programme `6` incremental refactors.
- **Explicitly Deferred (Not Justified):** Microservices, Kafka, Kubernetes, multi-region active-active, custom LLM hosting, GraphQL federation.
