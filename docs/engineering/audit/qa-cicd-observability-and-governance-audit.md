# Cambium Research — AI, Privacy/Governance, Testing/QA, CI/CD, Observability & Cross-System Failures Audit

> **Audit Mode:** Plan-Only. Based on direct inspection of `server/src/modules/{ai,assistant,privacy,audit,analytics,ingestion}`, `tests/**`, `server/src/**/*.spec.ts`, `.github/workflows/**`, live probes, and legal/DX artifacts.

---

## 1. AI & RAG Engineering Audit

- **Models & Budgets (`ai-model-registry.ts`)**: Standardized on `google-gemini` (`gemini-2.0-flash` / `gemini-1.5-flash` and 768-dim `gemini-embedding-001`) with `~4 chars/token` input truncation (`enforceInputBudget`).
- **Key Placement & Fallback Vector Defect**:
  - `GeminiProviderService` (`L79`) and `GeminiEmbeddingService` (`L62`) transmit `?key=${apiKey}` in the URL query string instead of `x-goog-api-key` headers.
  - `GeminiEmbeddingService.generateDeterministicVector` (`L135-162`) derives vectors from SHA-256 bytes rather than lexical similarity; mixing offline vectors with real `gemini-embedding-001` vectors corrupts cosine distance ranking.
- **Pre-Retrieval ACL vs. Broken Lexical SQL (`document-retrieval.service.ts:122-189`)**:
  - `applyAuthorizationScope()` enforces `(PUBLIC OR owner OR WORKSPACE membership OR ORGANIZATION)` *before* vector `ORDER BY <=> ... LIMIT`.
  - **Defect (`L186-189`, also `hybrid-search.service.ts:257-260`)**: Lexical query uses `content ILIKE '%<entire query>%'` instead of GIN `tsvector`/`plainto_tsquery` (`idx_doc_chunks_fts`), returning 0 matches for natural-language questions (masked by mocked `getMany()` splitting in `ai-evaluation.harness.spec.ts:168-190`).
  - **Defect**: `DocumentParserService.ingestDocumentChunks()` is never invoked at runtime (`document_chunks` stays empty unless manually seeded).
- **Prompt Injection & Citation Fabrication**:
  - `AiPromptRegistry.buildGroundedRagPrompt()` (`ai-prompt-registry.ts:51-80`) does not escape literal `</untrusted_source_data>` inside document chunks or `userContextSnippet`, permitting tag breakout.
  - `CitationVerifierService.verifyCitations()` (`citation-verifier.service.ts:79-89`) attaches *all* retrieved `authorizedSources` as `verifiedCitations` whenever the LLM omits `[src:...]` tags.
  - `AssistantController.streamChat` (`assistant.service.ts:899-927`) awaits the full completion and replays words with `setTimeout(20)` rather than streaming SSE chunks from Gemini.
- **Evaluation Reality**: `ai-evaluation.harness.spec.ts` runs against `10` synthetic cases with `GEMINI_API_KEY` deleted and mocked repositories; real Postgres pgvector retrieval and live LLM grounding faithfulness are **[NOT VERIFIED]**.

---

## 2. Privacy, Governance, Audit Ledger & Legal Readiness

1. **AI Consent & PII Gaps**:
   - `AssistantService.chat()` checks `PrivacyService.hasAiProcessingConsent()` and `UploadService` flags, whereas `AiAutocompleteController` (`ai-autocomplete.controller.ts:58`) forwards up to 2,000 chars of prefix/context to Gemini with **zero consent check and zero PII redaction**.
   - `redactPiiForExternalLlm()` (`assistant.service.ts:35-41`) strips only email, `Bearer`, and `AIza...` keys—leaving phone numbers, ORCIDs, `sk-`/`ghp_`/`re_` keys, and DSNs unredacted.
   - `AnalyticsController.ingestClientEvent()` trusts client header `x-cambium-analytics-consent: granted` rather than reading PostgreSQL `UserPrivacyPreference`.
2. **Incomplete DPDP / GDPR Export & Erasure (`privacy.service.ts:268-403`)**:
   - `exportPersonalData()` omits `ai_conversations`, `ai_messages`, `ai_request_telemetry`, `document_chunks`, `notifications`, `connections`, `contributions`, and `chat_messages`.
   - `executeAccountErasure()` runs non-transactionally and relies on `UploadService` in-memory `Map` (missing uploads persisted before process restart).
3. **Audit Ledger Integrity & Forged Proof (`audit.service.ts`)**:
   - `verifyLedgerIntegrity()` (`L191-210`) validates `previousHash` linkage only—never recomputing `currentHash` over stored row payloads.
   - `exportSignedProof()` (`L236-261`) hardcodes `"Cambium Scholarly Trust & Cryptographic CA (MIT CSAIL ROR: 0428wax08)"` and emits unkeyed SHA-256 (`AUDIT_HMAC_SECRET` env var is unused in code).
