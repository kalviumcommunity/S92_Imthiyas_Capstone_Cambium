# 05 — Cambium Research Unified Engineering Remediation Roadmap

> **Superseded as active roadmap:** See [`docs/engineering/post-remediation-assessment/09-P2-ENGINEERING-EXECUTION-ROADMAP.md`](../post-remediation-assessment/09-P2-ENGINEERING-EXECUTION-ROADMAP.md) (`Reassessment 002`, Programmes `0`–`6`, baseline `efa6d11`).

**Guiding Principle:** Integrate every verified gap into **existing** programmes under `docs/engineering/` — do **not** invent parallel programmes or build speculative distributed infrastructure.

---

## 1. Consolidated Programme Ownership Mapping

| Existing Programme | Verified Gaps Owned (No New Redundant Programme Needed) |
| :--- | :--- |
| **`product-operations`** | Invite escalation (`RSK-01`), cross-tenant scoping across `institution`/`funding`/`compliance`/`peer-review`/`opportunities` (`RSK-03`, `RSK-06`), `resolveEffectiveRoles()` (`RSK-07`), workspace visibility lock & FK checks (`RSK-14`), static/local-only desks (`RSK-20`). |
| **`release-closure`** | `audit` tenant scoping & hash-chain verification (`RSK-02`, `RSK-11`), TLS `rejectUnauthorized` defaults (`RSK-08`), receipt XSS (`RSK-09`), `logout` signature check + `2fa/setup` step-up + WS `sid` check + `resetPassword` atomicity (`RSK-10`), `server/` ESLint + E2E soft guards + coverage thresholds (`RSK-23`). |
| **`data-trust`** | RLS recursion fix & activation via non-superuser role (`RSK-04`), non-atomic GDPR erasure + FK constraints + TTL purge + chunk tx (`RSK-19`), DB append-only `audit_logs` trigger (`RSK-11`), missing Europe PMC transparency / citation honesty. |
| **`ai-intelligence`** | `embedding_model` fallback segregation & removing fictional `rag-engine.ts` citations (`RSK-15`), `ungroundedNumericClaims` surfacing, cost-cap fail-closed + autocomplete/embeddings coverage, live PG golden evals (`RSK-21`). |
| **`analytics-observability`** | External free-tier Sentry/OTel sink, scheduled alert evaluation webhook, dual AI telemetry consolidation, `StructuredLoggerService` unification (`RSK-16`). |
| **`scalability-resilience`** | Multi-replica SSE/WS/L1 pub-sub, fail-closed `pgAcquire`, `QueueService` reconnect, locked paginated `DeadlineDigestWorker`, streaming DDL+data backups, persistent upload storage, `render.yaml` alignment (`RSK-16`, `RSK-17`, `RSK-22`). |
| **`developer-platform`** | Remove 33 `@UsePipes` overrides, DTO strictness, `server/` ESLint, SAML `xml-crypto` + DB user provisioning (`RSK-12`), email HTML escaping + honest Resend failures (`RSK-13`), `archive-expired-grants.yml` machine-token auth, container CVE scan, `@types/*` cleanup (`RSK-18`, `RSK-24`). |
| **`frontend-excellence`** | Client-mutable billing store removal (`RSK-05`), move `/bookmarks` & `/reader` inside `(protected)/`, `<Suspense>` around `AuthGuard`, Radix dialog adoption (5 broken modals), monolith decomposition, token migration (`RSK-20`). |

---

## 2. Dependency-Aware Remediation Sequence (P0 → P3)

```mermaid
flowchart LR
    S1["Sprint A (P0 Security & Isolation)<br/>RSK-01..05 · Tenant Scoping · Invite Ceiling · Billing Store"] --> S2["Sprint B (P1 Hardening & RLS)<br/>RSK-06..14 · TLS · XSS · Auth Edges · Audit Chain · RLS Fix"]
    S2 --> S3["Sprint C (P1/P2 Integrity & Ops)<br/>RSK-15..16,19,21 · AI Honesty · Backups · Cron · Alerts"]
    S3 --> S4["Sprint D (P2 Scale, UX & QA)<br/>RSK-17,18,20,22,23 · DTOs · Multi-Replica · A11y · Tests"]
    S4 --> S5["Sprint E (P3 Hygiene)<br/>RSK-24 · forwardRef · Dead Code · Monolith Split"]
```

