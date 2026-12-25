# Sprint 1 — Authoritative Defect Register (Verified & Deduplicated)

> **Baseline:** `engineering/two-sprint-product-transformation` @ `f245237`
> **Verification Authority:** `@verifier` independent sign-off (`#15`).
> **Fields per Defect (14):** ID · Canonical · Title · Severity · Status · Domain · Affected Role(s) · Exact File:Line · Evidence Type · Observed vs Expected · Root Cause · Recommended Fix · Required Regression Test · Verifier Sign-Off.

---

## 1. Canonical P0 & P1 Defects (`CAN-01` – `CAN-16`)

### `CAN-01` (from `S1-SEC-01`, `S1-BE-15`) — RLS Policies Inert at Runtime + GUC Drift
- **Severity:** `P0` · **Status:** `FAIL` · **Domain:** Security / Database RLS · **Roles:** All tenants & users
- **Exact File:Line:** `server/src/database/rls-context.util.ts:15-29`; `migrations/006:63-64`; `migrations/008:163-167,198-202`; `migrations/013:31-38`; `migrations/016`
- **Evidence Type:** Source inspection + grep
- **Observed vs Expected:** Expected per-request DB RLS enforcement using consistent `app.current_*` GUCs. Actual: `withRlsContext` has **zero runtime callers** (only `ws1-security-trust.spec.ts:14,175,187`); `006`/`008` use `app.user_id`/`app.user_role` instead of `app.current_user_id`/`app.current_user_role`; `013:31-38` sets `NO FORCE ROW LEVEL SECURITY` on 8 tables; `016` has no RLS.
- **Root Cause:** Missing NestJS request-scoped RLS interceptor / non-`BYPASSRLS` DB role + inconsistent GUC naming across migrations.
- **Recommended Fix:** Wire request-scoped `withRlsContext()` (or transaction interceptor under non-owner app role) and add migration `020` unifying GUCs to `app.current_user_id` / `app.current_user_role` and enforcing active membership predicates.
- **Required Regression Test:** Live PG16 integration test asserting cross-tenant `SELECT` returns `0` rows under app DB role.
- **Verifier Sign-Off:** **CONFIRMED (`P0`)**

### `CAN-03` (from `S1-SEC-04`, `S1-BE-04`) — Non-ACCEPTED / Revoked / Expired Members Retain Access to Uploads, RAG & Project Chat
- **Severity:** `P0` · **Status:** `FAIL` · **Domain:** Authorization / Collaboration / AI RAG · **Roles:** `INVITED`, `DECLINED`, `SUSPENDED`, `REVOKED`, `EXPIRED` workspace members
- **Exact File:Line:** `server/src/modules/upload/upload.service.ts:108-123,386-393`; `server/src/modules/assistant/assistant.service.ts:331-341`; `server/src/modules/chat/chat.controller.ts:89-96`
- **Evidence Type:** Source inspection (line numbers corrected by `@verifier`)
- **Observed vs Expected:** Expected immediate denial for any member without `status='ACCEPTED'`, `revokedAt IS NULL`, and unexpired `expiresAt`. Actual: `UploadService` omits `status='ACCEPTED'` and `revokedAt`; `AssistantService.resolveCallerWorkspaceIds()` omits `status`, `expiresAt`, and `revokedAt`; `ChatController.assertRoomAccess` (`project:`) checks row existence only.
- **Root Cause:** Ad-hoc membership predicates duplicated per service without a shared active-membership helper.
- **Recommended Fix:** Extract shared `getActiveMembershipFilter()` requiring `status='ACCEPTED'`, `revokedAt IS NULL`, `(expiresAt IS NULL OR expiresAt > NOW())` and apply across all 3 services (plus `SearchService`).
- **Required Regression Test:** Integration tests proving `403`/empty results for `INVITED`, `DECLINED`, `REVOKED`, and expired members across Upload, RAG, and REST `project:` chat.
- **Verifier Sign-Off:** **CONFIRMED (`P0`)**

