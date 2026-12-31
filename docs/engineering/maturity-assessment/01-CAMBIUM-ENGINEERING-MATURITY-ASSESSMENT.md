# 01 — Cambium Research Engineering Maturity Assessment

> **Historical Baseline (`44b9aa9`):** Active post-remediation status, scores, risks, and roadmap now live in [`docs/engineering/post-remediation-assessment/`](../post-remediation-assessment/01-POST-REMEDIATION-ENGINEERING-ASSESSMENT.md) (`Reassessment 002`, baseline `efa6d11`).

**Document ID:** `CAMBIUM-EMA-2026-V1`  
**Assessment Date:** `2026-12-30`  
**Baseline Commit:** `44b9aa9` (local working tree includes uncommitted `README.md` + `docs/assets/readme/` + pre-existing edits to `opportunities/page.tsx`, `use-current-time.ts`, `36-live-calendar-and-dates.spec.ts`)  
**Mode:** Read-only evidence-driven audit (no application code, database, or infrastructure modified)  
**Target Stress-Test Question:** *If Cambium needed to support 10,000 researchers across 100 institutions tomorrow, what would break first, why, and what prevents it?*

---

## 1. Executive Diagnosis

Cambium Research is **an ambitious, functionally broad modular monolith with strong engineering scaffolding in several areas — but it is NOT yet multi-tenant-safe or operationally operable for 100 institutions.**

Its actual engineering maturity sits around **L2 (Functional)** overall, with pockets of **L3 (Reliable)** in core auth cryptography, upload magic-byte inspection, transactional funding locks, and CI gating — pulled down sharply by **L1+ Multi-Tenancy** and **L2 Reliability/Observability**.

The single most dangerous gap is **illusory defense-in-depth**:
- PostgreSQL Row-Level Security (`FORCE ROW LEVEL SECURITY`) is configured in migrations `001`–`020`, **but disabled at runtime in the NestJS API** (`ENABLE_RLS_INTERCEPTOR !== 'true'`, zero callers of `getActiveRlsManager()`), and contains a circular recursion bug in migration `020` if turned on.
- Because RLS is not protecting API traffic, **every single application-layer missing `organizationId` filter is immediately exploitable across tenants.** Multiple confirmed endpoints (`audit`, `institution/overview`, `funding/expenses`, `milestones`, `risks`, `compliance/protocols`, `peer-review`, `proposals`, `opportunities`) leak or allow mutation across institutional boundaries today.

---

## 2. Current Engineering Reality

| Layer | Verified Reality on `main` (`44b9aa9`) |
| :--- | :--- |
| **Frontend (`client/`)** | Next.js `16.4.6` App Router, React `19.0.0`, `50` `page.tsx` routes (`46` `"use client"`, `4` Server Components), `285` TS/TSX files. Real HTTP retry/refresh client exists, but 1,500–4,030-line monoliths, minimal TanStack Query use (4 files), 16,097 raw hex literals vs 75 `var(--*)` refs, and 0% usage of 7 installed Radix wrappers. |
| **Backend (`server/`)** | NestJS `12.0.1` modular monolith (`28` module dirs, `35` controllers incl. `app`/`outbox`/`telemetry`, `11` `forwardRef` cycles), global `ValidationPipe` overridden by 33 endpoints dropping `forbidNonWhitelisted`. |
| **Database (`server/src/database/`)** | PostgreSQL `16` + `pgvector`, `51` registered TypeORM entities (`48` module + `3` shared), `22` SQL migrations (`001`–`022`). Strong constraints & CAS/row locks on select paths (`funding`, `workspace_documents`), but RLS inactive for API queries and `rejectUnauthorized: false` default on TLS. |
| **Runtime Live Probe** | Render API (`https://cambium-api-ufj3.onrender.com/health`, `2026-12-30T05:38:36Z`): `status: "ok"`, `gitSha: "fb0f0bce1a7f"`, `uptime: 212s` (recent cold-start/restart), `database: "connected"`, `redis: "degraded"` (in-memory fallback active), `circuitBreakers: {}`. Vercel frontend (`https://cambium-research.vercel.app/`): HTTP `200`, updated post-`44b9aa9`. |
| **CI/CD (`.github/workflows/ci.yml`)** | Strong 7-job pipeline: SHA-pinned actions, OpenAPI drift gate (`363` paths), PG16+pgvector 2-pass migration idempotency, Gitleaks, 3-way `npm audit --omit=dev`, Playwright E2E, Docker Buildx. Gaps: no `server/` ESLint, no coverage thresholds, no backup/restore drill in CI. |
| **Observability** | Strictly in-memory ring buffers (`TelemetryService`: 500 events / 1,000 samples per replica). Zero Sentry, OTel exporter SDK, Prometheus push, or scheduled alert sink. |