### P0 — Critical Blockers (Fix Immediately Before Any Multi-Institution Pilot)
| Item | Problem & Scope | Dependencies | Effort | Acceptance Criteria & Verification |
| :--- | :--- | :--- | :---: | :--- |
| **P0-1** | **Invite Escalation & Membership Sync (`RSK-01`)** — `settings-security.controller.ts`, `auth.service.ts` | None | Small | Calling `POST /api/auth/invites` as `DepartmentHead` for leadership roles returns `403`. Valid invite redemption inserts `institution_memberships` row inside same tx. Verified by negative Vitest + PG16 spec. |
| **P0-2** | **Fail-Closed Tenant Scoping (`RSK-02`, `RSK-03`)** — `audit.service.ts`, `institution.service.ts`, `funding.service.ts`, `execution-compliance.service.ts` | None | Medium | Non-`SuperAdmin` callers cannot read/verify/export cross-org or `NULL`-org records; `!user.organizationId` returns empty/`403`. `completeMilestone` passes `organizationId` and succeeds for authorized tenant users. Verified by 2-tenant PG16 integration tests. |
| **P0-3** | **Client-Mutable Billing Store (`RSK-05`)** — `useSubscriptionStore.ts`, `billing/page.tsx` | None | Small | `addTokens`/`upgradePlan`/`downgradePlan` removed from client mutations; top-up button calls server API (or shows honest preview disabled state); `$5` vs `$49` and `1000` vs `2000` reconciled. |

### P1 — Foundational Security, AuthZ & Audit Integrity
| Item | Problem & Scope | Dependencies | Effort | Acceptance Criteria & Verification |
| :--- | :--- | :--- | :---: | :--- |
| **P1-1** | **Fix `resolveEffectiveRoles()`, Resource AuthZ & FK Checks (`RSK-06`, `RSK-07`, `RSK-14`)** | P0-2 | Medium | Global `caller.role` no longer bleeds into foreign orgs; unassigned `ExternalReviewer` gets `403`; `PeerReviewController` & `OpportunitiesService` enforce org/assignment checks; workspace `visibility`/`status` restricted to owner/Lead PI; linked FKs verified. |
| **P1-2** | **TLS Verify Default + Receipt XSS + Auth Edges (`RSK-08`, `RSK-09`, `RSK-10`)** | None | Small-Med | `rejectUnauthorized` defaults to `true` in prod (`database.config.ts`, `run-migrations.js`, `redis-tls.util.ts`); invoice receipt escaped/DOM-built; `logout` verifies signature; `2fa/setup` requires step-up; WS checks `user_sessions.revoked_at`; `resetPassword` atomic. |
| **P1-3** | **Audit Hash Verification & DB Immutability (`RSK-11`)** | P0-2 | Medium | `verifyLedgerIntegrity()` recomputes SHA-256 across canonical payload fields (full chain or checkpointed cursor); migration `023` adds append-only trigger rejecting UPDATE/DELETE on `audit_logs`; `/auth/*` mutations audited; `entityName` parsed cleanly. |
| **P1-4** | **Fix Circular RLS & Activate Non-Superuser API Role (`RSK-04`)** | P0-2 | Large | Migration fixes `group_projects` ↔ `project_members` recursion; integration suite proves cross-tenant denial under PostgreSQL non-superuser role with `ENABLE_RLS_INTERCEPTOR=true`. |
| **P1-5** | **Email HTML Escaping & Resend Honesty (`RSK-13`)** | None | Small | All dynamic HTML variables escaped; production Resend 4xx/5xx returns `success: false` instead of silent mock success. |
| **P1-6** | **AI Retrieval Model Segregation & Remove Fictional Client Citations (`RSK-15`)** | None | Small-Med | `DocumentRetrievalService` never matches mock SHA-256 vectors against live Gemini vectors; fictional citations removed from `client/lib/ai/rag-engine.ts` (`03-gemini-agent-reader.spec.ts` updated accordingly). |
| **P1-7** | **Cron Machine Auth, `render.yaml` Parity & SAML Gate (`RSK-12`, `RSK-16`)** | None | Medium | `archive-expired-grants.yml` uses dedicated hashed machine API key (not 15m JWT); `render.yaml` runs `migrate:up` and declares `AUDIT_HMAC_SECRET`; real SAML remains hard-blocked in prod until `xml-crypto` + Redis replay + DB user upsert land. |

