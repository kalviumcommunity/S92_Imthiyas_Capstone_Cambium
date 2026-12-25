# Sprint 1 — Architecture, Data Flows & Schema Drift

> **Baseline:** `engineering/two-sprint-product-transformation` @ `f245237`
> **Architecture:** Modular monolith — Next.js `16.4.6` App Router (`output: "standalone"`) + NestJS `12.0.1` + TypeORM + PostgreSQL `16` / `pgvector` + optional Redis (`ioredis` / BullMQ / Socket.IO Redis adapter).

---

## 1. Verified End-to-End Collaboration Data Flows

| Domain | End-to-End Trace (`FE → API → Controller/GW → Service → DB → UI Refresh`) | Runtime Verdict |
| :--- | :--- | :--- |
| **Workspaces & membership** | `CollaborativeProjectsDesk.tsx` → `client/lib/api.ts` → `ProjectsController` → `ProjectsService` → `group_projects`, `project_members`, `workspace_comments`, `project_activity_logs`. Silently falls back to `localStorage` (`cambium_collaborative_projects_v2`) + `INITIAL_PROJECTS`; fake `/join?invite=...` URL; `accept`/`decline`/`role`/`activity`/`transfer-ownership` endpoints unused by UI; `respondToInvitation` omits `status==='INVITED'`. | `PARTIAL` |
| **Collaborative documents** | Backend exposes `GET/POST /projects/:id/documents`, `PUT /projects/:id/documents/:docId` (`expectedVersion`), `GET /:id/documents/:docId/revisions` → `workspace_documents`, `workspace_document_revisions`. **Zero UI callers.** `ProposalDraftsDesk.tsx` edits `proposals`, swallows `409`, stores comments in `localStorage`. Backend save is non-atomic (`500` on race via `uq_workspace_doc_revisions_doc_ver`). | `NOT IMPLEMENTED` (UI) / `FAIL` (race) |
| **Resource sharing** | `SharingController` (`/api/v1/shares`) → `SharingService` → `resource_shares`. **Zero UI callers.** `SharingService` is **not injected** into `UploadService`, `ProjectsService`, `DocumentRetrievalService`, `ChatController`, or `ChatGateway`. `createShare` crashes on `upload_artifact` (`owner_id` vs `uploader_id`). | `FAIL` |
| **Direct messaging** | `messages/page.tsx` hydrates `dm:<idA>__<idB>` via REST `GET /api/chat/rooms/:roomId/messages` and sends to BOTH WS and REST `POST`. UI joins `"direct_messages"` and sends to `dm:` — **both rejected** by `ChatGateway.authorizeRoomAccess` (`room.includes(':') => false`). Live WS messages never rendered. WS swallows DB errors while returning `success: true`. | `FAIL` |
| **Peer review** | `peer-review/page.tsx` hardcodes `CAMBIUM-MS-9204`, static scores, fake `CO_AUTHORS`, and COPE metrics; calls `GET/POST /evaluations` and `GET/PUT /credit-matrix/:ref` only (`assignments` unused). Backend `POST /evaluations` omits assignment & COI checks; no editorial decision endpoint exists. | `FAIL` / `MOCKED` |
| **Notifications** | `notifications/page.tsx` + `GlobalSidebar.tsx` → `/api/v1/notifications`, `/count`, `/read`, `/read-all`; `settings/page.tsx` → `/preferences`. Producers: `NotificationsController` (self), `ChatController` (DM only), `SharingService` (`USER` scope only), `ProjectsService` (bypasses `NotificationsService` directly via `ctx.notifRepo.save`). `ChatGateway` and `PeerReviewController` emit **zero** notifications. | `PARTIAL` |
| **Unified search** | `/api/v1/search` (`SearchController` → `SearchService`) has **zero `client/` callers**. `command-palette.tsx` runs client `InvertedIndex` over static `ITEMS`. Backend catches SQL errors into `[]`, omits `project:`/`inbox:` chat rooms, ignores `WORKSPACE`/`INSTITUTION` shares. | `NOT IMPLEMENTED` (UI) / `PARTIAL` (BE) |

