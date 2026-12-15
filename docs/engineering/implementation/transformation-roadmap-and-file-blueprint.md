# Cambium Research — Staged Transformation Roadmap, Dependency Graph & File-Level Blueprint

> **Governance:** Execute **strictly in dependency order** (Workstream A -> B -> C -> D -> E -> F -> G -> H). Zero code edits are performed by this planning pass; apply each workstream incrementally with automated regression verification before advancing.

---

## 1. Execution Dependency Graph

```mermaid
flowchart TD
  WS_A["Workstream A: Critical Safety, Auth, DB Drift & Live Deploy Parity<br/>(P0 Auth Takeover, passwordHash Leak, 008 Schema/RLS Fix, Render Parity)"]
  WS_B["Workstream B: Authorization, Tenant Isolation & Idempotency<br/>(P0 IDOR/BOLA Fixes, Uniform PolicyGuard, Serialized Audit Chain, Redis State)"]
  WS_C["Workstream C: File Persistence, AI/RAG Pipeline & Privacy Governance<br/>(Upload PG Entity, Chunking Wiring, FTS Query, Prompt Escape, AI Consent)"]
  WS_D["Workstream D: Core Product Journeys & Honest UI Wiring<br/>(Wire Opportunities, Bookmarks, Community, Audit, Billing, Privacy, Status)"]
  WS_E["Workstream E: Architecture Refactoring & Dead Code Consolidation<br/>(Split God Services/Pages, Remove 10 Unused Landing Components, Unify Nav/Gating)"]
  WS_F["Workstream F: Test Strategy, PG/Redis Integration & CI/CD Hardening<br/>(Real PG16+Redis Tests, Server Lint, next start E2E, Fix backup/restore)"]
  WS_G["Workstream G: Observability, Legal Hygiene & Developer Experience<br/>(Unified ai_telemetry_events, Error Boundaries, Clean Legal Notice, Docs Sync)"]

  WS_A --> WS_B
  WS_A --> WS_C
  WS_B --> WS_C
  WS_B --> WS_D
  WS_C --> WS_D
  WS_D --> WS_E
  WS_A --> WS_F
  WS_B --> WS_F
  WS_F --> WS_G
  WS_E --> WS_G
```

---

## 2. Workstreams A–H Detailed Execution Plan (Cost: ₹0)

### Workstream A — Critical Safety, Identity & Database Drift Stabilization (`P0`)
- **Objectives**: Eliminate `passwordHash` leakage, unauthenticated ORCID/SAML account takeovers, `tokenVersion` mismatches, live Render deployment/schema skew, and Entity-vs-SQL drift.
- **Prerequisites**: Read-only audit verified; database backup verified before any staging/prod schema step.
- **Exact Files**:
  - `server/src/modules/users/entities/user.entity.ts` (`passwordHash` `{ select: false }`)
  - `server/src/modules/auth/auth.service.ts` (`getMe` safe DTO projection; pass `tokenVersion` & check `status` in `register`, `googleLogin`, `orcidLogin`, `refreshSession`; replace unverified `orcidLogin` lookup with real OAuth2 `code` exchange or cleanly disable unverified ORCID sign-in behind config flag; add `AbortSignal.timeout` + case-insensitive email match in `githubLogin`; delete `otp_fallback` key after `verifyOtp`)
  - `server/src/modules/auth/saml/saml.controller.ts` & `saml.service.ts` (reject forged SAML unless real XML-DSig library verifies `SAML_IDP_CERT`; map to real PostgreSQL `User` + canonical `UserRole`; set `jti` + `tokenVersion` + `cambium_access_token` cookie; return unified `{ success, token, user }`)
  - `server/src/modules/users/entities/research-interest.entity.ts`, `server/src/modules/community/entities/{comment,post-reaction}.entity.ts`, `server/src/modules/projects/entities/project-member.entity.ts`, `server/src/database/migrations/008_schema_parity_uploads_and_constraints.sql` (new)
  - `server/src/database/database-diagnostic.service.ts` (remove runtime DDL creating `post_comments`/`subscriptions`/`invoices`; fix index names `idx_opps_embedding_hnsw`/`idx_opps_fts`; query real `pg_class` cardinality)
  - `server/src/main.ts` & `server/src/app.controller.ts` (verify required tables/columns in `/health/readiness`; abort prod startup if migration checksum/execution fails)
