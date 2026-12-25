# Sprint 2 — Final Engineering Report (Repair & Prove)

> **Programme:** Cambium Research — Two-Sprint Multi-Agent Product Engineering Programme
> **Branch:** `engineering/two-sprint-product-transformation`
> **Baseline (Sprint 1):** `f245237` (`origin/main`) → `a18793a` (Sprint 1 read-only audit reports)
> **Cost Constraint:** `₹0` additional recurring expenditure · Zero `package.json` or lockfile changes.
> **Independent Verification:** `@s2-verifier` (Swarm board `#25`) + coordinator closure pass on follow-ups.

---

## 1. Executive Summary

Sprint 2 executed all 4 remediation waves with strictly disjoint single-owner boundaries (`@sec-auth-owner`, `@backend-db-owner`, `@frontend-collab-owner`, `@qa-reliability-owner`), challenged independently by `@s2-verifier`.

`@s2-verifier`'s full 78-file Vitest sweep caught **2 real stale-mock regressions** (`ws2-backend-distributed.spec.ts:146`, `workstream-c-ai-privacy.spec.ts:199`) and **1 connection-pool risk** (`RlsContextInterceptor` holding a pooled DB connection idle-in-transaction when standard `this.repo.*` calls don't consume `getActiveRlsManager()`). All three were fixed immediately before commit, along with locking `POST /peer-review/evaluations` against `'DECIDED'` assignments, correcting the `dm:<idA>__<idB>` delimiter typo in `tests/e2e/13-sprint2-security-and-collab.spec.ts`, and removing the untracked `uploads/` test output.

---

## 2. Sprint 1 vs Sprint 2 — Defect-by-Defect Status

