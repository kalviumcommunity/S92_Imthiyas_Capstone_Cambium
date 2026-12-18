# Cambium Research — Platform Excellence, Collaboration, AI Intelligence & Ecosystem Engineering Master Plan

**Document ID**: `CAMBIUM-PLATFORM-EXCELLENCE-2026-V1`  
**Status**: `PLAN-ONLY / AWAITING USER APPROVAL`  
**Cost Constraint**: **₹0** (Uses existing Next.js 16.4.6, NestJS 12.0.1, PostgreSQL 16 + pgvector, Redis 7 / BullMQ, Vercel & Render free-tier architecture)  
**Prerequisite Baseline**: Full-Stack Engineering Transformation Workstreams A–G (`75d7b85` through `24806e8`)

---

## 1. Executive Summary & Cross-Reference with Prior Audit (Workstreams A–G)

Prior Workstreams A–G resolved critical P0/P1 foundation defects across authentication, SAML XML-DSig, cross-tenant IDORs, durable PostgreSQL uploads, AI/RAG prompt/citation safety, frontend state hygiene, CI/CD gates, backup/restore scripts, and legal/docs parity (`24/24` Jest suites, `61` non-DB Vitest suites).

This supplemental programme addresses the **platform-level capabilities** required for Cambium to operate as a dependable, collaborative, research-grade operating system without introducing unnecessary infrastructure (no microservices, no Kafka, no Kubernetes, no CRDTs where optimistic locking suffices).

### Baseline Verification Cross-Reference

| Area | Prior Workstream A–G Status | Remaining Platform Gap |
| :--- | :--- | :--- |
| **Auth, SAML, RBAC & Tenant IDORs** | **VERIFIED** (`75d7b85`, `faa6e5f`) | **PARTIALLY VERIFIED**: Institutional admin domain-verification & offboarding cascade + active WebSocket revocation on member removal |
| **Upload Persistence & AI/RAG Safety** | **VERIFIED** (`928c9c1`) | **PARTIALLY VERIFIED**: Continuous RAG quality regression dataset expansion, reranking evaluation, and OCR PDF binary text extraction beyond raw UTF-8 buffer |
| **Frontend Routing, State & A11y** | **VERIFIED** (`c3b197e`, `cfc4902`) | **PARTIALLY VERIFIED**: Oversized monolith pages (`page.tsx`, `workspace/page.tsx`, `discover/page.tsx`), unified notification preferences, and persona-tailored onboarding |
| **CI/CD, PG Runtime & Backup/Restore** | **VERIFIED** (`5ee0a82`) | **PARTIALLY VERIFIED**: Live PG16+Redis CI execution of `pg-runtime.pg.spec.ts` and OpenAPI contract drift check |
| **Unified AI Telemetry & Legal/Docs** | **VERIFIED** (`24806e8`) | **NOT IMPLEMENTED**: Automated OpenAPI SDK/export, workspace document versioning, community moderation/appeals, and scheduled data-freshness reconciliation |

---

## 2. Workstream-by-Workstream Findings (1–15)

### Workstream 1 — Platform Architecture & Product Extensibility
- **Status**: **PARTIALLY VERIFIED**
- **Findings**: NestJS modular monolith (`25` domain modules under `server/src/modules/`) is clean and appropriately sized; **MISCONFIGURED** route prefix inconsistency (`['projects', 'api/projects', 'api/v1/projects']` vs `['api/v1/ai']` vs `['api/notifications', 'api/v1/notifications']`); **NOT IMPLEMENTED** typed OpenAPI export script or tenant-scoped feature flag service.
- **Target Architecture**: Keep the modular monolith; standardize all new/updated controllers on `/api/v1/*` with legacy aliases deprecated; add a lightweight PostgreSQL/env-backed `FeatureFlagService` and `npm run openapi:export`.

### Workstream 2 — Notion-Inspired Collaboration Engineering
- **Status**: **PARTIALLY VERIFIED**
- **Findings**: `GroupProject` (`group_projects`) has `@VersionColumn` (`version`), invitations (`accept`/`decline`), CRediT role updates, `ProjectActivityLog`, and `WorkspaceComment` (**VERIFIED**). However:
  - **NOT IMPLEMENTED**: Multi-document workspace model (`workspace_documents` + `workspace_document_revisions`) with optimistic concurrency (`expectedVersion` -> `409 Conflict`), autosave draft recovery, `@mention` parsing + notifications, and atomic **workspace ownership transfer** (`POST /api/v1/projects/:id/transfer-ownership`).
  - **FAILED (Real-Time Revocation)**: `ProjectsService.removeMember` does not notify `ChatGateway` to evict an active WebSocket connection from `project:<id>`.
  - **Decision on CRDTs**: **NOT JUSTIFIED**. Concurrent multi-cursor CRDT/OT engines add high complexity for academic proposal drafting; **optimistic concurrency (`version` + section locking via existing `ChatGateway.lockSection`)** is sufficient at ₹0.