### P2 — Reliability, Observability, Validation, UX & QA
- **Observability (`RSK-16`):** Wire free-tier Sentry/OTel sink, scheduled `AlertEvaluatorService` webhook, unify `StructuredLoggerService`, drop silent DB catch in `ai-observability.service.ts`, merge dual AI telemetry tables.
- **Backups & Storage (`RSK-16`, `RSK-19`):** Streaming `pg_dump` with DDL + RLS policies + off-host encrypted upload + verified checksum enforcement in `restore-db.mjs`; S3/R2-compatible storage for `uploads/artifacts`; reverse GDPR erasure order (DB tx first or transactional outbox cleanup).
- **Distributed Hardening (`RSK-17`, `RSK-22`):** Fail closed on `pgAcquire` DB errors; remove mid-request Redis→PG switch; fix `QueueService` reconnect; move `DeadlineDigestWorker` to `background_jobs` with unique weekly key & keyset pagination; cap memory caches & add Redis pub/sub L1 invalidation when Redis attached.
- **API & Validation (`RSK-18`):** Remove 33 `@UsePipes` overrides; tighten `UpdateProjectDto`, `CreateFundingAccountDto`, `RecommendationQueryDto`, `ParseUUIDPipe`; sanitize `User` projections in `ProjectsService` & `community/reports`; restrict global ops dashboards to `SuperAdmin`.
- **Frontend & A11y (`RSK-20`):** Move `/bookmarks` & `/reader` inside `(protected)/`; wrap `AuthGuard` in `<Suspense>`; migrate 5 broken modals to Radix `dialog.tsx`; wire or honestly remove `localStorage`-only fake data (`data-management`, `grants` CFPs, `lab` members, `useOptimisticLab()`, `app/reader/page.tsx`).
- **AI Eval & Cost (`RSK-21`):** Enforce `AI_DAILY_COST_CAP_USD` on autocomplete/embeddings (fail closed); surface `ungroundedNumericClaims`; run golden dataset evals against live PG16 + pgvector in CI.
- **QA & CI (`RSK-23`):** Add real ESLint to `server/`; set Vitest coverage thresholds on `auth`/`privacy`/`upload`/`ai`; remove `11` `test.skip` + `6` soft guards in E2E; add Trivy/Grype CVE scan and `nginx`/root Dockerfile CI build; add `verify-backup-restore-drill.mjs` job.

### P3 — Structural Hygiene
- Verify & fix `notifications.service.ts:241,268` camelCase QueryBuilder columns (`RSK-24`).
- Wire `validateSafeExternalUrl()` into outbound crawlers (or remove dead helper); delete dead `client/lib/offline-queue.ts`, `@tanstack/react-virtual`, `lib/motion/gsap-utils.ts`; consolidate offline storage layers; move `@types/*` to `devDependencies`.
- Incrementally split 1,500–4,030-line frontend monoliths (`HomePageClient`, `workspace`, `opportunities`, `discover`, `settings`) and break the 11 `forwardRef` backend cycles.
- Remove Europe PMC claims from UI/docs until an actual crawler is implemented.

---

## 3. Execution Status & Next Recommended Slice

### Slice 1 — COMPLETED (`54d8d6f`, Pushed to `origin/main` & `personal/main`, Pending Live PG16 Verification)
Closed at the application layer with negative 2-tenant unit tests + independent adversarial review (`B1`–`B7` caught and fixed):
- **`RSK-01`**: `INVITE_ROLE_CEILING`, `assertCanInviteRole`, non-null `organizationId`, `SuperAdmin` invite block, inviter re-verification on redeem, atomic `ACTIVE` `institution_memberships` upsert, `offboardMember` role downgrade + pending invite revocation.
- **`RSK-02`**: `AuditService` org-scoped `INNER JOIN users`, fail-closed without `orgId`, `SuperAdmin`-only `GET /audit/verify`.
- **`RSK-03`**: Fail-closed `organizationId` scoping across `InstitutionService.getCommandCentreOverview`, `FundingService.listExpenses`, `ExecutionComplianceService` (`listMilestones`, `completeMilestone`, `listRisks`, `listComplianceProtocols`), plus safe null-dept owner/workspace-lead completion.
- **`RSK-07`**: `resolveEffectiveRoles()` cross-org isolation + inactive-membership suppression; `PolicyGuard` query-param spoofing fix.
- **Open note:** RLS (`RSK-04`, circular recursion in mig `020`) remains **OPEN** — intentionally NOT enabled until non-superuser role & `rlsManager` migration lands.

