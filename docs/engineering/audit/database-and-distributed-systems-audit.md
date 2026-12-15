# Cambium Research — Database Integrity, Distributed Systems & External Data Governance Audit

> **Audit Mode:** Plan-Only. Based on direct inspection of `server/src/config/database.config.ts`, `schema.sql`, `migrations/001..007`, 45 entities, `database-diagnostic.service.ts`, backup/cron scripts, and read-only local PostgreSQL 16 metadata (`49` tables, `31` RLS policies).

---

## 1. PostgreSQL Schema, Migrations & Live Metadata Audit

- **Entity Inventory**: **45** TypeORM entities registered in `server/src/config/database.config.ts:105-222` (`DB_SYNCHRONIZE=false` enforced in `production` by `env.validation.ts:54-56`; pool `max: 20`, `statement_timeout: 15000ms`).
- **Live Local Metadata Check (`migrations/001..007`)**:
  - Extensions installed locally: `plpgsql`, `uuid-ossp`. **`pgvector` (`vector`) extension is NOT installed locally**, forcing `003_ai_rag_and_memory.sql:9-16` onto `CREATE DOMAIN vector AS text`, which breaks `<=> :vectorLiteral::vector` semantic queries at runtime.
  - Local table count: **49** (`44` with `rowsecurity = true`, **`5` without RLS**: `auth_verification_otps`, `invoices`, `subscriptions`, `post_comments`, `schema_migrations`), **`31` RLS policies**.

### 1.1 Critical Entity-vs-SQL Schema Drift Register

| Drift ID | Table / Entity | Observed Mismatch | Runtime Impact |
| :--- | :--- | :--- | :--- |
| **DB-DRIFT-01** | `ResearchInterest` (`research_interests`) | `research-interest.entity.ts:27-28` omits `name: 'created_at'`, generating `"createdAt"` vs `schema.sql:55` `created_at`. | **[FAILED]** Registration/profile interest queries fail with missing column `"createdAt"` on `schema.sql`-provisioned DBs. |
| **DB-DRIFT-02** | `Comment` (`comments` vs `post_comments`) | `comment.entity.ts:14-50` maps to `post_comments` (`parent_id`, no `updated_at`), while `schema.sql:260-268` creates `comments` (`parent_comment_id`, `updated_at`). `001:80` secures `comments`; `database-diagnostic.service.ts:131-140` creates `post_comments` without RLS. | **[FAILED / MISCONFIGURED]** Split tables; `post_comments` operates with zero migrations and zero RLS. |
| **DB-DRIFT-03** | `PostReaction` (`post_reactions`) | `post-reaction.entity.ts:15,36` uses column `type` (default `'like'`), whereas `schema.sql:277,279` uses `reaction_type` (default `'ENDORSE'`). | **[FAILED]** Reactions crash against `schema.sql`-initialized schemas (`column "type" does not exist`). |
| **DB-DRIFT-04** | `ProjectMember` (`project_members`) | `project-member.entity.ts:54-59` omits `name: 'credit_role'` on `creditRole`, mapping `"creditRole"` vs `schema.sql:217` `credit_role`. | **[FAILED]** Fails unless `database-diagnostic.service.ts:167` creates `"creditRole"`. |
| **DB-DRIFT-05** | `Subscription`, `Invoice` (`subscriptions`, `invoices`) | Present in `server/src/modules/billing/entities/*` and `database-diagnostic.service.ts:78-100`, **completely absent** from `schema.sql` and `migrations/001..007`. | **[MISCONFIGURED]** Blank DB migrated solely via SQL scripts lacks billing tables; zero RLS. |
| **DB-DRIFT-06** | `ResearchOpportunity`, `DocumentChunk` HNSW/Vector | Entities declare `embedding` as `type: 'text'` (`vector(768)` in SQL). `database-diagnostic.service.ts:18,233,288,295` queries nonexistent index names (`idx_opportunities_embedding_hnsw` instead of `idx_opps_embedding_hnsw`), falling back to hardcoded metrics. | **[MISCONFIGURED / HARDCODED]** Diagnostics silently emit fake cardinality (`1420` users, `580` opportunities). |
| **DB-DRIFT-07** | `AuditLog` (`audit_logs`) | `audit-log.entity.ts:24` declares `varchar(50)` for `action`, whereas `schema.sql:182` defines `VARCHAR(20)`. | **[PARTIALLY VERIFIED]** Longer action names (`PROPOSAL_TRANSITION`, etc.) fail truncation against strict `schema.sql`. |
| **DB-DRIFT-08** | Missing FKs & Financial Checks | `users.{organization_id,department_id}`, `notifications.project_id`, `group_projects.target_grant_id`, `proposal_revisions.edited_by_id`, `proposal_reviews.reviewer_id`, `expense_requests.{requester_id,approved_by_id}` lack SQL FKs. `funding_accounts` & `budget_line_items` lack `CHECK (sanctioned_amount >= committed_amount + spent_amount)` / non-negative guards. | **[PARTIALLY VERIFIED]** Weak referential & financial integrity at storage tier. |