---

## 2. Disconnected Backend Endpoints (Zero `client/` Callers)

- `GET /api/v1/search`
- `POST /api/v1/shares`, `GET /api/v1/shares/mine`, `GET /api/v1/shares/shared-with-me`, `GET /api/v1/shares/link/:token`, `DELETE /api/v1/shares/:id`
- `GET /api/v1/peer-review/assignments`, `POST /api/v1/peer-review/assignments`
- `GET /api/v1/chat/conversations`
- `GET /api/v1/upload`, `GET /api/v1/upload/:id`, `POST /api/v1/upload/:id/ocr`, `DELETE /api/v1/upload/:id`, `POST /api/v1/upload/batch` *(only `POST /api/v1/upload` is called)*
- `GET/PUT/DELETE /api/v1/projects/:id`, `PATCH /api/v1/projects/:id/members/:memberId/role`, `GET /api/v1/projects/:id/activity`, `GET/POST /api/v1/projects/:id/documents`, `PUT /api/v1/projects/:id/documents/:docId`, `GET /api/v1/projects/:id/documents/:docId/revisions`, `POST /api/v1/projects/:id/transfer-ownership`, `POST /api/v1/projects/:id/invitations/accept`, `POST /api/v1/projects/:id/invitations/decline` *(`api.ts` helpers unused)*
- `GET/PUT/DELETE /api/v1/notifications/user/:userId` *(redundant with self routes)*

---

## 3. Complete `localStorage`-Only & Mocked Frontend Inventory

| File | Mocked / Local-Only Artifact |
| :--- | :--- |
| `client/app/contact/page.tsx:82-108` | `localStorage["cambium_inquiries_log"]` + `setTimeout(700)` fake receipt |
| `client/app/(protected)/messages/page.tsx:68-227` | `INITIAL_SCHOLARS`, `INITIAL_MESSAGES`, hardcoded `"Imthiyas"`, hardcoded attachments |
| `client/app/(protected)/workspace/page.tsx:3016-3063` | 45s fake auto-save `setInterval`, fake Postgres replica sync toast |
| `client/components/workspace/CollaborativeProjectsDesk.tsx:244` | `cambium_collaborative_projects_v2` fallback + `INITIAL_PROJECTS` + fake `/join` URL |
| `client/components/workspace/ProposalDraftsDesk.tsx:208,258,316` | `cambium_workspace_drafts_v2` fallback + `cambium_draft_comments_v1` + `DEFAULT_COMMENTS` |
| `client/app/(protected)/workspace/upload/page.tsx:41` | `cambium_workspace_artifacts` + `SEED_ARTIFACTS` |
| `client/app/(protected)/settings/page.tsx:438,480-496,1614-1692,1940-1985` | Sandbox ORCID default, hardcoded `pubs`/`members`/`auditEvents`, 3 `"Preview only"` buttons |
| `client/app/(protected)/peer-review/page.tsx:39-125` | Hardcoded `CAMBIUM-MS-9204`, static scores, fake `CO_AUTHORS`, static COPE metrics |
| `client/components/ui/command-palette.tsx:480-540` | Static `ITEMS` + client `InvertedIndex` |
| `client/app/(protected)/dashboard/page.tsx:56-245` | Static feed arrays; local-only Like/Save; dead Comments/Repost |
| `client/app/(protected)/opportunities/page.tsx:131-180` | Static `STRONG_MATCHES` + `localStorage` bookmark drift |
| `client/app/(protected)/lab/page.tsx:52-131` | Hardcoded MIT/Harvard/Stanford stats + `cambium_lab_members_v2` |
| `client/app/(protected)/community/page.tsx:116-220` | `INITIAL_ACADEMIC_POSTS` + `localStorage` posts/reviews/follows |
| `client/app/(protected)/portfolio/page.tsx:354-402` | Hardcoded `"Imthiyas, Ph.D."` + sandbox ORCID |
| `client/app/(protected)/grants/page.tsx:162` | `cambium_published_cfps` |
| `client/app/(protected)/data-management/page.tsx:136` | `cambium_fair_datasets_v1` |
| `client/app/(protected)/profile/page.tsx:62,227,362` | `INITIAL_PROFILE`, `cambium_profile_data` |
| `client/app/welcome/page.tsx:100,1586` | `DEFAULT_ORCID_PUBLICATIONS`, `cambium_setup_data` |
| `client/app/reader/page.tsx:94` | `INITIAL_NOTES` |
| `client/components/ui/artifact-dropzone.tsx:168` | `Simulate Sample Ingestion (.pdf)` |
| `client/components/OfflineSyncBanner.tsx:37` | Simulated offline sync queue replay |