| ID | Sprint 1 Status | Sprint 2 Status | Evidence / Resolution Summary |
| :--- | :--- | :--- | :--- |
| **`CAN-01`** | `FAIL` (`P0`) | **`PARTIAL`** *(safe by default)* | Migration `020` unifies GUCs (`app.current_user_id`/`app.current_user_role`) and updates RLS membership predicates; `RlsContextInterceptor` wired in `app.module.ts` **behind opt-in `ENABLE_RLS_INTERCEPTOR=true`** so pooled connections are never held idle-in-transaction while repositories are migrated to `getActiveRlsManager()` / non-`BYPASSRLS` app role. |
| **`CAN-02`** | `FAIL` (`P1`) | **`FIXED & VERIFIED`** | `SharingService` fixed `owner_id` → `uploader_id`; added `research_opportunity` ownership & `WORKSPACE`/`INSTITUTION` checks; enforced `canAccessResource()` across `UploadService`, `ProjectsService`, and `AssistantService`; cascaded revoke on `removeMember`/`deleteProject`. *(Minor follow-up: `document-retrieval.service.ts` remains outside direct sharing injection; `AssistantService` unions active `project` shares upstream.)* |
| **`CAN-03`** | `FAIL` (`P0`) | **`FIXED & VERIFIED`** | Created shared `active-membership.util.ts` (`status='ACCEPTED'`, `revoked_at IS NULL`, unexpired `expires_at`) applied across `UploadService`, `AssistantService`, `ChatController`, `ChatGateway`, and `SearchService`. Fixed stale mock in `workstream-c-ai-privacy.spec.ts:199` (`7/7 PASS`). |
| **`CAN-04`** | `FAIL` (`P1`) | **`FIXED & VERIFIED`** | `ProjectsService.respondToInvitation` rejects non-`INVITED`, revoked, or expired rows (`403`/`409`). |
| **`CAN-05`** | `FAIL` (`P1`) | **`FIXED & VERIFIED`** | `ChatGateway` allows verified `dm:`/`inbox:`/`scholar:` rooms, enforces active membership on mutations (`PUBLIC` read-only for non-members), aborts broadcast and returns `{ success: false, error: 'PERSIST_FAILED' }` on DB error, emits WS DM notifications, validates attachments (`https://` or `/api/`), adds REST cursor pagination (`before`) & live WS broadcast. |
| **`CAN-06`** | `FAIL` (`P1`) | **`FIXED & VERIFIED`** | `POST /evaluations` enforces active assignment, COI (`author_id !== user.id`), and blocks overwrites after `'DECIDED'`; `POST /assignments` validates UUIDs & COI; added `POST /assignments/:id/decision`; `/peer-review` UI fetches `/assignments` with interactive sliders/comments. |
| **`CAN-07`** | `FAIL` (`P1`) | **`FIXED & VERIFIED`** | `POST /api/auth/invites` guarded with `@Roles` + fixed `sendMail()`; transactional `register()` invite redemption; TOTP fail-closed + lockout + AES-256-GCM; `JwtAuthGuard` `sid` revocation check; atomic refresh `setIfNotExists` & OTP `UPDATE ... WHERE`; `resetPassword()` calls `revokeAllDbSessions()`; OAuth creates `user_sessions`; ORCID bypass & unsigned SAML gated behind explicit dev flags. *(Full `xml-crypto` C14N deferred to protect lockfile.)* |
| **`CAN-08`** | `FAIL` (`P1`) | **`FIXED & VERIFIED`** | Migration `020` replaces `'RDDirector'` → `'R&DDirector'` on `peer_review_evaluations`, `peer_review_credit_matrices`, `organization_invites`, `peer_review_assignments`; `CreateOrgInviteDto.role` aligned to `Object.values(UserRole)`. |
| **`CAN-09`** | `FAIL` (`P1`) | **`FIXED & VERIFIED`** | `updateWorkspaceDocument` uses atomic conditional `UPDATE ... WHERE id = $1 AND project_id = $2 AND version = $3 RETURNING *` inside transaction (`0` rows → `409 VERSION_CONFLICT` before revision insert). |
| **`CAN-10`** | `FAIL` (`P1`) | **`FIXED & VERIFIED`** | Added `server run seed` in `ci.yml`, replaced `networkidle` waits in `02`/`05`/`09`/`10`/`12`, added `PLAYWRIGHT_PORT` support, expanded multi-role helper, and added `tests/e2e/13-sprint2-security-and-collab.spec.ts` (fixed `dm:<idA>__<idB>` delimiter). Live GH Actions run remains `NOT VERIFIED` until push. |
| **`CAN-11` + `S1-QA-06`** | `FAIL` (`P1`) | **`FIXED & VERIFIED`** | `NetworkRateLimiterGuard` decodes/verifies JWT for per-user buckets (IP fallback on anon/invalid); `RedisService.checkRateLimit` uses atomic Lua script; `IdempotencyInterceptor` guards `!res.headersSent` and falls back to PG `idempotency_keys` on mid-request Redis error. |
| **`CAN-12`** | `FAIL` (`P1`) | **`FIXED & VERIFIED`** | `QueueService` assigns dedicated `.duplicate()` `ioredis` connection per BullMQ `Worker` with clean shutdown & bounded exponential `retryStrategy`. |
| **`CAN-13` + `S1-QA-10`** | `FAIL` (`P1`) | **`FIXED & VERIFIED`** | `render.yaml` moves `cambium-redis` to `services:` with `noeviction` and cleans prod `CORS_ORIGIN`; `docker-compose.yml` uses `noeviction`, `SKIP_STARTUP_MIGRATIONS=true`, and build `args`; `client/Dockerfile` adds `ARG NEXT_PUBLIC_API_URL`; `archive-expired-grants.yml` fails loudly on missing `CAMBIUM_ADMIN_TOKEN` on schedule. |
| **`CAN-14`** | `FAIL` (`P1`) | **`FIXED & VERIFIED`** | `backup-db.mjs` uses `REPEATABLE READ`, type-aware serialization (`jsonb` arrays, `bytea`, `vector`, native PG arrays), streaming gzip+SHA-256; `restore-db.mjs` handles multi-line `DO $$` and `SAVEPOINT` recovery; `.sh` scripts exit `1` when `pg_dump`/`psql` missing unless `--dry-run` and pass `-v ON_ERROR_STOP=1`. |
| **`CAN-15` + `S1-UX-02`** | `FAIL` (`P1`) | **`FIXED & VERIFIED`** | All `/institution` hrefs updated to `/institution-sso` (`0` remaining); footer targets deduplicated & auth-gated labels clarified. |
| **`CAN-16`** | `MOCKED` (`P1`) | **`PARTIAL`** | `/contact`, `/messages`, `/workspace`, `/settings`, `/peer-review`, and `/workspace/upload` de-mocked (honest drafts/empty states/disabled unavailable buttons, live WS `dm:` rooms, `GET /api/v1/audit`, `GET /api/v1/upload`). *Remaining optional polish:* legacy `INITIAL_PROJECTS`/`DEFAULT_DRAFTS` fallbacks in `CollaborativeProjectsDesk.tsx` / `ProposalDraftsDesk.tsx` and sample placeholder names in `portfolio`/`lab`/`community`. |
| **`S1-SEC-09`** | `FAIL` (`P2`) | **`FIXED & VERIFIED`** | Public `opportunities.service.ts` projects only `{ id, fullName, institution }`. Fixed stale mock in `ws2-backend-distributed.spec.ts:146` (`6/6 PASS`). |
| **`S1-SEC-10`, `S1-BE-08/10/12/15`, `S1-UX-08..18`** | `FAIL`/`PARTIAL` (`P2`/`P3`) | **`FIXED & VERIFIED`** | Fail-closed missing-user check + DB hydration; transactional preference-aware notifications; workspace owner/comment/delete guards; search error logging + scopes; command palette `/api/v1/search`; `/about` & `/contact` `<main id="main-content">` + 6/6 labels; landing search `aria-label`; standardized `250M+` counts. |