### `CAN-02` (from `S1-SEC-03`, `S1-BE-01`, `S1-BE-05`) — `SharingService` Crashes on `upload_artifact` & Grants Are Never Enforced
- **Severity:** `P1` *(downgraded from `S1-BE-01` P0 — zero client callers yet)* · **Status:** `FAIL` · **Domain:** Sharing / Security · **Roles:** Owner, Recipient
- **Exact File:Line:** `server/src/modules/sharing/sharing.service.ts:53,71,156-162,225-242`; `migrations/008:181` (`uploader_id`)
- **Evidence Type:** Source inspection + repo-wide grep
- **Observed vs Expected:** Expected sharing to verify ownership, persist grants, enforce access/revocation across read/download/RAG/chat, and be usable from UI. Actual: `createShare` queries nonexistent `upload_artifacts.owner_id` (real column `uploader_id`), skips ownership check for `research_opportunity`, ignores `WORKSPACE` scope, never revokes shares on `removeMember`, `canAccessResource()` has **0** callers outside `sharing/`, and `client/` has **0** sharing API callers.
- **Root Cause:** Column name mismatch + incomplete integration across resource services and UI.
- **Recommended Fix:** Fix `owner_id` → `uploader_id`; validate `organizationId`/`workspaceId`/`research_opportunity`; inject `canAccessResource()` into `UploadService`, `ProjectsService`, `DocumentRetrievalService`, `ChatController`, `ChatGateway`; cascade revocation on `removeMember`; build share UI or keep hidden until wired.
- **Required Regression Test:** Share upload artifact → recipient reads (`200`) → owner `DELETE /shares/:id` → recipient immediately gets `403` across REST, Search, and RAG.
- **Verifier Sign-Off:** **CONFIRMED (`P1`)**

### `CAN-04` (from `S1-BE-03`, `S1-SEC-07`) — Invitation Self-Reinstatement by Revoked / Declined / Expired Members
- **Severity:** `P1` *(calibrated: `S1-BE-03` P0→P1, `S1-SEC-07` P2→P1)* · **Status:** `FAIL` · **Domain:** Workspaces / AuthZ · **Roles:** `DECLINED`, `SUSPENDED`, `REVOKED`, `EXPIRED` members
- **Exact File:Line:** `server/src/modules/projects/projects.service.ts:449-499`
- **Evidence Type:** Source inspection
- **Observed vs Expected:** Expected `/projects/:id/invitations/accept` to accept only `status === 'INVITED'` and unexpired rows. Actual: no state-transition or `expiresAt` guard exists — removed/declined/expired members can POST accept and reinstate themselves to `ACCEPTED`.
- **Root Cause:** Missing state machine check in `respondToInvitation`.
- **Recommended Fix:** Reject with `403`/`409` unless `member.status === 'INVITED'` and `(!member.expiresAt || member.expiresAt > now)`.
- **Required Regression Test:** `DECLINED`, `SUSPENDED`, `REVOKED`, and expired members calling `/invitations/accept` receive `403`/`409`.
- **Verifier Sign-Off:** **CONFIRMED (`P1`)**

### `CAN-05` (from `S1-BE-02`, `S1-BE-09`, `S1-SEC-08`, `S1-QA-05`) — `ChatGateway` Blocks All `dm:` Rooms & Swallows DB Write Failures
- **Severity:** `P1` *(downgraded from `S1-BE-02` P0 — REST DM still works)* · **Status:** `FAIL` · **Domain:** Real-Time Messaging / Reliability · **Roles:** All authenticated users
- **Exact File:Line:** `server/src/modules/chat/chat.gateway.ts:92-100,345-383,569-605`; `client/app/(protected)/messages/page.tsx:223-227,363`
- **Evidence Type:** Source inspection
- **Observed vs Expected:** Expected live DM delivery, participant ACL enforcement, and atomic DB persistence before broadcast. Actual: `room.includes(':') => false` rejects every `dm:`, `scholar:`, and `inbox:` room; UI joins rejected `"direct_messages"` and never renders incoming WS `messages`; DB save errors are swallowed with `logger.warn` yet `new_message` broadcasts and `{ success: true }` returns; `PUBLIC` project rooms allow non-member send/lock; `roomPresence`/`sectionLocks` are in-memory `Map`s.
- **Root Cause:** Divergent REST vs WS authorization and persistence paths.
- **Recommended Fix:** Unify REST/WS in `ChatService`; verify `dm:` participant membership + active `project:` membership (`revokedAt`, `expiresAt`); persist before broadcast (return `{ success: false }` on error); restrict `PUBLIC` room mutations to members; back presence/locks with Redis TTL when available; merge live WS messages in UI.
- **Required Regression Test:** Two-user WS test for `dm:` delivery + non-participant rejection + simulated DB error emits no broadcast and returns `success: false`.
- **Verifier Sign-Off:** **CONFIRMED (`P1`)**