---

## 3. Overall Maturity Picture (L0–L5 Summary)

- **Highest (L3):** Database Architecture/Integrity, Data Lifecycle/Provenance, Application Security (with P1 TLS/XSS exceptions), Identity & Authentication (with P1 SAML/logout/2FA exceptions), Distributed Correctness (single-node core strong; multi-replica weak), CI/CD & DevEx.
- **Middle (L2):** Frontend Architecture, Frontend Experience/A11y, Backend Architecture (`L3`), API Design/Contracts (`L2+`), RBAC/ABAC/Resource AuthZ (`L2`), Reliability & Operations (`L2`), Testing & QA (`L2–L3`), Integrations (`L2`), AI Engineering (`L2`), Product Workflows (`L2`), Performance & Scalability (`L2`).
- **Lowest (L1+):** **Multi-Tenancy & Isolation** — fails open at application layer in multiple institutional endpoints while database RLS sits inactive.

Full 18-dimension matrix with evidence, confidence, and targets: [`02-CAMBIUM-ENGINEERING-MATURITY-MATRIX.md`](02-CAMBIUM-ENGINEERING-MATURITY-MATRIX.md).

---

## 4. Major Verified Strengths (Preserve These)

1. **Modular monolith architecture** — Appropriate single-deployable unit; avoids premature microservices, Kafka, or Kubernetes overhead.
2. **Core crypto & upload controls** — `bcryptjs` (12), HS256 JWT dual HttpOnly cookies, atomic Redis `setIfNotExists` refresh rotation, AES-256-GCM TOTP encryption with `timingSafeEqual`, magic-byte + extension + SHA-256 checks in `UploadService`.
3. **Parameterized SQL & input validation baseline** — Zero user-controlled SQL concatenation found; global `ValidationPipe` configured strictly (`whitelist`, `forbidNonWhitelisted`, `transform`).
4. **Transactional integrity in critical ledgers** — `FundingService` uses `pessimistic_write` inside transactions with `OutboxService.emitWithinTransaction`; `ProjectsService.updateWorkspaceDocument` uses atomic CAS version checks inside a transaction.
5. **Graceful zero-cost fallbacks** — `FOR UPDATE SKIP LOCKED` outbox + PostgreSQL `background_jobs` queue when Redis is absent; deterministic fallback when Gemini/Resend keys are unset; honestly fail-closed Stripe (`503` in prod).
6. **Strong CI pipeline foundations** — SHA-pinned GitHub Actions, OpenAPI drift check, real PG16+pgvector migration idempotency, Gitleaks secret scanning, and `verify-docs.mjs`.
7. **Per-user blank-slate hygiene on frontend** — `ProtectedShell` remounts per user ID; `os/page.tsx` and `ProjectDigitalTwinOverview.tsx` cleaned of demo prefill.

---

## 5. Five Most Serious Engineering Gaps

1. **P0 — Multi-Tenant Cross-Org Data Exposure + Inactive/Recursive RLS**
   - `AuditService`, `InstitutionService.getCommandCentreOverview`, `FundingService.listExpenses`, and `ExecutionComplianceService` (`listMilestones`, `listRisks`, `listComplianceProtocols`) leak cross-tenant or `NULL`-org records; `ENABLE_RLS_INTERCEPTOR` is off and migration `020` has circular RLS recursion on `project_members` ↔ `group_projects`.
2. **P0 — Vertical Privilege Escalation via Organization Invites**
   - `SettingsSecurityController.createInvite` lets `DepartmentHead` mint invites for **any** `UserRole` (including `UniversityLeadership`, `R&DDirector`, `FinanceOfficer`, `ComplianceOfficer`, `SuperAdmin`); `AuthService.register` only downgrades `SuperAdmin` and never inserts `institution_memberships`.
3. **P0/P1 — Broken Resource & Multi-Org Authorization**
   - Unassigned `ExternalReviewer` bypass on `POST /proposals/:id/reviews`; global cross-tenant `PeerReviewController` credit-matrix reads, assignments, and decisions; global `R&DDirector` edit/delete on `opportunities`; `resolveEffectiveRoles()` leaking global primary role into any target org; any workspace member able to flip `PRIVATE` → `PUBLIC`.