---

## 4. PostgreSQL Migrations `001`–`019` Schema & Drift Audit

- **RLS Role-String & GUC Drift:** `017:45,56`, `018:60`, `019:91` check `'RDDirector'` instead of `'R&DDirector'` (`CAN-08`). `006:63-64` uses `app.user_id`/`app.user_role` and `008:163-167,198-202` uses `app.user_role` vs `app.current_user_id`/`app.current_user_role` (`CAN-01`). `013:31-38` sets `NO FORCE ROW LEVEL SECURITY` on 8 tables. `016` has no RLS.
- **Stale RLS Membership Predicates:** `001` (`group_projects`, `project_members`, `workspace_comments`), `003` (`document_chunks_acl_select`), and `008` (`upload_artifacts_owner_or_workspace_read`) omit `status = 'ACCEPTED'` and/or `expires_at > NOW()`. `019` (`resource_shares_owner_or_recipient`) omits `INSTITUTION`/`WORKSPACE` scopes. *(Note: `015:19-20` properly adds `uq_workspace_doc_revisions_doc_ver` and `:45,71` enforces `expires_at` on workspace document tables.)*
- **Missing Foreign Keys:**
  - `resource_shares.workspace_id`, `resource_shares.organization_id` (`019`)
  - `organization_invites.organization_id` (`018`)
  - `institution_memberships.department_id` (`006`)
  - `document_chunks.organization_id` (`003`)
  - `peer_review_evaluations` → `peer_review_assignments` (`017`)
  - `notifications.project_id`, `group_projects.target_grant_id`, `workspace_comments.parent_id` (`schema.sql`)
  - `upload_artifacts.uploader_id` (`VARCHAR(120)`, `008`), `chat_messages.sender_id` (`VARCHAR(255)`, `schema.sql`)
  - `consent_records.user_id`, `privacy_requests.user_id` (`002` — *verify if intentionally omitted for post-erasure audit retention*)
- **Missing Constraints & Indexes:**
  - `resource_shares`: scope-consistency `CHECK` (`scope='USER'` → `recipient_user_id IS NOT NULL`, `scope='LINK'` → `token_hash IS NOT NULL`).
  - `project_members.status`, `group_projects.visibility`/`status`, `workspace_documents.doc_type`, `document_chunks.visibility`: `CHECK` constraints missing.
  - `peer_review_assignments`: missing index on `(reviewer_id, status)` (`019`).
  - `organization_invites.token_hash`: missing `UNIQUE` index (`018`).
- **Entity / DDL Notes:**
  - `upload_artifacts.uploader_id` vs `SharingService` querying `owner_id` (`CAN-02`).
  - `workspace_documents.version` uses plain `@Column` instead of `@VersionColumn` (`CAN-09`).
  - `008:52` assumes `post_reactions.type` already exists before `ALTER COLUMN type SET DEFAULT 'like'`.
  - Header comment drift: `004` says `"MIGRATION 003"`, `005` says `"Migration 004"`.

*Local Windows PostgreSQL service `postgresql-x64-17` is running; live catalog parity against `001`–`019` was NOT queried (read-only source/SQL audit, no `.env` inspected).*
