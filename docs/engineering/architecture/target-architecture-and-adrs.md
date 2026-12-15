# Cambium Research — Target Architecture, Trust Boundaries & Architecture Decision Records

> **Scope:** Target modular-monolith architecture respecting the ₹0 cost constraint—fixing authorization boundaries, PostgreSQL schema/RLS integrity, session lifecycle, file persistence, and AI RAG provenance without introducing unnecessary microservices, Kubernetes, or paid third-party tools.

---

## 1. System Context & Container Topology

```mermaid
flowchart TB
  USER["Scholar / PI / Institution Admin / Reviewer<br/>(Browser: 320px–1920px)"]
  VERCEL["Vercel Edge + Next.js 16.4.6 App Router<br/>(React 19 · Server-Aware Auth Gates · TanStack Query · Zustand)"]
  RENDER_API["Render NestJS 12.0.1 Modular Monolith<br/>(Express 5 · Socket.IO · ValidationPipe · PolicyGuard)"]
  PG["PostgreSQL 16 + pgvector<br/>(45+ Entities · Unified SQL Migrations · Verified RLS · FTS + HNSW)"]
  REDIS["Render Redis / In-Memory Fail-Closed Guard<br/>(BullMQ · Rate Limiting · JTI Blacklist · Redlock · WS Adapter)"]
  DISK["Persistent Disk / Upload Metadata in PG<br/>(Magic-Byte Verified Artifacts · SHA-256 · ACL Downloads)"]
  EXT["Zero-Cost External APIs<br/>(Google OAuth · GitHub OAuth · ORCID OAuth · Gemini Free Tier · OpenAlex · Crossref · Resend)"]

  USER -->|"HTTPS / WSS"| VERCEL
  USER -->|"REST /api/v1 & WS /chat"| RENDER_API
  VERCEL -->|"Edge Check + RSC Metadata"| RENDER_API
  RENDER_API -->|"TypeORM + Request SET LOCAL GUC"| PG
  RENDER_API -->|"Rate Limit / JTI / Queues"| REDIS
  RENDER_API -->|"Metadata PG + Binary Artifact"| DISK
  RENDER_API -->|"CircuitBreaker + Timeout + Header Key"| EXT
```

---

## 2. Target Authentication, Authorization & Tenant Isolation Trust Boundaries

```mermaid
flowchart LR
  REQ["Incoming Request / WS Event"] --> RL["1. Redis Rate Limiter<br/>(IP + User Quota after Auth or Pre-Auth IP)"]
  RL --> AUTH["2. JwtAuthGuard / WsAuth<br/>Verify JWT + Check Redis JTI Blacklist + Assert DB user.status='ACTIVE' & tokenVersion match"]
  AUTH --> POLICY["3. PolicyGuard + @RequirePermission<br/>Canonical Roles + Scoped InstitutionMembership + Workspace/Resource Ownership"]
  POLICY --> TX["4. PostgreSQL Transaction + RLS Session GUC<br/>SET LOCAL app.current_user_id / app.current_org_id"]
  TX --> SVC["5. Domain Service & Outbox<br/>Entity-Filtered Passwords (select: false) + Pessimistic/Optimistic Locks + Serialized Audit Chain"]
```

### Key Boundary Rules
1. **No Anonymous Password Hash Serialization**: `User.passwordHash` MUST carry `{ select: false }` (`user.entity.ts`) and explicit DTO/sanitizer mapping across `AuthService`, `OpportunitiesService`, `HybridSearchService`, `CommunityService`, and `ProjectsService`.
2. **Real Cryptographic Verification for External Identities**:
   - **ORCID**: Replace raw iD lookup (`POST /api/auth/orcid`) with OAuth2 Authorization Code exchange (`code` + `redirect_uri`) against `orcid.org/oauth/token`.
   - **SAML 2.0**: Validate XML-DSig cryptographically against `SAML_IDP_CERT`, map to real `users` UUID + canonical `UserRole`, include `jti` + `tokenVersion`, and fail closed outside non-prod mock mode.
