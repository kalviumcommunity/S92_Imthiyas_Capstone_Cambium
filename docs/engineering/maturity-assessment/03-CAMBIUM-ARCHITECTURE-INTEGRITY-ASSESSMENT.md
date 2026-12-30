# 03 — Cambium Research Architecture Integrity Assessment

**Document ID:** `CAMBIUM-AIA-2026-V1`  
**Focus:** Actual vs documented boundaries, security/isolation architecture, distributed correctness scenarios, and 10,000-researcher / 100-institution failure analysis.

---

## 1. Actual System Boundaries (As Implemented)

```mermaid
flowchart LR
    subgraph Browser["Client (Next.js 16.4.6 · 46/50 pages 'use client')"]
        UI["Monolithic Pages + Hand-rolled Modals"]
        STORE["Zustand + localStorage (incl. mutable billing)"]
        HTTP["http-client.ts + 27 raw fetch() calls"]
    end

    subgraph API["Render Single Replica (NestJS 12.0.1 · 35 controllers)"]
        MW["Global RateLimit -> Telemetry -> Idempotency -> RLS(OFF) -> Audit(async)"]
        MODS["28 Domain Modules (11 forwardRef cycles)"]
        MEM["In-Memory State: SSE Subject · WS Locks/Presence · L1 Cache · JWT/SAML Maps"]
        DISK["Local Disk: uploads/artifacts"]
    end

    subgraph Data["Managed Storage"]
        PG[("PostgreSQL 16 + pgvector<br/>(API bypasses RLS; TLS verify OFF by default)")]
        RED[("Redis (Optional · currently degraded in prod)")]
    end

    Browser -->|REST / SSE / Socket.IO| API
    MODS --> PG
    MODS -.->|Optional| RED
    MODS --> DISK
```

### Documentation vs. Implementation Drift Found
1. **README / Marketing Claims vs Code:**
   - **Europe PMC** is referenced in UI/README copy, yet **zero** Europe PMC crawler/integration exists in `server/src` or `client/`.
   - **RLS Defense-in-Depth** is documented as active, yet `ENABLE_RLS_INTERCEPTOR` defaults to off and zero services consume `request.rlsManager`.
   - **Audit Integrity** (`verifyLedgerIntegrity`) is described as cryptographic verification from genesis, yet it skips recomputing `currentHash` over row payloads and caps at 500 rows.
   - **Server ESLint** is cited in `AGENTS.md` §6.3, yet `server/package.json` defines `"lint": "tsc --noEmit"`.
   - **OpenTelemetry / Prometheus** endpoints exist (`/api/telemetry/*`), yet they are pull-only snapshots of single-replica ring buffers with zero OTel SDK or external push.
   - **`docs/audit/KNOWN_LIMITATIONS.md`** lists outdated SAML env names (`SAML_ENTRY_POINT`/`SAML_ISSUER` vs real `SAML_IDP_CERT`/`SAML_IDP_ENTITY_ID`/`SAML_SP_ENTITY_ID`/`SAML_ACS_URL`) and omits Stripe `503`, missing Europe PMC, in-memory telemetry, and fictional client `rag-engine.ts` citations.
   - **`client/lib/ai/rag-engine.ts`** ships fictional citations (`Imthiyas et al. Cell Systems 2025`, `Rostova et al. Nature Materials 2026`) in the live client bundle (`GlobalRagAssistant.tsx`).
   - **`app/bookmarks/page.tsx` and `app/reader/page.tsx`** sit outside `app/(protected)/` despite being listed in `proxy.ts` `PROTECTED_PREFIXES`.

---

## 2. Authorization & Multi-Tenancy Integrity

The required model is `Decision = f(Subject, Action, Resource, Context)`. Currently Cambium splits authorization across **three unaligned mechanisms**:

1. **`RolesGuard` (`@Roles(...)`)** — Checks global `user.role` without verifying `organizationId` ownership (`audit`, `outbox`, `telemetry`, `peer-review`, `opportunities`).
2. **`PolicyGuard` (`AuthorizationPolicyService.resolveEffectiveRoles`)** — Merges global `caller.role` unconditionally into **any** target `organizationId` (tenant-role bleed), while downstream services (`InstitutionService`, `ProposalsService`, `FundingService`) fall back to scalar `user.role` / `user.organizationId` (split-brain!).
3. **Database RLS (`rls-context.interceptor.ts`)** — Disabled by default; even if enabled, migration `020` (`group_projects` ↔ `project_members`) triggers PostgreSQL infinite recursion.

**Result:** Institutional isolation depends entirely on ad-hoc `WHERE organization_id = :orgId` checks inside individual service methods — and at least **6 core institutional endpoints omit or weaken that filter (`OR IS NULL` / missing `!orgId` guard)**.

---

## 3. Distributed Systems Scenarios (A–E Verdict)

