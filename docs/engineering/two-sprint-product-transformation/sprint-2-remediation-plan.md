# Sprint 2 — Remediation & Re-Validation Plan

> **Source of Truth:** [defect-register.md](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/docs/engineering/two-sprint-product-transformation/defect-register.md) (`CAN-01` – `CAN-16` + verified P2/P3 items)
> **Status:** **PROPOSED — AWAITING EXPLICIT USER APPROVAL.** Zero Sprint 2 code edits have started.
> **Cost Constraint:** `₹0` additional recurring expenditure.

---

## 1. Execution Model & Single-Owner Boundaries

Launch Sprint 2 as a **separate `/swarm`** on branch `engineering/two-sprint-product-transformation` with **strictly disjoint file ownership** and an independent **`@verifier`** who challenges every diff and re-runs Sprint 1's journeys (implementers never self-certify).

| Owner | Exclusive Write Scope |
| :--- | :--- |
| **`@sec-auth-owner`** | `server/src/modules/auth/**`, `server/src/database/rls-context.util.ts`, `server/src/database/migrations/020_*.sql`, `server/src/modules/peer-review/**`, `server/src/modules/opportunities/opportunities.service.ts` |
| **`@backend-db-owner`** | `server/src/modules/sharing/**`, `server/src/modules/upload/**`, `server/src/modules/projects/**`, `server/src/modules/assistant/**`, `server/src/modules/chat/**`, `server/src/modules/search/**`, `server/src/modules/notifications/**`, shared membership helper |
| **`@frontend-collab-owner`** | `client/app/**`, `client/components/**`, `client/lib/realtime/useRealtimeEvents.ts` *(zero server edits)* |
| **`@qa-reliability-owner`** | `server/src/app.module.ts`, `server/src/modules/network/**`, `server/src/common/redis/**`, `server/src/common/queues/**`, `server/src/common/interceptors/idempotency.interceptor.ts`, `render.yaml`, `docker-compose.yml`, `client/Dockerfile`, `scripts/backup-db.*`, `scripts/restore-db.*`, `.github/workflows/**`, `tests/e2e/**` |
| **`@verifier`** | Read-only challenger: diffs, live PG16/Redis integration checks, Playwright E2E re-runs (on port `3100`, never `3000`), final Sprint 1 vs Sprint 2 report |

---

## 2. Dependency-Ordered Waves

### Wave 1 — AuthZ, Identity & RLS Stop-Ship (Highest Priority)
| Defect IDs | Owner | Exact Deliverable | Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| `CAN-03` | `@backend-db-owner` | Shared `getActiveMembershipFilter()` (`status='ACCEPTED'`, `revokedAt IS NULL`, unexpired `expiresAt`) in `UploadService`, `AssistantService`, `ChatController`, `SearchService` | `INVITED`/`DECLINED`/`REVOKED`/`EXPIRED` members receive `403`/empty across upload, RAG, chat, and search |
| `CAN-04`, `S1-BE-10` | `@backend-db-owner` | Guard `respondToInvitation` (`status==='INVITED'` + unexpired); protect `updateMemberRole`, `transferOwnership`, `addComment`, `deleteProject` | Revoked/declined/expired accept returns `403`/`409`; cross-project `parentId` rejected |
| `CAN-07`, `S1-SEC-10` | `@sec-auth-owner` | `@Roles` guard on `POST /api/auth/invites` + `sendMail()` fix; atomic invite role redemption; TOTP fail-closed + lockout + AES-256-GCM encryption; `JwtAuthGuard` `sid` check; atomic Lua/SQL refresh & OTP; `resetPassword()` revokes all sessions; OAuth `createUserSession`; explicit flag for ORCID mock; fail-closed missing-user check + DB role hydration; SAML hardening plan/flag | Auth integration tests pass 100%; revoked `sid` immediately returns `401`; TOTP brute force locks out |
| `CAN-06` | `@sec-auth-owner` | Active assignment + COI (`author_id !== user.id`) checks in `POST /evaluations`; `authorId` + UUID validation in `assignReviewer`; transactional `SUBMITTED` transition; editorial decision endpoint; manuscript-scoped credit matrix | Unassigned/revoked/author gets `403`; assigned reviewer transitions assignment to `SUBMITTED` |
| `CAN-01`, `CAN-08` | `@sec-auth-owner` | Migration `020` unifying GUCs (`app.current_user_id`/`app.current_user_role`), replacing `'RDDirector'` → `'R&DDirector'` (`017`–`019`), aligning `CreateOrgInviteDto.role` to `UserRole`, and wiring request-scoped `withRlsContext()` | PG16 RLS test under non-owner app role returns `0` cross-tenant rows and allows `R&DDirector` |
| `S1-SEC-09` | `@sec-auth-owner` | Project `{ id, fullName, institution }` on public `opportunities.service.ts` `creator` join | Public `GET /api/opportunities` exposes zero email/ORCID/org/status fields |