3. **Uniform Cross-Tenant & Workspace Isolation**:
   - Every institution-scoped endpoint (`Funding`, `Proposals`, `ExecutionCompliance`, `Institution`) MUST enforce `organizationId` & `projectId` membership checks **regardless of query params** (`?projectId=`) and across all institution-wide roles (`RD_DIRECTOR`, `UNIVERSITY_LEADERSHIP`, `FINANCE_OFFICER`, `COMPLIANCE_OFFICER`).
   - All authenticated controllers reconcile under `AuthorizationPolicyService` (`PolicyGuard`), removing conflicting `@Roles(PI)` overrides (such as `AuditController.getAuditLogs`).
4. **Database Defense in Depth**: Unify `app.current_user_id` and `app.current_org_id` across `001`–`008` migrations, complete RLS policies for all tables, inject `SET LOCAL` per transaction/request under a non-superuser runtime role (`DB_APP_ROLE`), and eliminate `DatabaseDiagnosticService` runtime DDL.

---

## 3. Data Flow & AI / Artifact Pipeline

1. **Upload -> Persistence -> Chunking -> RAG**:
   - `UploadController` writes validated binary artifacts (`MAX_FILE_SIZE`, magic-byte check) AND persists metadata inside a PostgreSQL `upload_artifacts` table (replacing volatile `metadataStore` `Map`), linked optionally to `workspaceId`.
   - Upload completion dispatches chunking through `DocumentParserService.ingestDocumentChunks()` inside a DB transaction, populating `document_chunks` (`vector(768)` when `pgvector` is installed).
   - `DocumentRetrievalService` enforces pre-retrieval ACL filters (`PUBLIC | WORKSPACE | ORGANIZATION | PRIVATE`), runs `to_tsvector/plainto_tsquery` lexical search (fixing the `ILIKE` bug), escapes `</untrusted_source_data>`, uses `x-goog-api-key` headers, verifies `[src:<id>]` citations strictly (no wildcard citation attachment), checks `PrivacyService.hasAiProcessingConsent` on `/ai/autocomplete` as well as `/assistant/*`, and logs telemetry directly to `ai_telemetry_events`.

---

## 4. Architecture Decision Records (ADRs 0008–0015)