- **Owner**: Security & Identity Lead + Database Architect | **Effort**: Medium | **Risk**: High (requires coordinated frontend/backend deploy on auth cookie/token shapes)
- **Acceptance Criteria**:
  1. `GET /auth/me`, `/opportunities`, `/community/feed`, and `/projects` contain zero `passwordHash` keys in responses.
  2. Unsigned/forged ORCID iD or SAML XML payloads return `401 Unauthorized`.
  3. Schema-applied PG16 + `migrations/001..008` passes all entity queries with `DB_SYNCHRONIZE=false` and zero runtime DDL.
  4. `/health/readiness` validates live migration parity (`schema_migrations` matches repo files) before Render accepts traffic.
- **Rollback Strategy**: Keep additive SQL columns (`008` avoids destructive drops in initial rollout); revert commit on branch cleanly if smoke tests fail.

### Workstream B — Canonical RBAC, Cross-Tenant Isolation, Locking & Audit Integrity (`P0`/`P1`)
- **Objectives**: Close all cross-org/workspace BOLA/IDOR holes, enforce uniform `PolicyGuard`, serialize the audit SHA-256 chain, enable Redis-backed rate limits/revocation, and enforce idempotency.
- **Prerequisites**: Workstream A (`user.entity.ts`, schema parity).
- **Exact Files**:
  - `server/src/modules/institution/{execution-compliance,funding,proposals,institution}.service.ts` (require workspace membership + `organizationId` scoping on `listMilestones` even when `?projectId=` is set, `createMilestone`, `createRisk`, `listRisks`, `reviewComplianceProtocol`, `updateFinancialState`, `listExpenses`, `settleExpense`, `listProposals` for `ExternalReviewer`, `recordReviewDecision` cross-org + self-review guard, `getCommandCentreOverview`, `createDepartment`)
  - `server/src/modules/auth/authorization-policy.service.ts` (fail **closed** `503`/`401` on DB error in `verifyActiveSessionState`)
  - `server/src/modules/opportunities/opportunities.controller.ts` (`@RequirePermission(OPPORTUNITY_MANAGE)` on `POST /` & `POST /bulk`, strict `BulkCreateOpportunityDto`)
  - `server/src/modules/audit/audit.controller.ts` & `audit.service.ts` (remove `UserRole.PI` from global `GET /api/audit`; remove synthetic `FALLBACK_AUDIT_EVENTS`; verify payload SHA-256 recomputation in `verifyLedgerIntegrity()`; use `AUDIT_HMAC_SECRET` in `exportSignedProof()`)
  - `server/src/modules/contributions/contributions.controller.ts` & `contributions.service.ts` (require `JwtAuthGuard` on `GET`s; remove GET-triggered seeding and hardcoded `420`/`11` metrics)
  - `server/src/modules/chat/chat.gateway.ts` & `server/src/common/adapters/redis-io.adapter.ts` (enforce `verifyActiveSessionState` + `expiresAt` in WS; drop arbitrary non-colon room bypass; enforce CORS allowlist)
  - `server/src/common/interceptors/{audit,idempotency}.interceptor.ts`, `server/src/modules/network/network-rate-limiter.guard.ts`, `server/src/modules/projects/projects.service.ts`, `server/src/modules/connections/connections.service.ts`, `server/src/modules/community/community.service.ts`
- **Owner**: Principal Backend Engineer + Security Lead | **Effort**: High | **Risk**: Medium
- **Acceptance Criteria**: Zero cross-org/non-member IDOR bypasses pass in multi-actor Vitest suite; concurrent mutations never fork `AuditLog.currentHash`; rate-limiting runs post-auth or via Redis; `@Idempotent()` guards all billing/funding/proposal/erasure writes.
- **Rollback Strategy**: Feature-isolate non-breaking query scoping commits; revert individual controller/service commits safely if an authorized caller hits an overly strict check.

