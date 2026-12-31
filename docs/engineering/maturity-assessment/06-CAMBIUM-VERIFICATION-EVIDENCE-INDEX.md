# 06 — Cambium Research Verification Evidence Index

**Assessment Date:** `2026-12-30` · **Baseline Commit:** `44b9aa9`  
**Audit Method:** Read-only coordinator checks + 4 parallel specialist read-only audits (`Frontend & UX`, `Backend/Auth/Multi-Tenancy`, `Database/Security/Distributed`, `AI/Integrations/SRE/QA`).

---

## 1. Repository Areas Inspected

| Area | Scope Inspected |
| :--- | :--- |
| **Frontend (`client/`)** | All `285` `.ts/.tsx` files across `app/` (`50` `page.tsx`), `components/` (`99`), `lib/` (`45`), `proxy.ts`, `next.config.ts`, `tailwind.config.ts`, `package.json`. |
| **Backend (`server/src/`)** | `app.module.ts`, `main.ts`, `database.config.ts`, all `35` NestJS controllers (`32` in `modules/` + `app`, `outbox`, `telemetry`), all `5` guards, `rls-context.interceptor.ts`, `all-exceptions.filter.ts`, `audit`, `auth`, `saml`, `settings-security`, `institution` (4 services), `projects`, `upload`, `sharing`, `chat` (REST + WS), `ai`, `assistant`, `reader`, `email`, `ingestion`, `opportunities`, `community`, `connections`, `contributions`, `relationships`, `billing`, `analytics`, `telemetry`, `resilience`, `performance`, `network`, `privacy`. |
| **Database (`server/src/database/`)** | Migrations `001`–`022`, `51` registered TypeORM entities (`48` module + `3` shared), `run-migrations.js`, RLS policies. |
| **Infrastructure & CI** | `.github/workflows/{ci.yml,release-verify.yml,archive-expired-grants.yml}`, `render.yaml`, `docker-compose.yml`, `Dockerfile`, `nginx/conf.d/cambium.conf`, `scripts/{backup-db.mjs,restore-db.mjs,docs/verify-docs.mjs,verify-client-bundle-secrets.mjs}`, `.env*.example`. |
| **Tests & Docs** | `36` root Jest suites (`tests/unit/`), `79` backend Vitest specs (`server/src/`), `13` Playwright E2E specs (`tests/e2e/`), `docs/api/openapi.json` (`363` paths), `docs/README.md`, `docs/audit/KNOWN_LIMITATIONS.md`, `20` programme directories under `docs/engineering/`. |

---

## 2. Coordinator Spot-Checks & Direct File Verification