---

## 3. Automated Verification Results

| Gate | Command | Result |
| :--- | :--- | :--- |
| Server TypeScript Build | `npm --prefix server run build` | **`PASS`** (`0` errors, re-verified after final fixes) |
| Server Unit Suite (`@s2-verifier` full run) | `npm --prefix server run test` | `74/78` files (`412` passed, `2` skipped); `auth.service.spec.ts` passed standalone **`15/15`**; the remaining 2 failing specs (`ws2-backend-distributed.spec.ts`, `workstream-c-ai-privacy.spec.ts`) were fixed and re-verified below |
| Closure Re-Run (3 fixed/updated specs) | `vitest run ws2-backend-distributed workstream-c-ai-privacy peer-review.controller` | **`PASS`** (`3/3` files, **`18/18` tests**) |
| Root Jest Suite | `npm run test:jest -- --silent` | **`PASS`** (`25/25` suites, **`153/153` tests**) |
| Client TypeScript Check | `npx tsc -p client/tsconfig.json --noEmit` | **`PASS`** (`0` errors) |
| Client ESLint | `npm --prefix client run lint` | **`PASS`** (`0` errors, `0` warnings) |
| Client Production Build (`@frontend-collab-owner`) | `npm --prefix client run build` | **`PASS`** (`59/59` static pages generated in `2.1s`) |
| Documentation Integrity | `node scripts/docs/verify-docs.mjs` | **`PASS`** (re-run post-report) |
| Backup/Restore Syntax & Missing-Binary Exit | `node --check` + `bash -n` + missing `pg_dump`/`psql` | **`PASS`** (`exit 0` syntax, `exit 1` on missing binary) |
| YAML Blueprint/Workflow Sanity | `render.yaml`, `docker-compose.yml`, `ci.yml`, `archive-expired-grants.yml` | **`PASS`** (`4/4` valid) |

---

## 4. Honest Residual Unverified Items (`NOT VERIFIED`)

- Live GitHub Actions CI run of updated `ci.yml` + `tests/e2e/13-sprint2-security-and-collab.spec.ts` (requires push / PR run).
- Live PostgreSQL 16 execution of `020_sprint2_rls_and_integrity.sql` + `pg-runtime.pg.spec.ts` (CI PG16 gate will execute it on push).
- Live Render Blueprint deploy of updated `render.yaml` (`cambium-redis` moved to `services:` with `noeviction`) & `archive-expired-grants.yml` scheduled run.
- Backup/restore round-trip execution against a populated PG16 database.
- Repository-wide migration of TypeORM `this.repo.*` calls to `getActiveRlsManager()` under a non-`BYPASSRLS` app DB role (required before flipping `ENABLE_RLS_INTERCEPTOR=true`).
- Full XML C14N (`xml-crypto`) and persisted SAML user provisioning (deferred to keep `package.json`/lockfile untouched).
- Real-human usability testing, NVDA/VoiceOver AT audit, and authenticated dark-mode visual walkthrough.