### 1.2 Competing DDL & Migration Sequence Risks
- **Competing Startup DDL (`database-diagnostic.service.ts:69-203`)**: Executes 21 raw `CREATE TABLE IF NOT EXISTS` / `ALTER TABLE` statements on non-test boot, creating divergent schemas (`post_comments`, `"creditRole"`, `subscriptions`, `invoices`) outside `schema_migrations`.
- **No Down Migrations & Swallowed Boot Failure**: `server/src/database/migrations/001..007` are forward-only; `004` & `005` headers have off-by-one comments. `run-migrations.js` skips `schema.sql`, so running migrations on an empty DB fails at `002`. In `server/src/main.ts:34-37`, startup migration failures are caught and logged without halting boot.

---

## 2. Row-Level Security (RLS) vs. NestJS Connection Behavior

1. **Zero Request-Scoped Session Context**: Across all `server/src/**/*.ts`, there are **0 calls** to `SET LOCAL`, `set_config`, `app.current_user_id`, `app.current_org_id`, `app.user_id`, or `app.user_role`.
2. **GUC Variable Split**: `001`–`004` policies inspect `app.current_user_id` and `app.current_org_id`, whereas `006_rbac_memberships_and_lifecycles.sql:61-65` inspects `app.user_id` and `app.user_role`.
3. **Lockout vs. Total Bypass Matrix**:
   - **If DB user is superuser / `bypassrls`**: RLS is a complete no-op across all 44 RLS tables.
   - **If DB user is non-superuser (least-privilege app role)**:
     - **8 tables** (`outbox_events`, `audit_logs`, `background_jobs`, `proposal_revisions`, `proposal_reviews`, `budget_line_items`, `expense_requests`, `client_error_events`) have `FORCE ROW LEVEL SECURITY` with **ZERO policies** -> **100% access denied (`42501`)**.
     - **4 tables** (`project_members`, `ai_request_telemetry`, `analytics_events`, `ai_telemetry_events`) have `FORCE ROW LEVEL SECURITY` with **`SELECT`-only policies** -> **all `INSERT`/`UPDATE` fail (`42501`)**.
     - **8 tables** (`project_activity_logs`, `academic_posts`, `comments`, `post_reactions`, `research_contributions`, `chat_messages`, `project_milestones`, `project_risks`) have `ENABLE ROW LEVEL SECURITY` with **ZERO policies**.
     - (`database-diagnostic.service.ts:77` explicitly disables `FORCE ROW LEVEL SECURITY` on `users` just to let login work for non-superusers.)

---

## 3. Transactions, Concurrency Races, Locking & N+1 Audit