Direct file reads performed by the coordinator to confirm highest-severity claims:
- [`server/src/modules/auth/settings-security.controller.ts:305-335`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/server/src/modules/auth/settings-security.controller.ts#L305-L335) — Confirmed `createInvite` accepts arbitrary `dto.role` from `DEPARTMENT_HEAD` without ceiling check.
- [`server/src/modules/audit/audit.service.ts:50-98`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/server/src/modules/audit/audit.service.ts#L50-L98) — Confirmed zero `organizationId` filter in `getAuditLogs()`.
- [`client/app/(protected)/billing/page.tsx:155-190`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/client/app/(protected)/billing/page.tsx#L155-L190) — Confirmed unescaped `printWindow.document.write(...)` interpolation.
- [`server/src/config/database.config.ts:105-120`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/server/src/config/database.config.ts#L105-L120) — Confirmed `rejectUnauthorized` defaults to `Boolean(sslCa)` (`false` without CA).

---

## 3. Executed Commands & Observed Results

| Command | Observed Output | Status |
| :--- | :--- | :---: |
| `GET https://cambium-api-ufj3.onrender.com/health` | `{"status":"ok","service":"Cambium Core Platform API","version":"2.0.0","gitSha":"fb0f0bce1a7f","uptime":212.63,"database":"connected","redis":"degraded","circuitBreakers":{},"environment":"production"}` | Verified Live |
| `GET https://cambium-research.vercel.app/` (earlier session verification) | HTTP `200`, updated `44b9aa9` copy & cookie-free screenshots verified | Verified Live |
| `npm run test:jest -- --silent` (on `44b9aa9`) | `36/36 suites, 197/197 tests passed` | Passed |
| `node scripts/docs/verify-docs.mjs` | `{"checkedFilesCount":42,"ok":true,"errors":[]}` | Passed |
| `node scripts/verify-client-bundle-secrets.mjs` | `PASSED (0 leaks)` | Passed |
| `npm --prefix server run test` (Vitest) | `78 passed \| 1 skipped (79)` files, `429 passed \| 2 skipped (431)` tests (`218.39s`; `pg-runtime.pg.spec.ts` skipped without local PG URL, 1 skip in `ws4-ai-data-intelligence.spec.ts`) | Passed (`exit 0`) |
| `npm --prefix server run lint` (`tsc --noEmit`) | Zero TypeScript errors (note: typecheck only, no ESLint configured) | Passed (`exit 0`) |
| `npm --prefix client run lint` (`eslint app components lib`) | `0 errors, 5 warnings` (`community`, `discover`, `opportunities`, `user-avatar`, `ProposalDraftsDesk`) | Passed (`exit 0`) |

---

## 4. Unavailable Evidence & Unverified Claims

- **Production database runtime state:** Direct access to live PostgreSQL role privileges (`SUPERUSER`/`BYPASSRLS`), applied migration checksums, actual row counts, query plans (`EXPLAIN ANALYZE`), and live RLS enforcement were **not accessible** during this read-only audit.
- **Production environment variables:** Actual Render/Vercel secret values (`ENABLE_RLS_INTERCEPTOR`, `DB_SSL_REJECT_UNAUTHORIZED`, `REDIS_TLS_REJECT_UNAUTHORIZED`, `TOTP_ENCRYPTION_KEY`, `AI_DAILY_COST_CAP_USD`, `CAMBIUM_ADMIN_TOKEN`, `GEMINI_API_KEY`, `RESEND_API_KEY`) cannot be confirmed without host dashboard access.
- **Live load / latency / Core Web Vitals / error rates:** No production APM/Sentry/OTel/RUM dashboard exists; zero fabricated throughput, latency, uptime, or test-coverage percentages are reported.
- **Live authenticated multi-tenant exploit test:** Findings were identified statically via code inspection and policy tracing; **no destructive or unauthorized requests were executed against production.**
- **Europe PMC integration:** Claimed in landing/README copy, **no implementation found** in `server/src/` or `client/`.
- **`notifications.service.ts:241,268` QueryBuilder column-casing defect:** Identified statically; requires live PG16 execution to confirm whether TypeORM translates `userId`/`isRead` or throws `column "userid" does not exist`.
- **Full `client` dark-mode parity scan:** Only `notifications/page.tsx:198` is directly confirmed; additional single-line grep hits in `community`/`dashboard`/`graph`/`discover`/`os`/`lab` require live DOM/visual verification.

---

## 5. Known Limitations of This Assessment

1. Strictly read-only — no fixes applied, no commits/pushes made, no production config altered.
2. Pre-existing uncommitted local changes (`README.md`, `docs/assets/readme/`, `client/app/(protected)/opportunities/page.tsx`, `client/lib/hooks/use-current-time.ts`, `tests/unit/36-live-calendar-and-dates.spec.ts`) were left untouched.
3. All live Vitest and lint checks (`task-35134`) completed cleanly and are recorded above (`78 passed | 1 skipped` Vitest files, `0` server TS errors, `0` client ESLint errors / `5` warnings).

---

## 6. P0 Security Slice 1 Remediation Verification (`2026-12-30`, Uncommitted)

- **Targeted Vitest Security Suite (12 files):** `85/85` tests passed (`slice1-security-boundary.spec.ts`: `18/18` including adversarial fixes `B1`–`B7`, plus 11 existing auth/audit/institution suites: `67/67`).
- **Server Lint (`tsc --noEmit`) & Build (`tsc`):** `EXIT=0` (0 errors).
- **Root Jest (`npm run test:jest -- --silent`):** `36/36 suites, 197/197 tests passed`.
- **Independent Adversarial Review:** Fresh read-only reviewer audited the Slice 1 diff and identified 7 blocking edge cases (`B1`–`B7`), all 7 of which were fixed and covered by negative regression tests.
- **Still unverified in this slice:** Live PostgreSQL 16 2-tenant HTTP E2E runs (`pg-runtime.pg.spec.ts` remains skipped locally without a live PG URL); RLS (`mig 020` recursion) remains intentionally inactive pending Slice 5 / `data-trust` non-superuser migration.

---

## 7. P0 Security Slice 2 Remediation Verification (`2026-12-30`, Uncommitted)

- **Server Lint (`tsc --noEmit`) & Build (`tsc`):** `EXIT=0` (0 errors).
- **Full Server Vitest Suite (`npm --prefix server run test`):** `80 passed | 1 skipped (81)` test files, `465 passed | 2 skipped (467)` tests (`EXIT=0`, `126.50s`; `pg-runtime.pg.spec.ts` skipped without local PG URL, 1 skip in `ws4-ai-data-intelligence.spec.ts`).
- **New Regression Suite:** `server/src/modules/auth/slice2-resource-authz.spec.ts` (`18/18` tests, covering Targets A–E, migration `023` invariants, `B-1`–`B-5`, COI checks, and TypeORM `[rows, rowCount]` tuples).
- **Two-Pass Independent Adversarial Review:**
  - Pass 1 caught 5 blocking issues (`B-1`: wrong GUC name `app.current_organization_id`, wrong role `'RDDirector'`, unsplit DML RLS policy, unscoped legacy policies in `023`; `B-2`: assigned `ExternalReviewer` submitting `INTERNAL`/`SUPERVISOR` stages; `B-3`: `submitForReview`/`updateProposal` missing state-transition guards; `B-4`: `submitEvaluation` race without `FOR UPDATE` / constrained `UPDATE`; `B-5`: `recordReviewDecision` missing `pessimistic_write` lock + DB unique index). All 5 fixed.
  - Pass 2 caught 1 remaining blocking issue: TypeORM `PostgresQueryRunner` returns `[rows, rowCount]` (`[[], 0]` on 0 rows) for `UPDATE ... RETURNING`, silently defeating `!marked?.[0]` guards on real PostgreSQL in `peer-review.controller.ts` (`submitEvaluation`, `recordDecision`) and `proposals.service.ts` (`recordReviewDecision`). Fixed with tuple normalization + regression tests asserting `[[], 0]` and `[[row], 1]`. Also applied 2 non-blocking fixes (`peer_review_credit_matrices` split RLS policies in `023`, and `opportunities.service.ts` failing closed when creator loses org affiliation).
- **Still unverified in this slice (do NOT claim multi-tenant-safe overall):**
  - Live PostgreSQL 16 execution of migration `023_slice2_resource_authz.sql` and 2-tenant HTTP E2E tests against a real DB (`pg-runtime.pg.spec.ts` skipped locally).
  - RLS activation & `mig 020` circular recursion fix (`RSK-04`) remain OPEN.
  - Deferred non-blocking items: `submitComplianceProtocol` FK check, `targetGrantId` FK ownership check, `AuthorizationPolicyService.assertWorkspaceAccess` `revokedAt` check, intra-org editorial CRediT matrix selection policy, route-level `@UsePipes` `forbidNonWhitelisted` overrides (`RSK-18`), and immutable `audit_logs.organization_id` snapshot (`RSK-11`).

---

## 8. Security Remediation 003 / Slice 3 Verification (`2026-12-30`, Uncommitted)

- **Server Lint (`tsc --noEmit`) & Build (`tsc`):** `EXIT=0` (0 errors).
- **Targeted Server Security & Billing Vitest (8 files):** `81/81` tests passed (`slice3-billing-integrity.spec.ts`: `11/11`, `slice1-security-boundary.spec.ts`: `18/18`, `slice2-resource-authz.spec.ts`: `18/18`, `adversarial-security.spec.ts`: `12/12`, `workstream-c-ai-privacy.spec.ts`: `7/7`, `db-integrity-day06.spec.ts`: `6/6`, `release-closure.spec.ts`: `6/6`, `pilot-acceptance.spec.ts`: `3/3`).
- **Client ESLint (`npm --prefix client run lint`):** `EXIT=0` (`0 errors, 5 pre-existing unrelated warnings`).
- **Client Production Build (`npm --prefix client run build`):** `EXIT=0` (`59/59` static routes compiled).
- **Two-Pass Independent Adversarial Review (`PASS`):**
  - Pass 1 caught 4 blocking issues: (1) `appendBillingAudit` swallowing PG errors inside tx & missing `pg_advisory_xact_lock(72819401)`, (2) `adjustCredits`/`consumeCredits` catching `23505` inside tx instead of insert-first `ON CONFLICT DO NOTHING`, (3) `consumeCredits` ignoring canceled/expired `status`/`expires_at` + missing Free-row upsert + `formatSubscriptionSnapshot` `Math.max(1000, bonus)` bug, and (4) `PAST_DUE → cancel → subscribe` bypass. All 4 fixed + quick hardenings (`getAllAndOverride`, prod fail-closed `SubscriptionGuard`, `@NotEquals(0)` / `@Transform` trim DTO, `conrelid` check & `FOR INSERT` ledger RLS policy in `024`, bidi stripping & `afterprint` cleanup in `receipt.ts`, `resolveApiV1Base()` in `PaymentCheckoutModal.tsx`, ignoring `?tier=enterprise` auto-open).
  - Pass 2 returned **`PASS`** with zero remaining blocking issues.
- **Honest scope caveats:**
  - **No external payment provider is integrated** (no `stripe`/`razorpay`/`paddle`/`lemon` deps in `server/package.json`). This remediation secures billing state, entitlements, credits, and receipt rendering — it is **not** a complete commercial payment processing system.
  - Live PostgreSQL 16 execution of `024_slice3_billing_integrity.sql` and concurrent multi-connection DB load tests remain unverified locally.
  - Full server Vitest run after Slice 3 edits was targeted (8 security/billing suites `81/81`) rather than re-running all 82 files.
  - Live `/assistant/chat` credit deduction hook awaits migration `024` rollout on production DB.

---

## 9. Security Remediation 004 / Slice 4 Verification (`2026-12-30`, Uncommitted)

- **Server Lint (`tsc --noEmit`) & Build (`tsc`):** `EXIT=0` (0 errors).
- **Targeted Server Security / Auth / SAML / Billing Vitest (11 files):** `112/112` tests passed (`slice4-appsec-hardening.spec.ts`: `8/8`, `slice1-security-boundary.spec.ts`: `18/18`, `slice2-resource-authz.spec.ts`: `18/18`, `slice3-billing-integrity.spec.ts`: `11/11`, `auth.service.spec.ts`: `15/15`, `adversarial-security.spec.ts`: `12/12`, `per-user-isolation.spec.ts`: `8/8`, `release-closure.spec.ts`: `6/6`, `saml.service.spec.ts`: `6/6`, `milestone1-identity.spec.ts`: `5/5`, `workstream-a-hardening.spec.ts`: `5/5`).
- **Client ESLint (`npm --prefix client run lint`):** `EXIT=0` (`0 errors, 5 pre-existing unrelated warnings`).
- **Client Production Build (`npm --prefix client run build`):** `EXIT=0` (`59/59` static routes compiled).
- **Targeted Root Jest (`11`, `26`, `34`):** `3/3` suites, `14/14` tests passed (`EXIT=0`).
- **Independent Adversarial Review:** Caught 4 blocking gaps — all 4 fixed (`run-schema.js` & `init-db.js` TLS hard-enforcement in prod; `pendingTotpSecrets` preserving active 2FA until `2fa/verify` succeeds; `ChatGateway` JWT `exp` + `try/catch` + session checks on `heartbeat`/`typing`/`cursor_update`/`unlock_section`; `settings/page.tsx` step-up payload for `2fa/setup`).
- **Honest scope caveats / follow-ups (deferred to Slice 5):**
  - `scripts/backup-db.mjs`, `scripts/restore-db.mjs`, and `scripts/verify-db.mjs` still use `rejectUnauthorized: false` (`RSK-08` residual / `RSK-16`).
  - TOTP ±30s counter-step replay guard, `@RateLimit` on 2FA endpoints, and Redis-backed `pendingTotpSecrets` (single-replica today).
  - `auth.service.ts` `forgotPassword` `deliveryMode` ignores `res.success === false`; `settings-security.controller.ts` `inviteUrl` escaping; `saml.controller.ts` staging gate (`NODE_ENV` != `production`).
  - Full `xml-crypto` DOM C14N SAML verification, shared replay storage, and DB user/session provisioning remain unimplemented (hard-gated in prod with `503`).
  - Verify live Render PostgreSQL/Redis TLS handshake succeeds with `rejectUnauthorized: true` upon deploy rollover.

---

## 10. Remediation 005 / Slice 5 Verification — Audit Ledger Integrity (`2026-12-30`, Uncommitted)

- **Server Lint (`tsc --noEmit`) & Build (`tsc`):** `EXIT=0` (0 errors).
- **Targeted Server Security / Audit / Privacy / Billing Vitest (9 files):** `92/92` tests passed (initial batch: `8/9` passed, `91/92` — fixed missing `actor` arg in `release-closure.spec.ts:118` and re-ran cleanly; `slice5-audit-integrity.spec.ts`: `9/9`, `audit.service.spec.ts`: `5/5`, `slice1`: `18/18`, `slice2`: `18/18`, `slice3`: `11/11`, `slice4`: `8/8`, `privacy-governance`: `5/5`, `adversarial-security`: `12/12`, `release-closure`: `6/6` re-verified below).
- **Independent Adversarial Review (`B1`–`B6` all fixed):**
  - `B1`: Replaced `\n`-delimited preimage with canonical JSON array (prevents delimiter injection and `null` vs `""` collision); stripped control chars in `extractAuditEntityName` & `entityId`.
  - `B2`/`B3`: Added monotonic `chain_seq BIGINT GENERATED ALWAYS AS IDENTITY` in migration `025` and switched head lookup + keyset pagination to `chain_seq` (eliminating same-ms UUIDv4 forks and `TIMESTAMPTZ` microsecond truncation).
  - `B4`: Guarded migration `025` backfill `UPDATE` to run only pre-trigger and strictly on legacy rows (`hash_version IS NULL OR < 2`); added `BEFORE TRUNCATE` statement trigger & `SET search_path = public, pg_temp`.
  - `B5`: `exportSignedProof()` requires explicit `actor`, embeds `proofScope`, `verificationStatus`, `completed`, `verifiedBlockCount`, `totalExportedRecords`, `signatureAlgorithm`, and ISO timestamps.
  - `B6`: `verifyLedgerIntegrity()` returns `VERIFICATION_ERROR` (`completed: false`, `failureCategory: 'DATABASE_ERROR'`) when DB is uninitialized (never `NO_RECORDS`).
- **Honest limitations / remaining risks:**
  - Live PostgreSQL 16 execution of `025_slice5_audit_integrity.sql` (including re-run idempotency test) remains unverified locally.
  - No `REPEATABLE READ READ ONLY` transaction snapshot wraps multi-batch verification yet; `AuditInterceptor` remains async `tap` (best-effort on abrupt shutdown).
  - DB superusers/owners can disable triggers and rewrite both rows and hashes; no external KMS/timestamp anchoring or cryptographic non-repudiation is claimed.

---

## 11. Remediation 006 / Slice 6 Verification — AI Research Correctness, Retrieval Integrity & Citation Provenance (`2026-12-30`, Uncommitted)

- **Server Build (`npm --prefix server run build`):** `EXIT=0` (0 errors).
- **Targeted Server AI / RAG / Eval / Ingestion / Observability Vitest (10 files):** `10/10` files passed, `56 passed | 1 skipped (57)` (`slice6-ai-integrity.spec.ts`: `9/9`, `document-retrieval.spec.ts`: `5/5`, `gemini-embedding.service.spec.ts`: `4/4`, `ai-registry-provider.spec.ts`: `5/5`, `ws4-ai-data-intelligence.spec.ts`: `8/8 + 1 skipped`, `assistant-grounding.spec.ts`: `5/5`, `assistant.service.spec.ts`: `5/5`, `ai-evaluation.harness.spec.ts`: `2/2`, `analytics-observability.spec.ts`: `10/10`, `wave2-provenance-search.spec.ts`: `3/3`).
- **Targeted Root Jest (`08`, `29`, `38`):** `3/3` suites passed, `13/13` tests passed.
- **Client Lint (`npm --prefix client run lint`):** `EXIT=0` (`0 errors, 5 pre-existing warnings`).
- **Client Build (`npm --prefix client run build`):** `EXIT=0` (`59/59` routes compiled cleanly).
- **Independent Adversarial Review (2-Pass):**
  - Pass 1 returned `FAIL` with 6 blocking findings (dual-table cost-cap blind spot + unawaited telemetry + `!caller?.id` fallthrough; unmetered Gemini embedding calls; invalid vectors surviving in-memory fallback + unwired `embedding_space_status` + pre-026 default promotion; DOI substring prefix spoofing; remaining fake lines/prose in `agent-reader` & fake researchers/metrics in `scholarly-api`; `p. 0` UI regression).
  - Pass 2 returned **`PASS`** confirming all 6 blocking findings resolved (with `client/app/(protected)/opportunities/page.tsx` explicitly excluded/deferred due to pre-existing unstaged diff).
- **Honest limitations / remaining risks:**
  - Live PostgreSQL 16 execution of `026_slice6_embedding_integrity.sql` and live `GEMINI_API_KEY` vector retrieval quality remain unverified locally.
  - `client/app/(protected)/opportunities/page.tsx:2065-2071,2279` (synthetic paper deadlines/funding/matchScore and default `88%`) was intentionally left untouched because of a pre-existing unstaged user diff; clean up in a separate targeted task.
  - Minor non-blocking polish items noted in Pass 2: `agent-reader/page.tsx:319` Markdown export `(p. ${c.page})` & `:473` `Page 1 of 0`; `command-palette.tsx:840` helper copy; `ai-observability.service.ts:253` redundant `Math.max`; `document-parser.service.ts:199` `existing` lookup `ownerId` filter.
  - `ai_request_telemetry` and `ai_telemetry_events` remain dual tables pending consolidation (though `isDailyCostCapReached` now sums both).
  - Golden evaluation harness remains an **offline mocked lexical unit harness** (`mode: "offline_mocked_lexical_unit_harness"`, `livePgVectorVerified: false`, `liveGeminiVerified: false`).

---

## 12. Remediation 007 / Slice 7 Verification — Backup, Recovery & Storage Durability (`2026-12-30`, Uncommitted)

- **Script Syntax Checks (`node --check` on 5 `.mjs` scripts):** `EXIT=0`.
- **Server Build (`npm --prefix server run build`):** `EXIT=0` (0 errors).
- **Targeted Server DR / Upload / OCR / Privacy Vitest (6 files):** `6/6` files passed, `45/45` tests passed (`disaster-recovery.spec.ts`: `7/7`, `slice7-storage-durability.spec.ts`: `8/8`, `upload.service.spec.ts`: `14/14`, `pdf-ocr.service.spec.ts`: `4/4`, `privacy-governance.spec.ts`: `5/5`, `workstream-c-ai-privacy.spec.ts`: `7/7`).
- **Independent Adversarial DR Review (2-Pass):**
  - Pass 1 returned `FAIL` with 12 blocking findings (DR drill alias bypass, `pg_dump` snapshot race, symlink escapes, GDPR TOCTOU + dropped `failedIds`, S3 path-prefixed SigV4, S3 1k pagination truncation, S3 SSRF/plaintext HTTP, TLS/CA gaps, double-backslash `bytea` + missing `ORDER BY`, non-tx `restore-db.sh`, `docker-compose.yml` TLS mismatch, policy-less `FORCE RLS` on `backup_runs`).
  - Pass 2 verified **Items 1–11 fixed** and caught 1 remaining one-line GUC mismatch in mig `027` (`app.current_role` → `app.current_user_role`), fixed immediately after Pass 2 (no 3rd reviewer pass executed).
- **Honest limitations / external dependencies:**
  - `pg_dump`, `pg_restore`, `psql`, and `aws` CLI are **not installed** on this Windows dev host; end-to-end live PG16 `pg_dump -Fc` → `pg_restore` drill remains **pending Linux/CI execution** (do not claim RPO/RTO achieved).
  - Render starter disk remains ephemeral (`UPLOAD_STORAGE_PERSISTENT=false`) until free-tier Cloudflare R2 or Supabase Storage S3 credentials are configured.
  - Note: running `scripts/backup-db.mjs` inside the Docker Compose `server` container against plain-TCP `postgres:5432` with `NODE_ENV=production` will still fail closed requiring TLS unless TLS is configured on Compose PostgreSQL or run with a non-production env override inside the private network.

---

## 13. Remediation 008 / Slice 8 Verification — Observability, Scheduled Jobs & Operational Reliability (`2026-12-30`, Uncommitted)

- **Server Build (`npm --prefix server run build`):** `EXIT=0` (0 errors).
- **Targeted Server Telemetry / Queue / Redis / Outbox / Env / DB / Analytics / Hardening / Release Vitest (11 files):** `11/11` files passed, `64/64` tests passed (`telemetry.service.spec.ts`: `5/5`, `env.validation.spec.ts`: `4/4`, `redis.service.spec.ts`: `4/4`, `database.config.spec.ts`: `3/3`, `day4-database-reliability.spec.ts`: `6/6`, `queue.service.spec.ts`: `4/4`, `outbox-relay.service.spec.ts`: `3/3`, `hardening-closure.spec.ts`: `10/10`, `release-closure.spec.ts`: `6/6`, `analytics-observability.spec.ts`: `10/10`, `slice8-observability-jobs.spec.ts`: `9/9`).
- **Independent Adversarial Ops Review (2-Pass):**
  - Pass 1 returned `FAIL` with 9 blocking findings (`B1` pull-only alerting + serial webhook timeout risk; `B2` incomplete SSRF/DNS/redirect/cooldown/body-drain handling in `AlertNotifierService`; `B3` `@Optional()` `new JwtAuthGuard()` revocation-blind fallback in `CronOrAdminGuard`; `B4` `QueueService` zombie concurrent timeout retries + `NaN` timeout; `B5` `DeadlineDigestWorker` unordered `skip`/`take`, silent 10k cap, missing `isArchived: false`, non-isolated sends; `B6` BullMQ summary metrics gap, zero-row `CRON_JOB_MISSED` blind spot, swallowed heartbeat catch + broken upsert, silent `backup_runs` catch; `B7` `StructuredLoggerService` `snake_case`/`kebab-case`/URI/`re_`/`Cookie`/`Basic`/`Error` redaction gaps; `B8` `RedisService` post-destroy reconnect leak, discrete `REDIS_HOST` non-recovery, TLS `err.code` gaps; `B9` unvalidated `CRON_API_KEY_SHA256`, `ALERT_WEBHOOK_URL`, `REDIS_URL`, whitespace `POSTGRES_*`/`ARTIFACT_STORAGE_BACKEND`, comma-separated `CORS_ORIGIN` wildcard).
  - Pass 2 verified **`B1`–`B5`, `B7`–`B9`, workflow & runbook `CLOSED`**, and caught 1 remaining blocking regression (`B6-R1`: class-level `@UseGuards(JwtAuthGuard, RolesGuard)` on `IngestionController` concatenating ahead of `CronOrAdminGuard` on `archiveExpired()`).
  - **Fixed immediately post-Pass-2 (no 3rd reviewer pass):** Removed class-level `@UseGuards`/`@Roles` from `IngestionController` (preserving explicit method-level guards), updated `Cookie:` redaction regex to `[^\r\n]+`, and added `Reflect.getMetadata(GUARDS_METADATA, ...)` guard-inheritance checks plus a real fake-timer `QueueService` timeout-to-`DEAD` test in `slice8-observability-jobs.spec.ts`.
- **Honest limitations / external dependencies:**
  - External uptime history (`99.5%` API availability SLO) remains **unmeasured**; `TelemetryService` counters/spans remain process-local in-memory.
  - Operator configuration required for live push alerts (`ALERT_WEBHOOK_URL`), distributed Redis (`REDIS_URL` — previously degraded in live Render `/health`), and weekly archival cron (`CAMBIUM_API_URL`, `CAMBIUM_CRON_KEY`, Render `CRON_API_KEY_SHA256`).
  - Minor non-blocking items retained: theoretical DNS rebinding TOCTOU window and NAT64 (`64:ff9b::`) prefix check in `AlertNotifierService`; `QueueService.onModuleInit` probing `127.0.0.1:6379` when Redis is unconfigured; BullMQ workers omitting `JOB_EXECUTION_TIMEOUT_MS` / `AbortSignal`.
  - `RSK-04` (circular RLS recursion in mig `020` & non-superuser DB role activation) remains open as its own isolated DB slice.