4. **P1 — Default-Disabled TLS Verification & DOM XSS / Broken Auth Edges**
   - `rejectUnauthorized` defaults to `false` on both PostgreSQL (`database.config.ts:110-116`, `run-migrations.js:49-53`) and Redis (`redis-tls.util.ts:17-22`); unescaped `document.write()` in `billing/page.tsx:158-188`; unauthenticated `POST /auth/logout` trusting unsigned `jwt.decode()`; `POST /auth/2fa/setup` lacking step-up auth; missing `sid` revocation check in WS auth.
5. **P1 — Multi-Replica & Operational Blind Spots**
   - Single-process in-memory telemetry (lost on restart, no Sentry/OTel/Prometheus push, pull-only alerting), in-memory SSE/WS presence & `sectionLocks`, Redis-less JWT blacklist/lockout falling back to process memory, ephemeral local-disk uploads & non-atomic GDPR erasure, and weekly `archive-expired-grants.yml` sending a 15-minute access token format.

---

## 6. Direct Answer: 10,000 Researchers / 100 Institutions Tomorrow

What breaks **first** (in likely failure order):

1. **Tenant Confidentiality (Immediate — Day 0):** Any tenant `UniversityLeadership`, `R&DDirector`, or `ComplianceOfficer` viewing Audit, Institution Overview, Expenses, Compliance, Analytics, Outbox, or Peer Review sees **other institutions' data**. Any `DepartmentHead` can invite themselves into leadership roles.
2. **State & Security Correctness Across Replicas (First Scale-Out):** Second API instance breaks SSE notifications, WS `sectionLocks`/`roomPresence`, L1 cache invalidation, SAML replay protection, JWT blacklists, login lockouts, and sends duplicate weekly digest emails.
3. **Database & Request-Path Saturation (Moderate Load):** Without Redis, `NetworkRateLimiterGuard` writes `INSERT ... ON CONFLICT` to PostgreSQL on **every HTTP request**; `DB_POOL_MAX = 20` saturates quickly under concurrent requests, unbounded digest queries, and sequential ingestion.
4. **Operational Blindness & Data Loss (First Incident):** In-memory logs/metrics vanish on container restart; zero automated alert push; local-disk `uploads/artifacts` wipe on container replacement; `backup-db.mjs` produces data-only local RAM-buffered dumps without DDL/RLS policies; `audit_logs` tampering passes `verifyLedgerIntegrity()`.

---

## 7. What NOT To Build Yet

Do **NOT** introduce:
- Microservices or service mesh
- Kubernetes / custom orchestration
- Kafka / RabbitMQ event streaming
- CRDT collaborative editing engine (current atomic CAS optimistic locking on documents suffices until true real-time co-editing is validated)
- Dedicated Graph Database (Neo4j)
- Multi-region active-active database deployment
- Paid SaaS observability bundles until free-tier Sentry/OTel/structured logging + scheduled DB health checks are wired

Fix **tenant isolation, authorization, TLS defaults, audit integrity, and single-monolith operability** first.

---

## 8. Companion Assessment Documents

- [`02-CAMBIUM-ENGINEERING-MATURITY-MATRIX.md`](02-CAMBIUM-ENGINEERING-MATURITY-MATRIX.md) — L0–L5 scoring across all 18 dimensions
- [`03-CAMBIUM-ARCHITECTURE-INTEGRITY-ASSESSMENT.md`](03-CAMBIUM-ARCHITECTURE-INTEGRITY-ASSESSMENT.md) — Current vs target architecture, Mermaid diagrams, and 10k/100-institution failure map
- [`04-CAMBIUM-ENGINEERING-RISK-REGISTER.md`](04-CAMBIUM-ENGINEERING-RISK-REGISTER.md) — Prioritized risk register with severity, likelihood, evidence, and mitigations
- [`05-CAMBIUM-UNIFIED-ENGINEERING-REMEDIATION-ROADMAP.md`](05-CAMBIUM-UNIFIED-ENGINEERING-REMEDIATION-ROADMAP.md) — P0–P3 dependency-aware roadmap mapped to existing programmes
- [`06-CAMBIUM-VERIFICATION-EVIDENCE-INDEX.md`](06-CAMBIUM-VERIFICATION-EVIDENCE-INDEX.md) — Complete file index, commands executed, unavailable evidence, and known drift