### Slice 2 — COMPLETED LOCALLY (Uncommitted, Pending Approval & Live PG16 Verification)
Closed at the application layer + additive migration `023_slice2_resource_authz.sql` with 2-institution regression tests + two-pass independent adversarial review (`B-1`–`B-5` and TypeORM `UPDATE ... RETURNING` `[rows, rowCount]` tuple bug caught and fixed):
- **`RSK-06`**: `proposal_reviewer_assignments` + `uq_proposal_reviews_stage` + split RLS policies (`public.cambium_actor_org_uuid()`, `'R&DDirector'`); `ProposalsService` external stage lock, state-transition allowlist, `pessimistic_write` locking, and `DRAFTING`/review redaction; `PeerReviewController` required `authorId`, `PI` removed from `recordDecision`, org-scoped `getCreditMatrix`/`assignReviewer`/`recordDecision`, COI checks (`reviewer_id === editor.id`, `editor.id === authorId`), `FOR UPDATE` locking, expiry filter, and `[rows, rowCount]` tuple normalization; `OpportunitiesService` fail-closed caller & `R&DDirector` org scoping.
- **`RSK-14`**: `ProjectsService.updateProject` owner-only `visibility`/`status`/`targetGrantId` + `CHANGED_VISIBILITY` audit log; `UpdateProjectDto` `@IsIn`/`@IsUUID`/`@IsString({ each: true })`/`@ArrayMaxSize(100)`; `validateInstitutionLinkedFks` across `ProposalsService.createProposal` & `FundingService.createAccount`; fail-closed `ExecutionComplianceService.createMilestone`/`createRisk`.

### Slice 3 — COMPLETED LOCALLY (Uncommitted, Pending Approval & Live PG16 Verification)
Closed at the application layer + additive migration `024_slice3_billing_integrity.sql` with backend/frontend regression tests + two-pass independent adversarial review (`PASS`, all 4 blocking findings fixed):
- **`RSK-05`**: Removed client-side `upgradePlan`/`downgradePlan`/`addTokens`/`consumeTokens` mutations and `localStorage` plan/credit/invoice persistence from `useSubscriptionStore.ts`; added canonical `plan-entitlements.ts` and `credit_transactions` ledger; hardened `BillingService` (prod `503` fail-closed, `ENTERPRISE`/`PAST_DUE` transition locks, insert-first idempotent `consumeCredits`/`adjustCredits` with `[rows, rowCount]` tuple handling, advisory-locked `audit_logs` chaining, owner-scoped `GET /billing/invoices/:id`, zero raw card/UPI storage) and `SubscriptionGuard` (DB-first, `expiresAt` check, `getAllAndOverride`); reconciled `$5.00/mo` (`₹449/mo`) and `Save 17%` copy.
- **`RSK-09`**: Eliminated `document.write()`, inline `<script>`, and `window.open` in `billing/page.tsx` via DOM-only `textContent` receipt rendering inside a script-free sandboxed iframe (`client/lib/billing/receipt.ts`).
- **Honest gap:** No external payment provider (`Stripe`/`Razorpay`) is integrated; live `/assistant/chat` credit deduction awaits migration `024` rollout.

### Slice 4 — COMPLETED LOCALLY (Uncommitted, Pending Approval)
Closed application-layer gaps with negative security tests + independent adversarial review (all 4 blocking findings fixed):
- **`RSK-08`**: Forced `rejectUnauthorized: true` default in `database.config.ts`, `run-migrations.js`, `run-schema.js`, `init-db.js`, and `redis-tls.util.ts` (blocks `false` override in `production`).
- **`RSK-10`**: Signed HS256 `jwt.verify()` on `logout()`; atomic `setIfNotExists('blacklist:jti:...', 'revoked')` on `resetPassword()`; step-up auth on `POST /auth/2fa/setup` (preserving active 2FA secret in `pendingTotpSecrets` until verified; `settings/page.tsx` sends step-up payload); fail-closed `ChatGateway` `isSocketSessionActive` (`exp` + `jti` + `user_sessions.revoked_at` + `verifyActiveSessionState` inside `try/catch`) enforced on all 7 session-bound handlers (`join_room`, `heartbeat`, `send_message`, `typing`, `cursor_update`, `lock_section`, `unlock_section`).
- **`RSK-12`**: Hard-gated `POST /auth/saml/acs` in `production` (`401` without `SAML_IDP_CERT`, `503` without `SAML_VERIFIED_XML_CRYPTO=true`).
- **`RSK-13`**: HTML-escaped all dynamic fields & validated `FRONTEND_URL` scheme in `EmailService`; honest `success: false` on Resend errors/missing key in `production`. Escaped `<` as `\u003c` in `client/app/page.tsx` JSON-LD.