### Workstream C — Durable Upload Persistence, AI/RAG Grounding & Privacy Completeness (`P1`)
- **Objectives**: Replace in-memory `UploadService.metadataStore` with PostgreSQL persistence, fix `AssistantController` `403`/`400` failures and lexical `ILIKE` search, wire chunking, harden prompt delimiters & citation verification, and close AI/DPDP consent gaps.
- **Prerequisites**: Workstream A & B.
- **Exact Files**:
  - `server/src/modules/upload/entities/upload-artifact.entity.ts` (new, mapped in `008`), `upload.service.ts`, `upload.controller.ts`, `ocr/pdf-ocr.worker.ts` (persist metadata in PG, allow workspace collaborator reads, remove mock OCR fallback string on read failure, trigger `DocumentParserService.ingestDocumentChunks` asynchronously/transactionally)
  - `server/src/modules/auth/guards/subscription.guard.ts`, `server/src/modules/assistant/{assistant.controller,assistant.service}.ts`, `dto/assistant-chat.dto.ts` (resolve tier cleanly from PG `Subscription` repo instead of missing JWT claim; add `artifactId` & `allowExternalAi` to DTO; replace fake word-replay `setTimeout(20)` with true streaming or explicit non-streaming contract)
  - `server/src/modules/ai/{document-retrieval.service,ai-prompt-registry,citation-verifier.service,gemini-provider.service,gemini-embedding.service}.ts` & `server/src/modules/opportunities/hybrid-search.service.ts` (switch lexical search to `plainto_tsquery` against GIN index, escape `</untrusted_source_data>`, stop returning all sources when LLM emits zero `[src:]` tags, move API key to `x-goog-api-key` header)
  - `server/src/modules/ai/ai-autocomplete.controller.ts` & `server/src/modules/analytics/analytics.controller.ts` (enforce DB `PrivacyService.hasAiProcessingConsent` / `optionalAnalyticsConsent` + broader PII redaction)
  - `server/src/modules/privacy/privacy.service.ts` (transactional export & erasure including `upload_artifacts`, `ai_conversations`, `ai_messages`, `document_chunks`, `notifications`, `connections`, `contributions`, `chat_messages`)
- **Owner**: AI/ML Lead + Backend/DB Engineers | **Effort**: High | **Risk**: Medium
- **Acceptance Criteria**: Server restarts preserve all uploaded artifacts; `/api/v1/assistant/chat` succeeds for entitled users with `200` and real `document_chunks` RAG results; `/ai/autocomplete` rejects/degrades cleanly when `aiProcessingConsent === false`; prompt injection tags cannot escape delimiter.
- **Rollback Strategy**: Keep existing deterministic RAG fallback gated transparently when `GEMINI_API_KEY` or `pgvector` is absent, clearly tagged as non-LLM fallback.

### Workstream D — Frontend Routing, State Hygiene & Real End-to-End Product Wiring (`P1`/`P2`)
- **Objectives**: Align Next.js Edge middleware + layouts + mobile RBAC, fix logout/account-switch leakage, and replace mocked/local-only product workflows with real API persistence (or transparent unavailability).
- **Prerequisites**: Workstream B & C.
- **Exact Files**:
  - `client/middleware.ts`, `client/components/MobileNavigation.tsx`, `client/app/welcome/page.tsx`, `client/app/auth/page.tsx`, `client/app/bookmarks/page.tsx`, `client/app/reader/page.tsx`, `client/app/(protected)/{observability,changelog,help}/page.tsx` (sync protected route sets; apply `filterNavItemsByRole` in `MobileNavigation`; align `/bookmarks` & `/reader` inside `(protected)` or redirect cleanly)
  - `client/lib/store/{useAuthStore,useSubscriptionStore}.ts`, `client/lib/auth-redirect.ts`, `client/lib/hooks/useSocket.ts`, `client/lib/api.ts`, `client/lib/http-client.ts` (clear all `cambium_*` storage keys, reset `useSubscriptionStore`, purge `QueryClient`, and disconnect `globalSocket` on `logout` & `setAuth`; pass `idempotencyKey` on billing/privacy/opportunity/auth writes; remove silent `420`/`11` fallback in `getContributionSummary`; resolve API base dynamically on client)
  - `client/app/(protected)/opportunities/page.tsx` (render live `serverOpps` instead of discarding query result; wire `handleSave` to `toggleBookmark` API)
  - `client/app/(protected)/{community,audit,billing,settings,intelligence,agent-reader,grants,compliance,workspace,workspace/upload,messages,peer-review,data-management,portfolio,profile,help}/page.tsx`, `client/app/{contact,status,403,429}/page.tsx`, `client/app/(auth)/{sign-up,reset-password}/page.tsx` (remove `window.confirm`, wire real APIs for `community/feed`, `audit`, `billing`, `privacy`, `intelligence -> /assistant/chat`, `status -> /health`; fix `reset-password` missing-token guard; replace `"Imthiyas"`/`"Stanford"` hardcoded text & silent `setTimeout` stubs; add `document.write` replacement with React print view)