### `CAN-06` (from `S1-SEC-05`, `S1-BE-07`, `S1-UX-07`) — Peer Review Missing Assignment/COI Enforcement & Hardcoded UI
- **Severity:** `P1` · **Status:** `FAIL` · **Domain:** Peer Review / Integrity · **Roles:** `ExternalReviewer`, `PI`, `Researcher`, `R&DDirector`
- **Exact File:Line:** `server/src/modules/peer-review/peer-review.controller.ts:139-174,256-282`; `client/app/(protected)/peer-review/page.tsx:39-125,213-269,418-458`
- **Evidence Type:** Source inspection
- **Observed vs Expected:** Expected only assigned non-author reviewers to evaluate manuscripts, with dynamic UI inputs and editorial decisions. Actual: `POST /evaluations` checks neither active `peer_review_assignments` nor `author_id !== user.id`; `assignReviewer` omits `author_id` and UUID validation; no editorial decision endpoint exists; UI hardcodes `CAMBIUM-MS-9204`, static scores, fake `CO_AUTHORS`, and static COPE metrics, with zero calls to `/assignments`.
- **Root Cause:** Incomplete backend workflow wiring and placeholder frontend screen.
- **Recommended Fix:** Enforce active assignment + COI check in `submitEvaluation`, transition assignment to `'SUBMITTED'` transactionally, add `authorId` & UUID validation in `assignReviewer`, add editorial decision endpoint + notifications, scope credit matrix by manuscript membership, and wire interactive UI inputs.
- **Required Regression Test:** Unassigned, revoked, and author users get `403` on `POST /evaluations`; valid assigned reviewer updates status to `SUBMITTED` with `author_id` redacted.
- **Verifier Sign-Off:** **CONFIRMED (`P1`)**

### `CAN-07` (from `S1-SEC-06`) — Auth Lifecycle Gaps (Org Invites, TOTP, `sid` Revocation, Races, ORCID/SAML)
- **Severity:** `P1` · **Status:** `FAIL` · **Domain:** Identity & Authentication · **Roles:** All users / Admins / SSO users
- **Exact File:Line:** `settings-security.controller.ts:108-113,143-147,253-295`; `email.service.ts:39`; `auth.service.ts:145-195,337-359,624-644,753-805,1164-1196,1272-1300`; `jwt-auth.guard.ts:48-61`; `saml.controller.ts:61-65,89-91`; `saml.service.ts:264-308`
- **Evidence Type:** Source inspection
- **Observed vs Expected:**
  1. `POST /api/auth/invites` lacks `@Roles` guard and calls nonexistent `emailService.sendEmail()` (real method: `sendMail()`).
  2. `register()` ignores `pendingInvite.role` and updates invite non-atomically outside transaction.
  3. TOTP DB lookup fails open on catch; invalid TOTP codes skip `handleFailedAttempt()` lockout; `totp_secret` stored plaintext (`018:7`).
  4. `JwtAuthGuard` does not check `user_sessions.revoked_at` via `sid` (single-device revoke leaves access token valid up to 15 min).
  5. `refreshSession()` uses non-atomic `isBlacklisted` → `blacklistJti` and fails open on DB error.
  6. `verifyOtp()` uses non-atomic read-modify-write on `attempts`/`usedAt`.
  7. `resetPassword()` omits `revokeAllDbSessions(user.id)`.
  8. Non-prod `orcidLogin()` allows login with ORCID string alone; OAuth logins skip `createUserSession()` (`sid`).
  9. `SamlController`/`SamlService` accept unsigned assertions outside prod, use regex XML-DSig without C14N, keep `seenAssertionIds` in-memory, and mint JWTs with synthetic non-persisted UUIDs.
- **Root Cause:** Incremental feature additions shipped without unified session/crypto hardening.
- **Recommended Fix:** Guard invites + fix `sendMail` + transactional redemption; fail closed + lockout + AES-256-GCM on TOTP; verify `sid` in `JwtAuthGuard`; atomic Lua/SQL updates on refresh & OTP; call `revokeAllDbSessions` on password reset; gate ORCID mock explicitly; create `user_sessions` on OAuth; upgrade SAML to `xml-crypto` + persisted users (if SSO enabled).
- **Required Regression Test:** Auth integration suite covering invite RBAC + email mock, TOTP brute-force lockout, immediate `sid` revocation returning `401`, concurrent refresh/OTP race (`1` success, `1` reject), and password-reset session invalidation.
- **Verifier Sign-Off:** **CONFIRMED (`P1`)**