### Remediation 005 / Slice 5 — COMPLETED LOCALLY (Uncommitted, Pending Approval & Live PG16 Verification)
Closed `RSK-11` and `RSK-02` immutable `organization_id` carry-over with canonical `v2` hashing, monotonic `chain_seq` pagination, append-only triggers, and independent adversarial review (all 6 blocking findings `B1`–`B6` fixed):
- **`RSK-11`**: Added `audit-hash.util.ts` (JSON-array `v2` preimage, `canonicalizeJson`, `timingSafeHexEqual`, honest legacy classification); migration `025` (`chain_seq` identity, `hash_version`, immutable `organization_id`, idempotent legacy-only pre-trigger backfill, `UPDATE`/`DELETE`/`TRUNCATE` triggers); unified `AuditInterceptor` & `BillingService.appendBillingAudit` on `v2`; full keyset-paginated `verifyLedgerIntegrity()` (no 500-cap, `VERIFICATION_ERROR` when DB uninitialized, `INCOMPLETE` on abort/timeout); `exportSignedProof()` embeds explicit `proofScope`, `verificationStatus`, `completed`, and `signatureAlgorithm`.

### Remediation 006 / Slice 6 — COMPLETED LOCALLY (Uncommitted, Pending Approval & Live PG16/Gemini Verification)
Closed `RSK-15` and `RSK-21` with embedding-space isolation, non-destructive vector quarantine (mig `026`), fictional citation removal, exact DOI verification, fail-closed dual-table cost-cap enforcement across chat/autocomplete/embeddings, and two-pass independent adversarial review (`PASS`, all 6 blocking findings resolved; `opportunities/page.tsx` explicitly deferred due to pre-existing unstaged diff).

### Remediation 007 / Slice 7 — COMPLETED LOCALLY (Uncommitted, Pending Approval & Live PG16/S3 Verification)
Closed `RSK-08` residual (all operational scripts), backup/restore/storage layer of `RSK-16`, and GDPR/upload ordering in `RSK-19`. 2-pass independent adversarial DR review verified Items 1–11 fixed and caught 1 final GUC typo (`app.current_role` → `app.current_user_role` in mig `027`), fixed immediately afterward.

### Remediation 008 / Slice 8 — COMPLETED LOCALLY (Uncommitted, Pending Approval & Operator Secret Setup)
Closed `RSK-16` (observability, scheduled jobs, cron auth, alerting, runbooks) and the global ops RBAC portion of `RSK-18`. Independent 2-pass adversarial review caught 9 blocking findings (`B1`–`B9`) in Pass 1 (all closed in Pass 2) plus 1 class-level guard concatenation regression (`B6-R1` on `IngestionController`) in Pass 2, fixed immediately afterward with explicit `Reflect.getMetadata` regression checks (no 3rd reviewer pass executed).

### Exact Next Recommended Sequence
1. **Fresh Cambium Engineering Maturity Reassessment** to re-score all 8 completed remediation slices (`Slices 1–8`) and establish the verified P2 backlog (including `RSK-04` circular RLS recursion fix + non-superuser DB role activation as its own isolated DB slice).
2. **External operator setup & live PG16 verification:** Commit/push Slices 6–8 once approved, configure `CAMBIUM_API_URL`, `CAMBIUM_CRON_KEY`, `CRON_API_KEY_SHA256`, `ALERT_WEBHOOK_URL`, `REDIS_URL`, and free-tier R2/Supabase S3 env vars, and run live PG16 migration (`023`–`027`) + `pg_dump`/`pg_restore` drill in Linux/CI.