- **Owner**: Staff Frontend Engineer + Product/UX Lead | **Effort**: High | **Risk**: Medium
- **Acceptance Criteria**: Zero mocked data presented as persisted DB state; reloading (`F5`) preserves bookmarks, community posts, workspace edits, and privacy/billing state; switching accounts in the same browser leaks zero prior data; zero `window.confirm` calls.
- **Rollback Strategy**: Incremental per-route commits so any regression isolates to one page without blocking auth or core navigation.

### Workstream E — Monolith Decomposition, Bundle Performance & Accessibility Polish (`P2`/`P3`)
- **Objectives**: Reduce technical debt in 22 oversized frontend files (`>800` lines) and 3 god backend services, delete dead code, fix mobile overflow, and eliminate unguarded motion loops.
- **Prerequisites**: Workstream D.
- **Exact Files**:
  - Remove dead landing components verified unused (`0` refs): `client/components/landing/{BottomCta,FeaturesSection1,FeaturesSection2,FeaturesSection3,FeatureZigZag,HeroSection,LandingNav,LifecycleStepper,ProblemSolutionSection,TargetAudienceSection}.tsx` and orphan `loading.tsx` files in `client/app/{dashboard,changelog}/loading.tsx`.
  - Split `client/app/page.tsx` (`4,169` lines), `workspace/page.tsx` (`3,451`), `discover/page.tsx` (`2,282`), `settings/page.tsx` (`2,027`), `opportunities/page.tsx` (`2,022`), plus `AuthService`/`ProjectsService`/`AssistantService` into focused sub-modules.
  - Replace `<img>` with `next/image` on key raster surfaces (or remove unused `Image` import in `cold-start-splash.tsx`), replace `GlobalSidebar.tsx:463` `innerText` DOM mutation with React state fallback, fix mobile tables/layouts in `billing/page.tsx:681,698` & `messages/page.tsx`, respect `prefers-reduced-motion` in `error.tsx` & `not-found.tsx` canvas loops, wire `error.tsx` to `reportClientError`.
- **Owner**: Senior Frontend & Accessibility Engineers | **Effort**: Medium | **Risk**: Low

### Workstream F — Real Runtime Testing, CI/CD Gates & Backup/Restore Integrity (`P1`/`P2`)
- **Objectives**: Replace test blind spots with real PG16+pgvector & Redis integration tests, enforce server linting, run Playwright against production `next start`, fix backup/restore scripts, and secure `docker-compose.yml`.
- **Prerequisites**: Workstreams A & B (and iteratively across C–D).
- **Exact Files**:
  - `.github/workflows/{ci,release-verify}.yml` (add `server` lint job, add Redis service to `e2e-verification`, start `client` via `next start` instead of `next dev`, default `release-verify` health check to `require_api: true`)
  - `server/package.json` (add `lint` script using ESLint)
  - `server/src/**/*.pg.spec.ts` (new Vitest DB/Redis integration tests gated cleanly when `DATABASE_URL`/`REDIS_URL` present in CI: FTS `tsvector`, concurrent audit hash chain, non-superuser RLS isolation, `001..008` parity check)
  - `tests/e2e/helpers/auth-session.ts` (fail loudly if `E2E_STRICT_API=1` in CI instead of silent `ci_client_only` JWT forgery)
  - `scripts/{backup-db,restore-db}.mjs`, `scripts/{backup,restore}-db.{sh,ps1}`, `scripts/verify-db.mjs`, `server/scripts/test-query.js`, `docker-compose.yml` (remove hardcoded `'2Live&letLive'`; use topological FK order & proper PG `TEXT[]` escaping or `pg_dump --format=custom`; fail loudly when `pg_dump`/`psql` missing; split SQL statements safely & fail-fast on restore; add `JWT_REFRESH_SECRET` in `docker-compose.yml`; clean tracked binary backup from `backups/` if unintended)
- **Owner**: QA Lead + SRE / DevOps Engineer | **Effort**: Medium | **Risk**: Low