### Wave 2 — Core Collaboration, Sharing, Search & Notifications Parity
| Defect IDs | Owner | Exact Deliverable | Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| `CAN-02` | `@backend-db-owner` | Fix `owner_id` → `uploader_id` in `SharingService`; validate `research_opportunity`/`workspaceId`/`organizationId`; inject `canAccessResource()` across upload, projects, RAG, chat; cascade revoke on `removeMember`; implement `WORKSPACE` scope | Share → read (`200`) → revoke → immediate `403` across REST, Search, RAG |
| `CAN-05`, `S1-BE-08` | `@backend-db-owner` | Unify REST/WS in `ChatService`; allow verified `dm:`/`scholar:`/`inbox:` rooms in `ChatGateway`; persist before broadcast (`success: false` on DB failure); restrict `PUBLIC` room mutations; Redis-backed presence/locks; route `ProjectsService` notifications through `NotificationsService` (prefs/dedup/WS) + emit WS DM notifications | Two-user live WS DM test passes; DB failure causes zero phantom broadcasts; disabled mention pref suppresses alert |
| `CAN-09` | `@backend-db-owner` | Transactional conditional `UPDATE workspace_documents ... WHERE version = $3 RETURNING *` (`0` rows → `409 ConflictException`) | `Promise.all` concurrent edits yield exactly one `200` and one `409`, intact revision history |
| `S1-BE-12` | `@backend-db-owner` | Stop swallowing SQL errors in `SearchService`; add `project:`/`inbox:` rooms and `WORKSPACE`/`INSTITUTION` share scopes | Search integration test verifies authorized results across all 5 types |
| `S1-BE-15` | `@sec-auth-owner` | Migration `020` missing FKs/checks/indexes (`resource_shares` scope `CHECK`, `peer_review_assignments(reviewer_id, status)`, unique `organization_invites.token_hash`) | `migrate:up` idempotent + PG16 gate green |

### Wave 3 — De-Mocking, Broken Public Link & Accessibility
| Defect IDs | Owner | Exact Deliverable | Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| `CAN-15`, `S1-UX-02` | `@frontend-collab-owner` | Fix `/institution` links → `/institution-sso`; clarify auth-gated public CTAs; deduplicate footer targets | Landing/mega-menu link crawler reports zero `404`s |
| `CAN-16` | `@frontend-collab-owner` | Remove fake data/timers from `/contact` (wire API or honest mailto/preview), `/messages` (empty state, `currentUser.fullName`, render live WS `messages`), `/workspace` (remove 45s fake timer & replica toast, surface real errors & `409` dialog), `/settings` (remove sandbox ORCID default, hardcoded `pubs`/`members`/`auditEvents`, label/hide 3 preview stubs) | Empty DB renders zero fake personas, zero sandbox ORCID, zero fake success toasts |
| `CAN-06`, `S1-BE-11..14`, `S1-UX-08..11,13` | `@frontend-collab-owner` | Wire `/peer-review` assignments/score inputs/decision UI; wire `/workspace/upload` CRUD + metadata to API; wire `command-palette.tsx` to `/api/v1/search`; fix `useRealtimeEvents` notification types & remove prod `"Preview Empty"`; honestly scope or remove mock arrays in `/lab`, `/dashboard`, `/community`, `/portfolio` | Zero silently dropped errors or fake `localStorage`-only claims on wired workflows |
| `S1-UX-14..18` | `@frontend-collab-owner` | Add `<main id="main-content">` on `/contact` & `/about`; pair 6 `/contact` form labels; add `/` search `aria-label` & 4 `alt` attributes; unify publication counts & remove dead `Nav()` | Playwright Axe WCAG 2.2 AA clean on `/`, `/about`, `/contact` |

### Wave 4 — CI, Redis/BullMQ, Infra, Backups & Multi-Role E2E
| Defect IDs | Owner | Exact Deliverable | Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| `CAN-11`, `S1-QA-06` | `@qa-reliability-owner` | Reorder rate limiter after JWT decode; atomic Lua `INCR`+`EXPIRE`; fix `network-rate-limiter.guard.spec.ts` `req.ip`; PG fallback + `!res.headersSent` in `IdempotencyInterceptor` | Two JWTs from same IP get independent buckets; Redis keys always have `TTL > 0` |
| `CAN-12` | `@qa-reliability-owner` | Dedicated `.duplicate()` `ioredis` connection per BullMQ `Worker` + bounded exponential `retryStrategy` | Concurrent jobs across 2 queues survive Redis reconnect |
| `CAN-13`, `S1-QA-10` | `@qa-reliability-owner` | Move `cambium-redis` to `services:` with `noeviction`; clean prod `CORS_ORIGIN`; add `NEXT_PUBLIC_API_URL` build `ARG` + `SKIP_STARTUP_MIGRATIONS=true` in `docker-compose.yml`; alert on missing `CAMBIUM_ADMIN_TOKEN` in `archive-expired-grants.yml` | Blueprint & compose validation pass; no `localhost` in prod CORS |
| `CAN-14` | `@qa-reliability-owner` | Replace broken `.mjs` serializer with `pg_dump`/`pg_restore` or `REPEATABLE READ` streaming type-aware serializer; fix `DO $$` / `BEGIN` handling; exit non-zero when `pg_dump`/`psql` absent; add `-v ON_ERROR_STOP=1` | PG16 CI round-trip backup/restore test passes incl. JSONB arrays & `bytea` |
| `CAN-10` | `@qa-reliability-owner` | Seed deterministic E2E fixtures in `ci.yml` (no external OpenAlex dependency); replace `networkidle` waits; fix `09` intro timing; add 8 missing E2E/PG16 specs (multi-role RBAC incl. `R&DDirector`, TOTP 2FA, invite redemption, share+revoke, DM reload+eviction, peer-review blinding, `/api/v1/search` ACLs, doc `409`) | All 6 `ci.yml` jobs green (`Playwright E2E` `< 4 min`) |

---

## 3. Sprint 2 Verification Gate & Exit Deliverable

1. Run full static, unit, migration, and multi-role Playwright E2E checks (using `BASE_URL=http://localhost:3100` locally; never touch port `3000`).
2. Independent `@verifier` re-runs Sprint 1's journeys and signs off `docs/engineering/two-sprint-product-transformation/final-engineering-report.md` with Sprint 1 vs Sprint 2 comparison.
3. Open a clean Pull Request from `engineering/two-sprint-product-transformation` → `main` for manual merge.