1. **Audit Hash-Chain Fork (`audit.interceptor.ts:106-157`) [P0]**: `recordAuditReceipt` queries `latestRecord` (`L111`) and writes the next `AuditLog` (`L156`) outside any transaction or lock. Concurrent mutations pick the same `previousHash`, forking the SHA-256 chain and failing `verifyLedgerIntegrity()`.
2. **Document Chunk Rebuild Window (`document-parser.service.ts:195-221`)**: `chunkRepo.delete({ documentId })` followed by `chunkRepo.save(entities)` lacks a transaction—mid-flight failures erase all chunks, and concurrent indexing collides on `uq_doc_chunk_idx`.
3. **Outside-Transaction Tag/Interest Writes**: `OpportunitiesService.bulkCreate` (`opportunities.service.ts:275`), `create/update/updateTags`, `UsersService`, and `AuthService` call `tagRepo` / `interestRepo` outside `queryRunner.manager`, leaking orphaned tags on rollback.
4. **Workspace Membership State Races (`projects.service.ts:306-557`)**: `inviteMember`, `respondToInvitation`, and `updateMemberRole` pre-read `member` outside `runInTransaction`, allowing concurrent `REVOKED` / `DECLINED` transitions to be overwritten and non-`ACCEPTED` roles to be mutated.
5. **OTP Verification Replay Race (`auth.service.ts:874-904`)**: Concurrent `verifyOtp` requests read `used_at IS NULL` simultaneously before either increments `attempts` or sets `usedAt`.
6. **Bidirectional Connection Duplicates (`connections.service.ts:27-88`)**: `scholar_connections` only enforces `UNIQUE(requester_id, addressee_id)`, permitting simultaneous `(A->B)` and `(B->A)` rows.
7. **Community Metric Lost Updates (`community.service.ts:122-180,232-260`)**: Comment/reaction mutations update `post.metrics` JSONB via non-transactional read-modify-write.
8. **Compliance, Milestones & Privacy Non-Transactional Mutations**: `ExecutionComplianceService` (`repo.save` then `outboxService.emit` outside injected `DataSource`), `PrivacyService` (`executeAccountErasure`, `recordConsent`), and `FundingService.updateFinancialState` (no pessimistic lock or version check, unlike `settleExpense` which properly locks `FundingAccount`).
9. **N+1 Query Patterns**: `UsersService.resolveInterests`, `AuthService.resolveInterests`, `IngestionService.crawlAndIngest` (N×M), `OpportunitiesService.bulkCreate`, `googleLogin`/`orcidLogin` username-uniqueness `while` loops, and `ContributionsService.seedInitialContributionsIfEmpty` (12 sequential inserts). `InstitutionService.getCommandCentreOverview` pulls 6 entire tables into JS instead of `COUNT`/`SUM` SQL aggregates.

---

## 4. Upload Lifecycle & Backup / Restore Integrity

- **Volatile Upload Storage (`server/src/modules/upload/upload.service.ts:65,68`) [P0]**: Artifacts save to `<cwd>/uploads/artifacts/` on ephemeral local disk, while **all metadata (`metadataStore`) lives solely in an in-memory `Map`**. Every server restart/redeploy permanently orphans disk files, breaks `/api/upload/:id`, defeats multi-replica reads, and prevents `PrivacyService.executeAccountErasure` from deleting prior uploads. `uploadBatch` leaves partial files behind on later validation failures, `deleteArtifact` swallows unlink errors, and `extractTablesFromArtifact` substitutes a mock string when `fs.promises.readFile` fails (`upload.controller.ts:207-211`).
- **Backup & Restore Defects**:
  - **Hardcoded Credentials**: `scripts/backup-db.mjs:66`, `server/scripts/test-query.js:9`, and `scripts/{backup,restore}-db.{sh,ps1}` embed fallback password `'2Live&letLive'`.
  - **Non-Restorable Logical Backups (`scripts/backup-db.mjs`)**: Exports data-only `INSERT` statements in alphabetical table order (violating FK creation order), serializes `TEXT[]` arrays as JSON `["a"]` instead of PG `'{"a"}'`, and omits DDL/RLS/enums.
  - **Broken Restore Runner (`scripts/restore-db.mjs:159-182`)**: Splits SQL on trailing `;` per line (breaking multi-line text) and wraps all statements in a single transaction while catching errors (`lines 172-177`)—in PostgreSQL, the first error aborts the entire transaction (`25P02`).
  - **Silent Fake Shell Backups & Repo Artifact**: Shell/PS scripts exit `0` with placeholder output when `pg_dump` is absent. Meanwhile, `backups/` contains a `2.2 MB` snapshot (`cambium_backup_2026-12-09T06-00-04.sql.gz`), contradicting `AGENTS.md` (`gitkeep only`).