4. **Legal UI Contradictions**:
   - `LegalViewer.tsx:302,305` displays literal `DD Month YYYY`.
   - `PrivacyContent.tsx` renders `[OPERATOR_LEGAL_ENTITY_NAME — Pending Deployment Configuration]` and `[GRIEVANCE_OFFICER_EMAIL]`, while `TermsContent.tsx:35-39` claims `"Cambium Research Intelligence Technologies Inc."`, `Cambridge, MA`, and `@cambium.mit.edu`.

---

## 3. QA, Testing & Verification Audit

| Suite | Runner & Count | Runtime Mechanism | Blind Spots |
| :--- | :--- | :--- | :--- |
| **Server Vitest (`server/src/**/*.spec.ts`)** | `59` files | In-memory service logic (`vi.fn()` mocks) + 3 ephemeral Nest HTTP bootstrap tests (`http-contracts`, `day3`, `day5`) with mocked DB/Redis. | **0 tests** connect to live PostgreSQL/pgvector or Redis; masked lexical `ILIKE` SQL bug. |
| **Root Jest (`tests/unit/01..20`)** | `20` files | Pure unit tests (`01..12`, `19`) + static `fs.readFileSync` source-grep checks (`13..18`, `20`). | Source-grep guards verify symbol presence, not end-to-end persistence. |
| **Playwright E2E (`tests/e2e/01..12`)** | `12` specs | Headless Chromium; CI starts NestJS + PG16, while `auth-session.ts` falls back to `ci_client_only` unsigned JWT if backend fails. | Runs `next dev` (`playwright.config.ts:23`) even after `next build`; CI omits Redis (`redis: degraded`). |

---

## 4. CI/CD, Production Skew, Observability & Developer Experience

### 4.1 Verified Live Production Skew (`2026-12-15` Read-Only Probe)
- **Vercel Frontend (`https://cambium-research.vercel.app`)**: Serving `200`, `X-Robots-Tag: index, follow` (synced with recent `main`).
- **Render API (`https://cambium-api-ufj3.onrender.com/health`)**: Returning `200` with **`"gitSha": "643769a34d57"`** (stale behind `af360e2`), **`"redis": "degraded"`**, and **`POST /api/v1/auth/login` returning `500 SRE-SYS-006`** (`"An unexpected internal error occurred. Reference requestId for diagnostics."`).

### 4.2 CI/CD, Observability & DX Gaps
- **CI Missing Server Lint (`ci.yml`)**: `AGENTS.md` §6.3 specifies `npm --prefix server run lint`, yet `server/package.json` has no `lint` script and `ci.yml` never lints `server/src/`.
- **Optional Production Health Gate (`release-verify.yml:17-21`)**: Defaults `require_api: false`, letting `smoke-test.mjs` exit `0` when the live backend is broken or down.
- **Broken `docker-compose.yml`**: Sets `NODE_ENV=production` without `JWT_REFRESH_SECRET`, causing `validateStartupEnvironment()` (`env.validation.ts:42`) to throw on boot; embeds fallback password `'2Live&letLive'`.
- **Disconnected Telemetry**: `AssistantService` writes `ai_request_telemetry`; `AnalyticsController` reads `ai_telemetry_events` (0 writes). `OTEL_EXPORTER_OTLP_ENDPOINT`, `SENTRY_DSN`, `AUDIT_HMAC_SECRET`, and `OPENALEX_POLITE_EMAIL` are ghost env vars with 0 runtime consumers.
- **Documentation Drift**: `AGENTS.md`, `docker-compose.yml`, `nginx/conf.d/cambium.conf`, and `rag-engine.ts` still state `Next.js 15 / NestJS 10` (`82 Jest / 117 Vitest`), whereas actual packages are **Next.js `16.4.6` / NestJS `12.0.1` / Express `5.2.1` / TypeORM `1.1.1`** (`20` Jest / `59` Vitest).

---

## 5. Cross-System Failure Analysis (14 End-to-End Scenarios)