### Workstream 3 — GitHub-Inspired Community & Contribution Ecosystem
- **Status**: **PARTIALLY VERIFIED**
- **Findings**: `CommunityController` supports posts, comments, and reactions; `ContributionsController` supports evidence-based contributions & CRediT roles (**VERIFIED**).
  - **NOT IMPLEMENTED**: Abuse/dispute reporting (`POST /api/v1/community/reports`), moderator quarantine (`status = 'UNDER_REVIEW' | 'HIDDEN'`), appeal resolution, metadata correction proposals on opportunities/papers, and clear UI/API separation between **self-claimed** vs **ORCID/institutional-verified** profile claims.

### Workstream 4 — Research-Grade AI Engineering
- **Status**: **VERIFIED (Core Safety)** / **PARTIALLY VERIFIED (Quality Depth)**
- **Findings**: `AiPromptRegistry` delimiter escaping, `CitationVerifierService` strict `[src:]` verification, `DocumentRetrievalService` ACL-first `plainto_tsquery` + `pgvector` RRF, DB-enforced AI consent, and `AiObservabilityService` unified telemetry are **VERIFIED**.
  - **PARTIALLY VERIFIED**: `UploadService` PDF ingestion currently reads raw UTF-8 text (`file.buffer.toString('utf8')`), which misses compressed PDF streams; golden dataset (`ai-evaluation.harness.spec.ts`) has `10` cases — expand to `25+` multi-hop & cross-tenant cases with explicit abstention/citation thresholds.

### Workstream 5 — Research Data Intelligence & Information Quality
- **Status**: **PARTIALLY VERIFIED**
- **Findings**: `IngestionService` wires BullMQ worker for `grants_gov`, `openalex`, `arxiv`, `crossref`, `doaj` (**VERIFIED**).
  - **NOT IMPLEMENTED**: Scheduled recurring sync, canonical DOI/Grant-ID normalization & deduplication (`external_id` / `doi` unique index), source provenance confidence & staleness timestamps, and upstream retraction/closure reconciliation.

### Workstream 6 — Search & Discovery Platform
- **Status**: **VERIFIED**
- **Findings**: PostgreSQL `tsvector` + `plainto_tsquery` + `pgvector` HNSW RRF (`HybridSearchService`, `DocumentRetrievalService`) is **VERIFIED** and sufficient at Cambium's scale (**NOT JUSTIFIED**: Elasticsearch/Algolia).
  - **NOT IMPLEMENTED**: Saved searches (`saved_searches` table) with alert digests and deleted/archived record exclusion checks in `HybridSearchService`.

### Workstream 7 — Enterprise Administration & Institutional Governance
- **Status**: **PARTIALLY VERIFIED**
- **Findings**: `InstitutionService`, `ExecutionComplianceService`, `FundingService`, and `ProposalsService` enforce tenant isolation (`assertTenantRecordAccess`, **VERIFIED** in Workstream B).
  - **NOT IMPLEMENTED**: Verified institutional domain-claim flow (DNS TXT or institutional email OTP verification), bulk member offboarding cascade (revoking workspace memberships, sessions, and API tokens), and admin-scoped audit export.

### Workstream 8 — Platform Reliability & Resilience
- **Status**: **VERIFIED (Core)** / **PARTIALLY VERIFIED (Ops Drills)**
- **Findings**: `RedlockService`, `CircuitBreakerService`, `OutboxRelayService`, `GracefulDegradationInterceptor`, and FK-ordered `backup-db.mjs` / fail-fast `restore-db.mjs` are **VERIFIED**.
  - **NOT VERIFIED**: Automated CI execution of backup -> restore -> `pg-runtime.pg.spec.ts` round-trip drill.

### Workstream 9 — Product Experience & Human-Centred Engineering
- **Status**: **PARTIALLY VERIFIED**
- **Findings**: Mobile RBAC, `prefers-reduced-motion`, and real API wiring on key pages are **VERIFIED**.
  - **NOT IMPLEMENTED**: Role-tailored onboarding (`Researcher` vs `PI` vs `Institution Admin`), unified notification preferences (`inApp`, `emailDigest`, `mentions`), and decomposition of remaining oversized frontend pages (`page.tsx`, `workspace/page.tsx`, `discover/page.tsx`).

### Workstream 10 — Integrations & Platform Ecosystem
- **Status**: **PARTIALLY VERIFIED**
- **Findings**: OpenAlex, Europe PMC, Crossref, arXiv, DOAJ, Grants.gov, ORCID, Google OAuth, GitHub OAuth, and SAML 2.0 are present (**VERIFIED**).
  - **Decision**: **NOT JUSTIFIED** to add paid cloud storage, Stripe webhooks, or Zotero/Mendeley OAuth sync until core collaboration and data-freshness workflows stabilize.

### Workstream 11 — Auditability, Trust & Platform Governance
- **Status**: **VERIFIED**
- **Findings**: Advisory-locked SHA-256 hash chain (`AuditInterceptor`), HMAC-signed proof export (`AuditService`), DPDP transactional export/erasure (`PrivacyService`), and `PI` global audit removal are **VERIFIED**.
  - **Remaining**: Surface moderation/report audit events and ownership-transfer events into `AuditInterceptor` / `AuditService`.