| Scenario | Current Behavior | Verdict | Evidence |
| :--- | :--- | :---: | :--- |
| **A — Concurrent editing** | `WorkspaceDocument` uses atomic CAS `WHERE version = $3` inside a transaction (`projects.service.ts:1242-1274`); `Proposal` & `GroupProject` use `@VersionColumn`. **Gap:** WS `sectionLocks` are in-memory per replica. | **PASS (single node) / FAIL (multi-replica locks)** | `projects.service.ts:1242`, `chat.gateway.ts:106` |
| **B — Duplicate operation** | `IdempotencyInterceptor` supports Redis + PG fallback. **Gaps:** `pgAcquire()` fails **open** (`return true`) on DB error; mid-request Redis→PG switch creates split-brain; `completeRecord()` swallows save errors. | **PARTIAL FAIL** | `idempotency.interceptor.ts:60,85,299` |
| **C — Permission revocation** | HTTP `JwtAuthGuard` verifies Redis `jti`, DB `user_sessions.revoked_at`, `status`, and `tokenVersion`. **Gap:** `ChatGateway.authenticateSocket()` skips `user_sessions.revoked_at` (`sid`), and Redis fallback blacklists live only in process memory. | **PARTIAL FAIL** | `jwt-auth.guard.ts:60-68`, `chat.gateway.ts:628-657`, `redis.service.ts:310-370` |
| **D — Partial failure** | `FundingService` uses transactional outbox cleanly. **Gaps:** `PrivacyService` deletes physical upload files **before** DB tx; `UploadService` writes disk before DB insert with no rollback unlink; `DocumentParserService` deletes chunks then saves outside a tx; `AuditInterceptor` runs async fire-and-forget. | **PARTIAL FAIL** | `privacy.service.ts:418-493`, `upload.service.ts:132`, `document-parser.service.ts:182-206`, `audit.interceptor.ts:115` |
| **E — External provider failure** | Crawlers implement backoff + `Retry-After` + timeouts; Gemini falls back deterministically. **Gaps:** Crawlers bypass `CircuitBreakerService`; Gemini keeps a separate invisible breaker; Email returns `{ success: true, isMockFallback: true }` on Resend 403/500 errors; fallback SHA-256 vectors contaminate live Gemini vector queries. | **PARTIAL** | `email.service.ts:86-98`, `gemini-provider.service.ts:36`, `document-retrieval.service.ts:88-91` |

---

## 4. Target Architecture (Pragmatic Modular Monolith — No Microservices)

```mermaid
flowchart TB
    FE["Next.js 16 Client<br/>(App Router · Server-First · Unified API v1 Client · Radix UI + Tokens)"]
    API["NestJS 12 Modular Monolith<br/>(Strict DTOs · Unified Tenant-Scoped PolicyService · Verified Audit Chain)"]
    BG["Durable Worker Pool (Same Image, Role Flag)<br/>(PG SKIP LOCKED Jobs · Outbox Relay · Scheduled Digest Lock)"]
    PG[("PostgreSQL 16 + pgvector<br/>(Non-Superuser App Role · Fixed RLS · TLS Verified · PgBouncer)")]
    OBJ[("Persistent Object Storage (S3/R2-compatible)")]
    RED[("Optional Managed Redis<br/>(Rate Limit · JTI Blacklist · Cache Pub/Sub · WS Adapter)")]
    OBS["External Free-Tier Observability<br/>(Sentry / OTel OTLP · Scheduled Alert Webhook)"]

    FE -->|HTTPS + HttpOnly Cookies| API
    API --> PG
    API --> OBJ
    API -.-> RED
    BG --> PG
    BG --> OBJ
    API & BG --> OBS
```

**Design principle:** Keep **one** deployable codebase (modular monolith), eliminate in-memory multi-replica assumptions, make PostgreSQL RLS + tenant-scoped services **both** enforce isolation fail-closed, and keep infrastructure strictly zero/low-cost.

---

## 5. Conceptual Stress Test: 10,000 Researchers / 100 Institutions

*Note: All items below are **architecture-based risks or hypothetical scale risks**, not measured production failures.*

| System Area | What Breaks First | Root Cause | Impact | Preventive Work | Classification |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Tenant Confidentiality** | Cross-institution data leaks & role escalation | Missing `orgId` filters, `IS NULL` leaks, invite escalation, inactive RLS | Severe breach across all 100 institutions | Fix P0 tenant scoping, invite role ceiling, `resolveEffectiveRoles()`, and RLS recursion | **Current Defect** |
| **Rate Limiting & DB Load** | PG write storm & pool exhaustion (`max=20`) | `NetworkRateLimiterGuard` runs `INSERT ... ON CONFLICT` per request without Redis | API latency spikes & timeouts under burst traffic | Attach managed Redis (or batch/coalesce PG buckets) + enable PgBouncer | **Architecture Risk** |
| **Multi-Replica Real-Time** | Lost SSE events, double section locks, stale L1 cache, lost JWT revocations | Per-process RxJS `Subject`, `Map` locks/presence, no cache pub/sub, memory fallbacks | Broken collab & bypassed revocations on >1 replica | Move presence/locks/blacklist to Redis or PG; emit SSE via PG `LISTEN/NOTIFY` or Redis pub/sub | **Architecture Risk** |
| **Email & Ingestion Workers** | Duplicate weekly digests, RAM spikes, rate-limited crawlers | In-process `setInterval` without lock; unbounded bookmark load; sequential ingestion | Duplicate emails to 10k users; OOM; slow sync | Move digests to `background_jobs` with unique weekly dedup key & keyset batching | **Scale Risk** |
| **Uploads & Backups** | Lost files on redeploy; OOM on backup/restore; unrecoverable DDL | Local disk `uploads/artifacts`; RAM-buffered data-only `backup-db.mjs` | Permanent research artifact loss & broken DR | Use S3/R2-compatible storage + streaming `pg_dump` with DDL/RLS & off-host encrypted retention | **Current Defect / Scale Risk** |
| **AI Cost & Retrieval** | Runaway Gemini spend & degraded search quality | Uncapped autocomplete/embeddings; fail-open cost cap; fallback vectors in live index | Unexpected bill + irrelevant/hallucinated citations | Enforce `AI_DAILY_COST_CAP_USD` fail-closed across all AI paths; segregate fallback vectors strictly | **Current Defect / Scale Risk** |
| **Operational Blindness** | Undetected outages & silent failures | Ring-buffer telemetry; pull-only alerts; unscheduled `archive-expired-grants` 401 | Hours of silent downtime or missed breaches | Wire external error/OTel sink, scheduled alert evaluator, and machine-token cron auth | **Current Defect** |