| # | Scenario & Trigger | Affected Components | Root Cause | Impact (User / Security / Data) | Detection, Prevention & Required Test |
| :---: | :--- | :--- | :--- | :--- | :--- |
| **F1** | **Duplicate Workspace Invite / Billing Invoice on Network Timeout Retry** | `PaymentCheckoutModal` / `ProjectsController` -> `IdempotencyInterceptor` -> `BillingService` | `@Idempotent()` never applied; `IdempotencyInterceptor` writes Redis inside unawaited `tap(async)`; `BillingService` generates new `Invoice` every POST. | Duplicate billing records/invoices; client sees timeout then error on retry. | **Prevent**: Require `@Idempotent()` + atomic Redis `NX` lock + awaited completion save. **Test**: Concurrent duplicate POST with same `Idempotency-Key`. |
| **F2** | **Stale Role / Revoked Admin Continues Accessing Platform & WS** | `Admin UI` -> `UsersService` / `PolicyService` -> `JwtAuthGuard` & `ChatGateway` | `ChatGateway.authenticateSocket` skips `verifyActiveSessionState`; `RedisService` blacklisting degrades to in-memory `Map` when Redis is down; `useAuthStore` caches local JWT. | Revoked user retains WS room & cross-replica JWT access up to 15m (or forever across nodes). | **Prevent**: Verify `tokenVersion` & `status` on WS + enforce Redis/DB revocation check on sensitive mutations. **Test**: Revoke user -> verify HTTP & WS `401`. |
| **F3** | **Account Switch / Institution Change Leaks Prior User's Workspace & RAG Cache** | `useAuthStore` -> `localStorage` (`30+` keys) -> `globalSocket` -> `QueryClient` | `logout()` clears only `6` auth keys; `setAuth()` doesn't purge TanStack Query cache or disconnect `globalSocket`. | Next scholar on shared machine sees prior user's `localStorage` workspace, billing store, and live WS events. | **Prevent**: Clear all `cambium_*` keys, reset stores, purge `QueryClient`, and `disconnectSocket()` on `logout()` & `setAuth()`. **Test**: Playwright two-user switch on same browser context. |
| **F4** | **File Upload Succeeds While Server Restarts -> Permanently Orphaned Disk & Broken Download/Erasure** | `UploadController` -> `UploadService.metadataStore` (`Map`) -> `PrivacyService.executeAccountErasure` | Artifact metadata stored only in volatile `Map` (no DB entity/table); `deleteArtifact` swallows unlink error; erasure loops only over `Map`. | Users receive `404` on uploaded artifacts after deploy/restart; GDPR/DPDP erasure leaves orphaned PII files on disk. | **Prevent**: Persist `upload_artifacts` in PostgreSQL (`008` migration + cascade/unlink check). **Test**: Restart module / new service instance -> verify metadata & erasure work. |
| **F5** | **AI Retrieval Executes Over Un-Indexed Corpus or Leaked Prompt Delimiters** | `UploadService` -> `DocumentParserService` -> `DocumentRetrievalService` -> `AiPromptRegistry` | `ingestDocumentChunks` never wired to upload flow; lexical search uses `ILIKE '%entire query%'`; `</untrusted_source_data>` unescaped; `verifyCitations` injects all chunks if no tags emitted. | AI Assistant returns `0` lexical hits or `403`/`400` (`SubscriptionGuard`/DTO mismatch), or echoes manipulated citations. | **Prevent**: Wire chunking job on upload, fix FTS `plainto_tsquery`, escape XML delimiters, return empty citations when ungrounded. **Test**: PG16+pgvector integration test. |
| **F6** | **Frontend-to-Backend Schema & Deploy Skew Crashes All Sign-Ins (`500 SRE-SYS-006`)** | `cambium-research.vercel.app` (`bc1048a+`) -> `cambium-api-ufj3` (`643769a`) -> Render PostgreSQL | Render deployed stale SHA without running `006`/`007` migrations while TypeORM `User` queried `status` & `token_version` columns -> uncaught PG `42703`. *(Observed live `2026-12-15`!)* | Total login/OAuth outage (`500` on `/api/v1/auth/login`). | **Prevent**: Automated migration gate + `/health/readiness` schema parity assertion before serving traffic; `release-verify` `require_api=true`. **Test**: Boot server against `N-1` schema -> assert readiness fails loudly. |
| **F7** | **Migration Passes on Dev `DB_SYNCHRONIZE` Yet Fails on Clean `schema.sql` DB** | `research-interest.entity.ts`, `comment.entity.ts`, `post-reaction.entity.ts`, `project-member.entity.ts` | Entity column/table names (`"createdAt"`, `post_comments`, `type`, `"creditRole"`) contradict `schema.sql` (`created_at`, `comments`, `reaction_type`, `credit_role`), masked at runtime by `DatabaseDiagnosticService` DDL. | Clean `schema.sql` deploy breaks TypeORM entity queries; `post_comments` misses `001` RLS. | **Prevent**: Align entity metadata to SQL names, merge `subscriptions`/`invoices`/`auth_verification_otps` into ordered migrations, remove runtime DDL from `DatabaseDiagnosticService`. **Test**: CI test running TypeORM queries against clean `schema.sql` + migrations (`DB_SYNCHRONIZE=false`). |
| **F8** | **OAuth (ORCID / SAML) Provisions Forged or Permission-Less Identity** | `SignInPage` / `OrcidLoginModal` / `InstitutionSsoPage` -> `AuthService.orcidLogin` / `SamlController` | `orcidLogin` accepts raw ORCID iD with no OAuth proof; SAML skips XML-DSig crypto verification, skips PostgreSQL `User`, emits non-enum `'SCHOLAR'` role & omits `jti`. | Account takeover via ORCID/SAML OR `403`/`401` lockout on every protected/refresh call after SAML login. | **Prevent**: Require real OAuth code exchange for ORCID; implement verified XML-DSig (`xml-crypto` / `@node-saml`) mapped to real `User` UUID + `UserRole`. **Test**: Unsigned/forged assertion -> `401`. |
| **F9** | **Concurrent Audit Mutations Fork Cryptographic SHA-256 Chain** | Concurrent `POST/PUT/DELETE` requests -> `AuditInterceptor.recordAuditReceipt` -> `AuditLog` | Read `latestRecord` + `save(newRecord)` without transaction or lock (`SERIALIZABLE` / advisory lock). | Broken `previousHash` links trigger false `TAMPERED` alerts in `verifyLedgerIntegrity()`. | **Prevent**: Wrap append in serialized DB transaction (`pg_advisory_xact_lock`) & verify payload hashes in `verifyLedgerIntegrity()`. **Test**: `Promise.all` 10 concurrent mutations -> verify chain intact. |
| **F10** | **Cross-Tenant Financial / Compliance / Milestone Mutation via UUID Parameter** | `ExecutionComplianceController`, `FundingController`, `ProposalsController` | `?projectId=` skips ownership filter in `listMilestones`; `createMilestone`/`createRisk`/`reviewComplianceProtocol`/`settleExpense`/`updateFinancialState` lack project membership or `assertTenantRecordAccess`. | Authenticated user in Org A reads/alters Org B's milestones, compliance approvals, funding states, and expenses. | **Prevent**: Centralize `assertTenantAndWorkspaceAccess` on every resource ID and query parameter; add PostgreSQL RLS session GUCs. **Test**: Cross-org & non-member Vitest IDOR suite. |
| **F11** | **Concurrent Workspace Invitation Response Overwrites Admin Revocation** | Collaborator clicks Accept simultaneously with Owner Revoke -> `ProjectsService` | Pre-reads `ProjectMember` outside `runInTransaction`, then saves without `FOR UPDATE` row lock or state guard. | Revoked collaborator regains `ACCEPTED` access. | **Prevent**: Move membership reads inside `runInTransaction` with `pessimistic_write` lock + strict transition guards. **Test**: Concurrent revoke + accept race test. |
| **F12** | **RLS Lockdown vs. Superuser Bypass Paradox** | PostgreSQL `001`–`006` policies <-> NestJS TypeORM connection pool | NestJS never sets `app.current_user_id`/`app.user_id`; superuser bypasses RLS entirely, whereas non-superuser hits `42501` lockout on 12 `FORCE RLS` tables lacking policies. | Zero DB-layer tenant isolation under superuser, or catastrophic failure if rotated to least-privilege DB role. | **Prevent**: Standardize GUC names (`app.current_user_id`/`app.current_org_id`), complete policies for all 49 tables, and inject request-scoped `SET LOCAL` via TypeORM subscriber/interceptor. **Test**: Run Vitest/PG suite under non-superuser DB role. |
| **F13** | **Unbounded Restore Transaction Aborts Entire Recovery (`25P02`)** | Disaster recovery operator -> `scripts/backup-db.mjs` + `scripts/restore-db.mjs` | `backup-db.mjs` writes FK-violating alphabetical `INSERT`s & JSON-encoded arrays (`["a"]`); `restore-db.mjs` wraps all statements in one `BEGIN..COMMIT` while catching errors. | Backups cannot actually restore a database; operator sees partial errors then full rollback on `COMMIT`. | **Prevent**: Export/restore using `pg_dump --format=custom` / topological FK order + fail-fast strict validation (never emit fake `exit 0` backups). **Test**: CI round-trip backup -> blank PG16 restore -> verify row counts & FK parity. |
| **F14** | **Lost Network Response / Degraded Redis Breaks Password Reset & Lockout** | `/verify-otp`, `/auth/login` -> `AuthService` -> `RedisService` | `verifyOtp` leaves `otp_fallback` key in Redis when `otpRepo` is unavailable; Redis disconnect drops lockout state to per-process `Map`. | OTP reuse within 10m window in Redis-only fallback; unshared brute-force counters. | **Prevent**: Always `del` fallback OTP key inside `verifyOtp`, require PostgreSQL `auth_verification_otps` as authoritative store, alert on `"redis": "degraded"`. **Test**: Double `verifyOtp` submission -> second returns `400/401`. |