### Workstream G — Observability, Legal Completion & Documentation Sync (`P2`/`P3`)
- **Objectives**: Connect telemetry tables cleanly, adopt `StructuredLoggerService`, wire live provider env vars (`OPENALEX_POLITE_EMAIL`, `AUDIT_HMAC_SECRET`), remove legal placeholders/contradictions, and synchronize stale docs.
- **Prerequisites**: Workstreams C & F.
- **Exact Files**:
  - `server/src/modules/analytics/` & `assistant.service.ts` (emit unified `ai_telemetry_events` records so `/observability` shows real AI latency/tokens/errors; remove unused ghost references or document future OTLP/Sentry hooks)
  - `server/src/modules/ingestion/crawlers/openalex.crawler.ts`, `client/lib/scholarly-api.ts`, `server/src/modules/email/email.service.ts` (consume `OPENALEX_POLITE_EMAIL` & `FRONTEND_URL` dynamically instead of `localhost:3000` / hardcoded emails)
  - `client/components/legal/{LegalViewer,PrivacyContent,TermsContent,DisclaimerContent}.tsx` (replace `DD Month YYYY`, `[OPERATOR_LEGAL_ENTITY_NAME]`, and conflicting MIT Cambridge entity with verified operator metadata or clearly marked deployment config; requires human/legal sign-off)
  - `AGENTS.md`, `README.md`, `docker-compose.yml`, `nginx/conf.d/cambium.conf` (update version labels cleanly to **Next.js 16.4.6 / NestJS 12.0.1** and current test counts)
- **Owner**: SRE + Legal/Privacy + Docs Lead | **Effort**: Small–Medium | **Risk**: Low

### Workstream H — Future / Optional Scale Enhancements (`P4` — Out of Zero-Cost Scope)
- Real Stripe webhook + checkout billing (`STRIPE_SECRET_KEY`), managed OTLP APM / Sentry SaaS, dedicated object storage (S3/R2/Supabase Storage) replacing Render ephemeral disk for uploads, and production university SAML IdP federation.

---

## 3. Master File-Level Change & Consolidation Register