| ADR | Decision Title | Context & Problem | Options Considered | Recommendation & Trade-Offs | Cost & Verification |
| :---: | :--- | :--- | :--- | :--- | :---: |
| **ADR-0008** | **Retain Modular Monolith; Harden Module Boundaries & Remove In-Memory State** | Render runs single/low-replica NestJS; `UploadService`, `AuditInterceptor`, `NetworkRateLimiterGuard`, and `ChatGateway` depend on local memory/non-transactional reads. | **A)** Extract Upload/AI/Auth into microservices.<br>**B)** Keep NestJS modular monolith; move volatile `Map` state to PG/Redis. | **Option B.** Avoids network hops, service discovery, and ₹0 budget violation while making monolith horizontally safe. | **₹0.** Restart `server` mid-test; verify uploads, locks, rate limits, and JTI revocation persist. |
| **ADR-0009** | **PostgreSQL as Single Schema Authority; Eliminate Runtime DDL** | `schema.sql`, `migrations/001..007`, 45 entities, and `DatabaseDiagnosticService` create conflicting tables/columns (`comments` vs `post_comments`, `type` vs `reaction_type`, missing `subscriptions`/`invoices`). | **A)** Re-enable TypeORM `synchronize: true`.<br>**B)** Reconcile all 45 entities + `008` corrective SQL migration + strip DDL from `DatabaseDiagnosticService`. | **Option B.** `synchronize: true` risks production data loss; deterministic SQL migrations guarantee clean-slate parity and CI repeatability. | **₹0.** Boot test against clean PG16 (`schema.sql` + `001..008`, `DB_SYNCHRONIZE=false`). |
| **ADR-0010** | **Unify Authorization under `PolicyGuard` & Enforce PostgreSQL Session GUCs** | Split between `RolesGuard` & `PolicyGuard`; `ExecutionCompliance`/`Funding`/`Proposals` have BOLA/IDOR holes; RLS policies use conflicting GUCs (`app.user_id` vs `app.current_user_id`) and NestJS sets neither. | **A)** Application guards only (disable RLS).<br>**B)** Standardize `PolicyGuard` + request-scoped `SET LOCAL app.current_user_id/org_id` + non-superuser role tests. | **Option B.** Enforces true defense in depth at zero external cost; requires completing RLS policies for all 49 tables first. | **₹0.** Multi-actor cross-org & non-superuser Vitest IDOR suite. |
| **ADR-0011** | **Fail-Closed Identity: OAuth Proof for ORCID, Crypto XML-DSig for SAML, `select: false` on `passwordHash`** | `User.passwordHash` leaks publicly; ORCID accepts unverified IDs; SAML ignores crypto verification and creates non-UUID `usr-sso` users; OAuth flows omit `tokenVersion` & `status`. | **A)** Hide buttons in UI only.<br>**B)** Fix backend OAuth exchanges, gate SAML behind real XML-DSig or feature disable, add `select: false` on `passwordHash`. | **Option B.** Eliminates P0 account takeover & hash exposure across all controllers automatically via TypeORM metadata. | **₹0.** Adversarial auth security spec asserting `401` on forged SAML/ORCID & `undefined` `passwordHash`. |
| **ADR-0012** | **Shared `@Idempotent()` Transactions & Serialized Hash-Chain Append** | `AuditInterceptor` forks hash chains concurrently; billing/funding/privacy writes lack transactions or `@Idempotent()`. | **A)** Introduce Kafka / distributed saga orchestrator.<br>**B)** Use PG `pg_advisory_xact_lock` + `@Idempotent()` + atomic Redis/PG locks. | **Option B.** Zero extra infra; prevents double-billing, membership races, and ledger forks cleanly inside PostgreSQL. | **₹0.** Concurrency Vitest spec (`Promise.all` 10 simultaneous mutations + duplicate `Idempotency-Key`). |
| **ADR-0013** | **Honest Product Boundaries Over Fake UI Simulations** | Billing, Intelligence, Peer Review, Data Management, Status, Audit, and Settings present hardcoded data (`"Imthiyas"`, `420` citations, fake Stripe, silent fallbacks) as real persistence. | **A)** Keep static mocks hidden behind optimistic toasts.<br>**B)** Wire real backend APIs where schemas exist (`Opportunities`, `Bookmarks`, `Community`, `Audit`, `Billing` read, `Privacy` purge) and explicitly gate/label unbacked features (`Stripe` sandbox / `COAR Relay Offline`). | **Option B.** Restores user trust and matches `AGENTS.md` §5; removes ~10 dead components and decomposes >1,500-line pages gradually. | **₹0.** E2E persistence round-trips across reload (`F5`) + zero hardcoded `420`/`Stanford` strings in tests. |
| **ADR-0014** | **Single Source of Auth State (`HttpOnly` Cookie + Verified Edge Proxy) & Multi-User Storage Isolation** | Token stored in 3 places (`HttpOnly` cookie, `localStorage`, `document.cookie`); cookie `path: '/api'` misses `/projects` etc.; logout leaves 30+ `localStorage` keys & live Socket.IO session. | **A)** Keep dual bearer + `localStorage` forever.<br>**B)** Set cookie `path: '/'`, eliminate client-readable `cambium_token` from `localStorage` incrementally (or keep short-lived memory token + `HttpOnly` refresh), clear all `cambium_*` keys + `QueryClient` + `disconnectSocket()` on auth change. | **Option B.** Stops XSS token exfiltration and cross-user browser leakage cleanly on shared institutional terminals. | **₹0.** E2E user-A logout -> user-B login check verifying zero leaked cache/socket events. |
| **ADR-0015** | **Strict Free-Tier CI/CD Deployment Parity Gate & Real Backup Integrity** | Live Render stayed on stale `643769a` with degraded Redis & un-migrated DB; `ci.yml` skips server ESLint & runs Playwright against `next dev`; `backup-db.mjs` produces non-restorable SQL & embeds `'2Live&letLive'`. | **A)** Add paid Datadog/Sentry/AWS RDS.<br>**B)** Enforce `require_api=true` smoke check + `/health/readiness` schema parity + server ESLint + `next start` E2E + topological `pg_dump`/fail-fast restore + zero hardcoded passwords. | **Option B.** Achieves strict deploy safety, real DR verification, and CI parity at ₹0 using existing GitHub Actions + PG16. | **₹0.** CI round-trip backup->restore test + strict `/health/readiness` verification. |