---

## 5. Distributed Systems & External Provider Matrix (₹0 Constraint)

| External Dependency | Where Called | Auth & Rights Notes | Timeout & Retry Policy | Circuit Breaker | Fallback & Current Issue |
| :--- | :--- | :--- | :--- | :---: | :--- |
| **PostgreSQL 16 (+pgvector)** | `server/src/config/database.config.ts` | Self-hosted / Render Starter | `statement_timeout: 15000ms` | No | Local PG lacks `vector`; live Render DB shows `connected` but `gitSha` lag (`643769a`). |
| **Redis (ioredis / BullMQ)** | `redis.service.ts`, `queue.service.ts` | Auth via `REDIS_URL` | Retry strategy in `ioredis` | No | **Live status: `"redis": "degraded"`**—silently degrades rate limit, JTI revocation, Redlock, and WS section locks to single-node `Map`. |
| **Google Gemini API** | `gemini-provider.service.ts`, `gemini-embedding.service.ts` | API key (`?key=` URL query param) | `2–12s` `AbortController`, retries `429/5xx` | No (unused) | Deterministic synthesis / SHA-256 byte-hash vector (breaks cosine search if mixed with real embeddings). API key should move to `x-goog-api-key` header. |
| **Google OAuth / OIDC** | `auth.service.ts:263-410` | `GOOGLE_CLIENT_ID` / userinfo | `10s` `AbortSignal.timeout` on userinfo | No | Rejects invalid token cleanly; omits `tokenVersion` & `status` check afterward. |
| **GitHub OAuth** | `auth.service.ts:1003-1121` | `GITHUB_CLIENT_ID`/`SECRET` | **NONE** (no `AbortSignal.timeout`) | No | Hangs indefinitely if GitHub stalls; case-sensitive email lookup. |
| **ORCID Public API** | `auth.service.ts:416`, `client/lib/orcid-api.ts` | Public read-only API (NO OAuth proof on server) | Server `5s`; Client **NONE** | No | Server swallows error & allows login (**P0**); client returns fictional `"Dr. Elena Rodriguez"`. |
| **OpenAlex, Crossref, arXiv, DOAJ, Grants.gov** | `ingestion/crawlers/*`, `client/lib/scholarly-api.ts` | CC0 / Public metadata; polite `User-Agent` | `3.5–6s` timeouts | No | Ignores `OPENALEX_POLITE_EMAIL`; returns hardcoded static fallback arrays on failure. |
| **Resend (Email)** | `email.service.ts` | `RESEND_API_KEY` | `6s` timeout | No | Simulated log fallback; templates hardcode `http://localhost:3000/opportunities`. |
| **Cloudflare Cache API** | `cloudflare-purge.service.ts` | `CLOUDFLARE_ZONE_ID`/`API_TOKEN` | **NONE** | No | Simulates `true` when unconfigured. |
| **Stripe Billing** | `billing.service.ts` | `STRIPE_SECRET_KEY` (declared, unused) | N/A | No | **100% Mocked** (`sub_test_mock_`, `cus_test_mock_`). |