### `CAN-08` (from `S1-SEC-02`, `S1-BE-15`) — `'RDDirector'` Role-String Mismatch in Migrations `017`–`019` & Invite DTO
- **Severity:** `P1` · **Status:** `FAIL` · **Domain:** Database RLS / RBAC · **Roles:** `R&DDirector`, Org Admins
- **Exact File:Line:** `migrations/017_peer_reviews_and_credit.sql:45,56`; `migrations/018_settings_totp_sessions_invites.sql:60`; `migrations/019_collaboration_sharing_and_reviews.sql:91`; `settings-security.controller.ts:108-113`
- **Evidence Type:** Source & SQL inspection
- **Observed vs Expected:** Canonical enum is `'R&DDirector'`. Migrations `017`–`019` check `'RDDirector'`, silently denying `R&DDirector` under RLS once `CAN-01` is active. `CreateOrgInviteDto.role` accepts non-enum strings.
- **Root Cause:** Missing `&` in SQL literals and unaligned DTO allowlist.
- **Recommended Fix:** Migration `020` updating all three policies to `'R&DDirector'`; change `CreateOrgInviteDto.role` to `@IsIn(Object.values(UserRole))`.
- **Required Regression Test:** Automated policy-literal check + PG16 RLS test executing as `R&DDirector`.
- **Verifier Sign-Off:** **CONFIRMED (`P1`)**