| Action | Exact Existing Path (or New Path) | Issue Addressed | Target Change | Tests & Deploy Impact |
| :--- | :--- | :--- | :--- | :--- |
| **MODIFY** | `server/src/modules/users/entities/user.entity.ts` | `passwordHash` leaks publicly | Add `{ select: false }` on `passwordHash` | Vitest + JSON response checks |
| **MODIFY** | `server/src/modules/auth/auth.service.ts` | ORCID takeover, `tokenVersion`/status gaps, `getMe` leak, GitHub timeout, OTP fallback reuse | Require OAuth proof for ORCID; pass `tokenVersion` + check `status` everywhere; add fetch timeouts; delete Redis OTP on verify | `auth.service.spec.ts` + live Render deploy |
| **MODIFY** | `server/src/modules/auth/saml/{saml.controller,saml.service}.ts` | No XML-DSig verify, `usr-sso` non-UUID, invalid roles | Enforce crypto XML-DSig + real `User` lookup/provisioning + `jti` + canonical `UserRole` | `adversarial-security.spec.ts` |
| **NEW** | `server/src/database/migrations/008_schema_parity_uploads_and_constraints.sql` | Drift (`comments`, `reaction_type`, `"createdAt"`, `"creditRole"`), missing `subscriptions`/`invoices`/`upload_artifacts`, incomplete RLS | Normalize columns/tables, add `upload_artifacts`, missing FKs/checks, unify `app.current_user_id/org_id` RLS policies across all 50 tables | CI `migrate:up` x2 + non-superuser PG test |
| **MODIFY** | `server/src/modules/users/entities/research-interest.entity.ts`, `community/entities/{comment,post-reaction}.entity.ts`, `projects/entities/project-member.entity.ts` | Column/table drift vs SQL | Align entity column/table decorators (`created_at`, `comments`, `reaction_type`, `credit_role`) | Clean PG16 `DB_SYNCHRONIZE=false` boot test |
| **MODIFY** | `server/src/database/database-diagnostic.service.ts` | Competing runtime DDL & hardcoded cardinality | Remove runtime `CREATE TABLE` DDL; fix `idx_opps_*` names; query real row stats | `database-diagnostic.service.spec.ts` |
| **MODIFY** | `server/src/modules/institution/{execution-compliance,funding,proposals,institution}.service.ts` | Cross-tenant & `?projectId=` BOLA/IDOR leaks | Enforce `assertTenantAndWorkspaceAccess` on all mutations & filtered reads | Cross-org IDOR Vitest suite |
| **MODIFY** | `server/src/modules/auth/authorization-policy.service.ts` | Fail-open `verifyActiveSessionState` | Throw `503`/`401` on DB read failure | `authorization-policy.spec.ts` |
| **MODIFY** | `server/src/modules/audit/{audit.controller,audit.service}.ts`, `common/interceptors/audit.interceptor.ts` | `PI` global access, synthetic fallback, unserialized hash chain | Remove `PI`; serialize hash append in PG advisory lock tx; verify payload hashes + HMAC | Concurrency `audit.service.spec.ts` |
| **MODIFY** | `server/src/modules/upload/{upload.controller,upload.service}.ts`, **NEW** `entities/upload-artifact.entity.ts` | Volatile `Map` metadata, missing workspace ACL, fake OCR text | Persist metadata in PG; enforce workspace ACL; return 404/error when binary missing | Upload restart-resilience test |
| **MODIFY** | `server/src/modules/assistant/{assistant.controller,assistant.service,dto/assistant-chat.dto}.ts`, `auth/guards/subscription.guard.ts` | `403` for all JWT users; `400` on `artifactId`/`allowExternalAi` | Resolve subscription from PG repo; expand DTO; align telemetry write to `ai_telemetry_events` | `assistant.service.spec.ts` + HTTP contract test |
| **MODIFY** | `server/src/modules/ai/{document-retrieval.service,ai-prompt-registry,citation-verifier.service,gemini-provider.service,gemini-embedding.service,ai-autocomplete.controller}.ts` | `ILIKE` bug, tag breakout, unverified citations, `?key=` URL, skipped AI consent | Use `plainto_tsquery` FTS, escape `</untrusted_source_data>`, require explicit `[src:]`, `x-goog-api-key`, check DB consent | `ai-evaluation.harness.spec.ts` + PG test |
| **MODIFY** | `client/middleware.ts`, `client/components/MobileNavigation.tsx`, `client/lib/store/useAuthStore.ts`, `client/lib/{api,http-client,auth-redirect}.ts` | Gating gaps, mobile RBAC bypass, 30+ stale `localStorage` keys, silent mocks | Sync route allowlist; filter mobile nav by role; wipe all `cambium_*` + `QueryClient` + socket on auth change | Jest `19` + Playwright `12-rbac` |
| **MODIFY** | `client/app/(protected)/{opportunities,bookmarks,community,audit,billing,settings,intelligence,agent-reader,grants,compliance,workspace,workspace/upload,messages}/page.tsx`, `client/app/{welcome,status,403,429}/page.tsx` | Unused live queries, `localStorage`-only flows, hardcoded UI/mocks, `window.confirm` | Bind real API responses/mutations cleanly; replace hardcoded fallbacks with honest empty/unavailable states; replace `window.confirm` | Playwright E2E persistence specs |
| **DELETE** | `client/components/landing/{BottomCta,FeaturesSection1,FeaturesSection2,FeaturesSection3,FeatureZigZag,HeroSection,LandingNav,LifecycleStepper,ProblemSolutionSection,TargetAudienceSection}.tsx`, `client/app/{dashboard,changelog}/loading.tsx` | Dead duplicate components (`0` refs) & orphan loaders | Verify `0` references via TypeScript/grep and remove cleanly | `tsc --noEmit` + Jest suite |
| **MODIFY** | `.github/workflows/{ci,release-verify}.yml`, `scripts/{backup-db,restore-db}.mjs`, `scripts/{backup,restore}-db.{sh,ps1}`, `docker-compose.yml` | No server lint, `next dev` E2E, `require_api: false`, non-restorable backup, hardcoded pass, missing `JWT_REFRESH_SECRET` | Add server lint + Redis to E2E + `next start`; strict `require_api`; FK-safe backup/fail-fast restore; fix `docker-compose` | CI verification + DR round-trip test |

---

## 4. Definition of Done & Verification Gates

Every transformation milestone is **DONE** only when ALL gates below pass on clean state (₹0 tools only):
1. **Zero Security Regressions**: `authorization-policy.spec.ts`, `adversarial-security.spec.ts`, and cross-tenant IDOR Vitest suites execute with zero skipped cases and assert `401`/`403` across non-members, cross-org actors, tampered SAML, unauthenticated ORCID, and zero `passwordHash` keys.
2. **Schema & RLS Parity**: Clean PostgreSQL 16 (`schema.sql` + `migrations/001..008`) boots NestJS with `DB_SYNCHRONIZE=false` and passes entity + non-superuser RLS integration tests.
3. **End-to-End Persistence**: Playwright tests against `next start` + real NestJS + PostgreSQL verify sign-in, opportunity bookmarking, community post, workspace invite/upload, and privacy export/erasure persist across reload (`F5`) and clear completely on logout/account switch.
4. **Release Skew Prevention**: `/health/readiness` confirms DB migration parity + Redis state; `release-verify.yml` enforces `require_api=true`; `server` lint, `client` lint/build, `tsc --noEmit`, Jest (`20+` suites), and Vitest (`59+` suites) all exit `0`.