### Workstream 12 — Quality, Release & Developer Ecosystem
- **Status**: **PARTIALLY VERIFIED**
- **Findings**: `.github/ISSUE_TEMPLATE/`, `PULL_REQUEST_TEMPLATE.md`, `bruno/` (38 requests), and CI gates are **VERIFIED**.
  - **NOT IMPLEMENTED**: `openapi:export` script generating `docs/api/openapi.json` and `CONTRIBUTING.md` onboarding guide with seeded fixture walkthrough.

### Workstream 13 — Cost, Complexity & Operational Feasibility (₹0 Register)
| Capability | Classification | Cost |
| :--- | :--- | :--- |
| Workspace documents, revisions & ownership transfer (PG16) | **FREE WITH EXISTING INFRASTRUCTURE** | ₹0 |
| Active WebSocket room eviction on member removal (Socket.io + Redis) | **FREE WITH EXISTING INFRASTRUCTURE** | ₹0 |
| Community moderation reports & quarantine workflow (PG16) | **FREE WITH EXISTING INFRASTRUCTURE** | ₹0 |
| DOI/Grant deduplication, staleness & saved searches (PG16 + BullMQ) | **FREE WITH EXISTING INFRASTRUCTURE** | ₹0 |
| Institutional domain verification & offboarding cascade | **FREE WITH EXISTING INFRASTRUCTURE** | ₹0 |
| OpenAPI export & CI backup/restore round-trip test | **FREE WITH EXISTING INFRASTRUCTURE** | ₹0 |
| CRDT multi-cursor engine / Elasticsearch / Kafka / Paid Stripe | **NOT JUSTIFIED / REQUIRES PAID SERVICE** | Out of scope |

### Workstream 14 — Cross-Domain System Failure Matrix (Key Scenarios)
1. **Member removed while WebSocket session active**: Fixed by emitting `workspace_access_revoked` from `ProjectsService.removeMember` to `ChatGateway` (`socket.leave('project:' + projectId)` + `socket.disconnect` if needed).
2. **Workspace owner account deleted without transfer**: Fixed by requiring `transferOwnership` before owner erasure OR auto-promoting longest-tenured `CO_PI`/`ADMIN` collaborator, else archiving workspace.
3. **Concurrent document edits**: Prevented by `expectedVersion` optimistic concurrency check returning `409 Conflict` with latest server revision for merge/diff recovery.
4. **Disputed/malicious community post**: Fixed by `POST /community/reports` moving item to `UNDER_REVIEW` / hiding when threshold reached until moderator resolution.
5. **Permission revoked after notification created**: `NotificationsService` verifies resource access or renders a safe generic notice without leaking private titles.
6. **Duplicate ingestion / stale upstream opportunity**: Fixed by canonical `doi` / `external_id` upsert + `last_verified_at` staleness decay.

### Workstream 15 — Product Scope Decisions (What NOT to Build)
- **DO NOT BUILD**: Microservices, Kubernetes, Kafka, Elasticsearch, real-time CRDTs/OT, paid Stripe billing, or unmeasured multi-agent swarms.
- **BUILD NEXT (Ordered by Dependency & Risk)**: Wave 1 (Platform Contracts & Tenant Governance) -> Wave 2 (Data Provenance, Deduplication & Saved Search) -> Wave 3 (AI Evaluation Depth & PDF Extraction) -> Wave 4 (Workspace Documents, Versioning & Live Revocation) -> Wave 5 (Community Moderation, Corrections & Trust) -> Wave 6 (Product Onboarding, Notifications & DevEx).

---

## 3. Execution Dependency Graph

```mermaid
flowchart LR
  W1["Wave 1: Platform Contracts,<br/>Tenant Offboarding & Feature Flags"] --> W2["Wave 2: Data Provenance,<br/>DOI Dedup & Saved Searches"]
  W1 --> W4["Wave 4: Workspace Docs,<br/>Versioning & Live WS Revocation"]
  W2 --> W3["Wave 3: AI Eval Expansion<br/>& PDF Text Extraction"]
  W4 --> W5["Wave 5: Community Reports,<br/>Moderation & Trust Signals"]
  W3 --> W6["Wave 6: Onboarding, Notification<br/>Prefs & OpenAPI DevEx"]
  W5 --> W6
```

---

## 4. Final Report Answers & Definition of Done

- **What is already implemented**: Auth + SAML XML-DSig, RBAC + tenant IDOR guards, durable PG uploads, ACL-first FTS+pgvector RAG, citation verification, DB consent + DPDP export/erasure, audit hash chain, CI/CD + backup/restore hardening.
- **What is missing**: Multi-document workspace revisions + ownership transfer, live WebSocket eviction on member removal, community moderation/appeals, canonical DOI/grant deduplication + staleness checks, institutional domain verification + offboarding cascade, notification preferences, and OpenAPI export.
- **Definition of Done (₹0)**: Every wave passes `npm --prefix server run lint && npm --prefix server run build && npm --prefix server run test`, `npm --prefix client run lint && npx tsc --noEmit`, and `npm run test:jest -- --no-cache` with zero skipped security assertions.