### `CAN-09` (from `S1-BE-06`, `S1-QA-04`, `S1-SEC-07`) — Non-Atomic Optimistic Concurrency on `workspace_documents`
- **Severity:** `P1` · **Status:** `FAIL` · **Domain:** Collaboration / Data Integrity · **Roles:** Workspace collaborators
- **Exact File:Line:** `server/src/modules/projects/projects.service.ts:1095-1150`; `workspace-document.entity.ts:35`; `migrations/015_integrity_and_reliability_constraints.sql:19-20`
- **Evidence Type:** Source & SQL inspection (`@verifier` rejected `S1-QA-04`'s claim that `UNIQUE(document_id, version)` was missing — `015:19-20` creates `uq_workspace_doc_revisions_doc_ver`)
- **Observed vs Expected:** Expected one `200` and one `409 VERSION_CONFLICT` on concurrent edits with identical `expectedVersion`, with zero corrupted state. Actual: non-transactional `findOne` → JS check → `save()` mutates `workspace_documents`, then the losing request hits `uq_workspace_doc_revisions_doc_ver` (`500`). Client has **0** `expectedVersion` callers.
- **Root Cause:** Read-check-write outside atomic conditional `UPDATE`.
- **Recommended Fix:** Execute in `dataSource.transaction` with `UPDATE workspace_documents SET ..., version = version + 1 WHERE id = $1 AND project_id = $2 AND version = $3 RETURNING *`; return `409 ConflictException` if `0` rows affected before inserting revision; wire `expectedVersion` + conflict UI.
- **Required Regression Test:** `Promise.all` two saves with `expectedVersion: 1` → exactly one `200` (`v2`) and one `409`, 1 revision row for `v2`.
- **Verifier Sign-Off:** **CONFIRMED (`P1`, corrected)**

### `CAN-10` (from `S1-QA-01`, `S1-QA-11`) — Persistent CI Playwright E2E Failure & Critical Coverage Gaps
- **Severity:** `P1` · **Status:** `FAIL` · **Domain:** CI/CD / QA · **Roles:** Engineering / All users
- **Exact File:Line:** `.github/workflows/ci.yml:305-345`; `playwright.config.ts:7,24`; `tests/e2e/02:7`, `05:32-71`, `09:122-128`, `10:127`, `12:11`; `opportunities/page.tsx:1318-1339`
- **Evidence Type:** GitHub check-runs API (`f245237` run `51627706096`, `failure` in 9m41s) + source inspection (`playwright-report` artifact `17785489675` requires GH auth → exact failing line `NOT VERIFIED`)
- **Observed vs Expected:** Expected green E2E gate covering core multi-role journeys. Actual: `ci.yml` never seeds DB fixtures (forcing external OpenAlex fallback under `networkidle`), `09` has tight `6.5s` timeout vs ~`5.1s` intro/count-up animations, all tests share one Redis IP rate-limit bucket (`CAN-11`), and **8 core Sprint 1 journeys have zero E2E coverage** (multi-role RBAC, TOTP 2FA, invite redemption, sharing/revocation, DM reload/eviction, peer-review blinding, `/api/v1/search` ACLs, doc `409`).
- **Root Cause:** Unseeded CI DB + `networkidle` flakiness + shared IP rate limiting + missing journey tests.
- **Recommended Fix:** Seed deterministic E2E fixtures in CI (or mock external OpenAlex), replace `networkidle` with explicit assertions, fix `09` intro timing, resolve `CAN-11`, and add the 8 missing E2E/PG16 specs.
- **Required Regression Test:** `ci.yml` `Playwright E2E & Accessibility Suite` green `< 4 min` with `E2E_STRICT_API=1` and Redis active.
- **Verifier Sign-Off:** **CONFIRMED (`P1`; raw log line `NOT VERIFIED`)**

### `CAN-11` (from `S1-QA-02`, `S1-SEC-11`) — Global `NetworkRateLimiterGuard` Runs Before `JwtAuthGuard`
- **Severity:** `P1` *(upgraded from `S1-SEC-11` P3 — impacts NATed campuses & CI E2E)* · **Status:** `FAIL` · **Domain:** Reliability / Security · **Roles:** All users behind shared NAT / CI runners
- **Exact File:Line:** `server/src/app.module.ts:88-94`; `server/src/modules/network/network-rate-limiter.guard.ts:75-85`; `server/src/common/redis/redis.service.ts:255-269`; `network-rate-limiter.guard.spec.ts:13-19`
- **Evidence Type:** Source inspection
- **Observed vs Expected:** Expected per-user rate limits for authenticated traffic and atomic TTLs in Redis. Actual: `APP_GUARD` executes before controller `JwtAuthGuard`, so `req.user` is always `undefined` (all users share `ip:<ip>` 120 req/min); `checkRateLimit` runs non-atomic `INCR`+`TTL` then `EXPIRE`; unit test sets ignored `x-real-ip` header.
- **Root Cause:** Guard execution order + non-atomic Redis commands.
- **Recommended Fix:** Key authenticated limits after JWT decode (middleware/post-auth guard); use atomic Lua script (`INCR` + conditional `EXPIRE`); update unit spec to set `req.ip`.
- **Required Regression Test:** Two JWTs from same IP get independent buckets; Redis key always has `TTL > 0`.
- **Verifier Sign-Off:** **CONFIRMED (`P1`)**

### `CAN-12` (from `S1-QA-03`) — BullMQ Shares Single `ioredis` Connection & Disables Reconnect
- **Severity:** `P1` · **Status:** `FAIL` · **Domain:** Reliability / Queues · **Roles:** Async ingestion, email, indexing
- **Exact File:Line:** `server/src/common/queues/queue.service.ts:62-75,88-91,139-145`
- **Evidence Type:** Source inspection
- **Observed vs Expected:** Expected isolated BullMQ Worker connections and bounded retry backoff. Actual: 4 `Queue`s and all blocking `Worker`s share one `ioredis` connection (risking `BZPOPMIN` starvation/deadlock), and `retryStrategy: () => null` disables reconnects permanently after any transient blip.
- **Root Cause:** Shared connection client & disabled retry strategy.
- **Recommended Fix:** Call `.duplicate()` per `Worker` (`maxRetriesPerRequest: null`) and configure bounded exponential `retryStrategy`.
- **Required Regression Test:** Integration test processing concurrent jobs across 2 queues while dropping and restoring Redis.
- **Verifier Sign-Off:** **CONFIRMED (`P1`)**

### `CAN-13` (from `S1-QA-07`) — `render.yaml` Redis Misplacement, `allkeys-lru` Eviction & Prod CORS
- **Severity:** `P1` · **Status:** `FAIL` · **Domain:** Deployment / Infrastructure · **Roles:** Production stability & security
- **Exact File:Line:** `render.yaml:37,43-46,75-87`; `docker-compose.yml:36`
- **Evidence Type:** Source inspection (line number for `CORS_ORIGIN` corrected to `37` by `@verifier`)
- **Observed vs Expected:** Expected valid Render Blueprint, safe Redis eviction policy, and strict prod CORS. Actual: `type: redis` sits under `databases:` instead of `services:`; `allkeys-lru` on shared Redis can evict BullMQ jobs, revoked JWT `jti` blacklists, login lockouts, and idempotency keys; prod `CORS_ORIGIN` includes `http://localhost:3000` and mismatched hostname.
- **Root Cause:** Blueprint syntax/policy drift.
- **Recommended Fix:** Move Redis under `services:` with `noeviction` (or split cache vs security/queue Redis); remove `localhost` from prod `CORS_ORIGIN`; align Render API/client URLs.
- **Required Regression Test:** CI YAML/Blueprint validation + config test asserting `noeviction` for queue/security Redis.
- **Verifier Sign-Off:** **CONFIRMED (`P1`)**

### `CAN-14` (from `S1-QA-08`, `S1-QA-09`) — Broken Backup / Restore Scripts & Silent Exit `0`
- **Severity:** `P1` · **Status:** `FAIL` · **Domain:** Disaster Recovery / Ops · **Roles:** Operations / Data safety
- **Exact File:Line:** `scripts/backup-db.mjs:170-185`; `scripts/restore-db.mjs:169,189-195`; `scripts/backup-db.sh:50-53`; `scripts/restore-db.sh:60-69`
- **Evidence Type:** Source inspection
- **Observed vs Expected:** Expected lossless snapshot-consistent backups and loud failures when CLI tools are missing. Actual: `backup-db.mjs` emits `ARRAY[...]` for JSONB arrays, JSON-stringifies `Buffer`/`bytea`, lacks `REPEATABLE READ`, and buffers full dump in RAM; `restore-db.mjs` breaks multi-line `DO $$` blocks and swallows errors inside a single `BEGIN...COMMIT` (aborting transaction); `backup-db.sh` uploads `-- CAMBIUM MOCK BACKUP` to S3 and exits `0` when `pg_dump` is missing; `restore-db.sh` runs only `gunzip -t` and exits `0` when `psql` is missing (and omits `-v ON_ERROR_STOP=1`).
- **Root Cause:** Custom SQL serializer bugs and fallback mock paths returning success.
- **Recommended Fix:** Prefer `pg_dump`/`pg_restore` (custom format) or type-aware streaming serializer inside `REPEATABLE READ`; add `SAVEPOINT` / remove error swallowing; exit non-zero when `pg_dump`/`psql` absent unless `--dry-run`; pass `-v ON_ERROR_STOP=1`.
- **Required Regression Test:** PG16 CI round-trip backup/restore test (JSONB arrays, `bytea`, multi-line `DO $$`) + shell test asserting non-zero exit when binaries absent.
- **Verifier Sign-Off:** **CONFIRMED (`P1`)**

### `CAN-15` (from `S1-UX-01`) — Live `/institution` Navigation Links Return `HTTP 404`
- **Severity:** `P1` · **Status:** `FAIL` · **Domain:** Public Navigation / UX · **Roles:** Public Visitor / Institutional User
- **Exact File:Line:** `client/components/landing/LandingMegaNav.tsx:424`; `client/app/page.tsx:3141,3231,3961`
- **Evidence Type:** Live HTTP `404` + Playwright DOM + Source
- **Observed vs Expected:** Expected valid destination. Actual: `https://cambium-research.vercel.app/institution` returns `HTTP 404` (`client/app/institution/page.tsx` absent; only `/institution-sso` exists).
- **Root Cause:** Link target mismatch after route rename/consolidation.
- **Recommended Fix:** Update links to `/institution-sso` (or add `/institution` landing/redirect).
- **Required Regression Test:** Playwright link crawler asserting every href in landing + mega-menu returns `< 400` (or intentional `307`).
- **Verifier Sign-Off:** **CONFIRMED (`P1`)**

### `CAN-16` (from `S1-UX-03`–`06`) — Mocked / Hardcoded Data Presented as Live Across Core Screens
- **Severity:** `P1` · **Status:** `MOCKED` · **Domain:** Frontend UX / Product Trust · **Roles:** Public & Authenticated users
- **Exact File:Line:** `client/app/contact/page.tsx:82-108`; `client/app/(protected)/messages/page.tsx:68-227,265-272,331-334,393-427`; `client/app/(protected)/workspace/page.tsx:3016-3063`; `client/app/(protected)/settings/page.tsx:438,480-496,514,557,1017,1614-1692,1767,1940-1985,2081`
- **Evidence Type:** Source inspection
- **Observed vs Expected:** Expected real empty states or persisted backend records, never fake confirmations or seeded personas. Actual: `/contact` saves to `localStorage` with `setTimeout(700)` and claims receipt; `/messages` merges fake `INITIAL_SCHOLARS` and hardcodes `"Imthiyas"`; `/workspace` runs fake 45s auto-save and replica sync toast; `/settings` defaults ORCID to sandbox `0000-0002-1825-0097`, merges hardcoded `members`, renders hardcoded `pubs`/`auditEvents`, has 2 dead publication buttons, and retains 3 `"Preview only"` buttons.
- **Root Cause:** Demo seed arrays left active alongside live API hydration.
- **Recommended Fix:** Remove fake seed arrays and timers; bind to real APIs + current user; show honest empty states or clearly disabled `"Coming soon"` status for unbuilt actions.
- **Required Regression Test:** Render tests with empty API responses asserting zero fake personas, zero sandbox ORCID defaults, and no false success toasts.
- **Verifier Sign-Off:** **CONFIRMED (`P1`)**

---

## 2. Verified P2 & P3 Defects

| ID | Sev | Status | File:Line | Summary | Verifier |
| :--- | :---: | :--- | :--- | :--- | :--- |
| `S1-SEC-09` | **P2** | `FAIL` | `opportunities.service.ts:50-51,100`; `user.entity.ts` | Public opportunities endpoints leak creator fields (`email`, `orcidId`, `organizationId`, `departmentId`, `status`, `tokenVersion`); only `passwordHash` has `select: false`. Fix: project `{ id, fullName, institution }`. | Spot-checked |
| `S1-SEC-10` | **P2** | `FAIL` | `authorization-policy.service.ts:183,198-206` | `verifyActiveSessionState` fails open (`if (!user) return;`) and trusts JWT `role`/`orgId`/`deptId` without DB refresh. | Spot-checked |
| `S1-SEC-12` | **P3** | `PARTIAL` | `billing.service.ts:28-40`; `subscription.guard.ts:39-40` | Non-prod allows self-upgrade to `pro`; `SubscriptionGuard` trusts JWT `subscriptionTier` over DB if present. | Auditor read |
| `S1-BE-08` | **P2** | `PARTIAL` | `projects.service.ts:391,478,765,798,1215`; `chat.gateway.ts:366-383` | `ProjectsService` writes `ctx.notifRepo.save` directly (bypassing prefs/dedup/WS); mention check omits `expiresAt`; `ChatGateway` & `PeerReviewController` emit zero notifications. | Spot-checked |
| `S1-BE-10` | **P2** | `PARTIAL` | `projects.service.ts:520,744,950,1192` | `updateMemberRole` omits `ACCEPTED`/owner-demotion guards; `transferOwnership` omits `expiresAt`/`creditRole`; `addComment` omits same-project `parentId` check; `deleteProject` omits WS revoke/outbox event. | Auditor read |
| `S1-BE-11` | **P2** | `FAIL` | `workspace/upload/page.tsx:39-100,192`; `api.ts:487-520` | Upload ledger is `localStorage`-only (`SEED_ARTIFACTS`); `uploadArtifact` omits `workspaceId`/`dataClassification`/`aiProcessingAllowed`, skipping async RAG ingestion. | Spot-checked |
| `S1-BE-12` / `S1-UX-12` | **P2** | `FAIL` | `command-palette.tsx:480-540`; `search.service.ts:47,62,86,113,128`; `discover/page.tsx:1914-1915,2102` | `/api/v1/search` has 0 `client/` callers; command palette uses static `ITEMS`; `SearchService` swallows SQL errors, misses `project:`/`inbox:` rooms, ignores `WORKSPACE`/`INSTITUTION` shares. | Spot-checked |
| `S1-BE-13` / `S1-UX-17` | **P2/P3** | `PARTIAL` | `notifications/page.tsx:206-218,241,300-316`; `useRealtimeEvents.ts:86-92` | One-way `toggleMarkRead`; `useRealtimeEvents` collapses `DIRECT_MESSAGE`/`SHARE`/`OWNERSHIP_TRANSFER` into `"system"`; `"Preview Empty"` button exposed in prod. | Auditor read |
| `S1-BE-14` | **P2** | `PARTIAL` | `CollaborativeProjectsDesk.tsx:331,371,509,582`; `ProposalDraftsDesk.tsx:277,298` | Fake `/join?invite=...` link; silent `localStorage` fallback on project create; `409` swallowed on drafts; comment ordering mismatch. | Auditor read |
| `S1-QA-06` | **P2** | `PARTIAL` | `idempotency.interceptor.ts:159-220`; `redis.service.ts:130-195` | Mid-request Redis errors fall back silently to per-process `memoryCache` (split-brain duplicates); `replayOrThrowConflict` omits `!res.headersSent` guard. | Auditor read |
| `S1-QA-10` | **P2** | `PARTIAL` | `docker-compose.yml:77,104`; `client/Dockerfile:32`; `archive-expired-grants.yml:22-25` | `NEXT_PUBLIC_API_URL` missing Docker `ARG`; compose runs migrations twice (no `SKIP_STARTUP_MIGRATIONS=true`); cron workflow silently exits `0` without `CAMBIUM_ADMIN_TOKEN`. | Spot-checked |
| `S1-UX-02` | **P2** *(downgraded from P1)* | `PARTIAL` | `Footer.tsx:10-44,90`; `PublicHeader.tsx:110`; `LandingMegaNav.tsx:287-490`; `about/pricing/contact` | Public nav/footer/CTAs redirect `307` to `/sign-in` (incl. `/help`, `/changelog`); duplicate footer targets. | Verified live |
| `S1-UX-08` | **P2** | `MOCKED` | `client/app/(protected)/lab/page.tsx:52-131,173-209,244` | Hardcoded MIT/Harvard/Stanford stats & `LAB_MEMBERS`; `localStorage` invites. | Auditor read |
| `S1-UX-09` | **P2** | `MOCKED` | `client/app/(protected)/dashboard/page.tsx:56-245,341-376` | Static feed arrays; local-only Like/Save; dead Comments/Repost buttons. | Auditor read |
| `S1-UX-10` | **P2** | `MOCKED` | `client/app/(protected)/community/page.tsx:116-220,425-718` | `localStorage`-only posts, follows, connections, and seeded reviews. | Auditor read |
| `S1-UX-11` | **P2** | `MOCKED` | `client/app/(protected)/portfolio/page.tsx:354-402,607,616` | Hardcoded `"Imthiyas, Ph.D."` and sandbox ORCID `0000-0002-1825-0097`. | Auditor read |
| `S1-UX-13` | **P2** | `PARTIAL` | `client/app/(protected)/opportunities/page.tsx:131-180,1268-1339` | Static `STRONG_MATCHES` fallback; `localStorage` bookmark drift. | Auditor read |
| `S1-UX-14` | **P2** | `FAIL` | `client/app/contact/page.tsx:353-451` | WCAG 2.2 AA: `inputsNoLabel: 6`, `hasMain: false` (skip link target missing). | Browser + Source |
| `S1-UX-15` | **P3** | `FAIL` | `client/app/about/page.tsx` | Missing `<main id="main-content">` landmark. | Browser + Source |
| `S1-UX-16` | **P3** | `FAIL` | `client/app/page.tsx:1718` + 4 `<img>` assets | Inline search lacks `aria-label`; 4 images missing `alt`. | Browser + Source |
| `S1-UX-18` | **P3** | `PARTIAL` | `page.tsx:120-290,707,776,1111,1718,4143`; `discover/page.tsx:647,2083,2102` | Inconsistent index counts (`250M+`/`240M+`/`120M+`/`85,000+`); dead `Nav()` helper. | Auditor read |
| `S1-UX-19` | **P3** | `PASS` (note) | `forgot-password`, `verify-otp`, `reset-password` | Clean 3-step UX (`200 OK`); functional email OTP delivery `NOT VERIFIED`. | Browser + Source |

---

## 3. Rejected, Downgraded & Corrected Claims Log (`@verifier`)

| Claim | Action | Reason / Evidence |
| :--- | :--- | :--- |
| `S1-QA-04`: "Migration `010` lacks `UNIQUE(document_id, version)` so duplicate revisions are written silently" | **REJECTED** | `015_integrity_and_reliability_constraints.sql:19-20` creates `uq_workspace_doc_revisions_doc_ver` (and `:45,71` enforce `expires_at` on doc RLS). True bug (`CAN-09`): concurrent saves mutate `workspace_documents` before hitting `500` unique violation. |
| `S1-BE-01` (`P0`) | **DOWNGRADED → P1** | Sharing UI has `0` `client/` callers yet. |
| `S1-BE-02` (`P0`) | **DOWNGRADED → P1** | REST DM still functions; WS real-time layer is blocked. |
| `S1-BE-03` (`P0`) / `S1-SEC-07` (`P2`) | **CALIBRATED → P1** | Bounded to existing `project_members` rows, but allows revoked-member self-reinstatement (`CAN-04`). |
| `S1-UX-02` (`P1`) | **DOWNGRADED → P2** | `/help` and `/changelog` intentionally `307` auth-gated (UX/discoverability gap, not broken crash). |
| `S1-SEC-11` (`P3`) / `S1-QA-02` (`P1`) | **UPGRADED → P1** | Shared IP bucket breaks NATed campus users and CI E2E (`CAN-11`). |
| Line numbers (`upload.service.ts`, `projects.service.ts`, `render.yaml`) | **CORRECTED** | Verified lines recorded in `CAN-03`, `CAN-09`, and `CAN-13` above. |
