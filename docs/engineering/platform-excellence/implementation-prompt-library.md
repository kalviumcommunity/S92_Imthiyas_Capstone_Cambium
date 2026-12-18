# Cambium Research — Specialised Implementation Prompt Library

**Prerequisite**: Read [`platform-excellence-master-plan.md`](./platform-excellence-master-plan.md) and execute **one wave at a time** under the ₹0 constraint. Verify `git status` and run baseline tests before each wave.

---

## Wave 1 — Platform Contracts, Institutional Offboarding & Live Session Governance
- **Mission**: Standardize `/api/v1/*` route contracts, add a lightweight `FeatureFlagService`, implement institutional domain verification + member offboarding cascade, and enforce live WebSocket eviction when workspace/institution membership is revoked.
- **Exact Files to Inspect & Change**:
  - `server/src/modules/institution/{institution.controller,institution.service}.ts` (add offboarding cascade endpoint revoking `ProjectMember`, `InstitutionMembership`, and user `tokenVersion`)
  - `server/src/modules/projects/projects.service.ts` & `server/src/modules/chat/chat.gateway.ts` (emit `revokeWorkspaceSession(projectId, userId)` on `removeMember` so active sockets leave `project:<id>`)
  - `server/src/common/config/feature-flags.service.ts` (new lightweight env/config flag registry)
- **Database / API / Security**: Parameterized TypeORM transactions; increment `User.tokenVersion` on institutional offboarding; assert `RolesGuard` (`UNIVERSITY_LEADERSHIP`, `RD_DIRECTOR`, `SUPER_ADMIN`).
- **Testing & Acceptance Criteria**: Vitest suite testing both permitted and denied offboarding, `tokenVersion` bump, and `ChatGateway` socket room eviction on member removal.
- **Rollback**: Feature-flag or revert single migration/controller commit cleanly.

---

## Wave 2 — Research Data Provenance, Canonical Deduplication & Saved Searches
- **Mission**: Eliminate duplicate opportunities/papers via canonical DOI / external ID normalization, add `last_verified_at` staleness tracking, exclude `ARCHIVED` records from search, and persist user `saved_searches`.
- **Exact Files to Inspect & Change**:
  - `server/src/modules/ingestion/ingestion.service.ts` & `server/src/modules/opportunities/entities/research-opportunity.entity.ts` (canonical `doi` / `externalId` lookup + upsert instead of title-only dedupe)
  - `server/src/modules/opportunities/hybrid-search.service.ts` (filter out archived/expired items when requested; boost fresh verified sources)
  - `server/src/modules/bookmarks/` or `opportunities/` (`saved_searches` entity + CRUD endpoints)
- **Failure Handling**: External crawler failures degrade gracefully without corrupting existing `last_verified_at` records.
- **Testing & Acceptance Criteria**: Vitest deduplication test with duplicate DOIs across OpenAlex/Crossref + saved search persistence test.

---

## Wave 3 — Research-Grade AI Evaluation Expansion & PDF Text Extraction
- **Mission**: Upgrade `UploadService` PDF ingestion to extract readable text reliably without paid APIs, and expand `ai-evaluation.harness.spec.ts` to 25+ golden queries (including multi-hop and adversarial cross-tenant cases).
- **Exact Files to Inspect & Change**:
  - `server/src/modules/upload/upload.service.ts` & `server/src/modules/reader/document-parser.service.ts`
  - `server/src/modules/ai/evaluation/{golden-dataset.json,ai-evaluation.harness.spec.ts}`
- **Cost Restriction**: Use pure-JS/free PDF text parsing (`pdf-parse` or existing worker) — zero paid OCR APIs.
- **Testing & Acceptance Criteria**: `ai-evaluation.harness.spec.ts` passes with `crossTenantLeaks === 0`, `recallAt4 >= 0.90`, `citationValidityRate === 1.0`.

---

## Wave 4 — Notion-Inspired Workspace Documents, Optimistic Versioning & Ownership Transfer
- **Mission**: Add multi-document persistence (`workspace_documents` + `workspace_document_revisions`) with `expectedVersion` optimistic concurrency (`409 Conflict`), `@mention` notifications, and atomic workspace ownership transfer.
- **Exact Files to Inspect & Change**:
  - `server/src/modules/projects/entities/{workspace-document.entity.ts,workspace-document-revision.entity.ts}` (new)
  - `server/src/database/migrations/009_workspace_docs_and_community_trust.sql` (new)
  - `server/src/modules/projects/{projects.controller,projects.service}.ts`
  - `client/app/(protected)/workspace/page.tsx` (wire versioned document save + `409 Conflict` reload/merge banner)
- **Testing & Acceptance Criteria**: Vitest concurrency test verifying stale `expectedVersion` returns `409 Conflict` and ownership transfer updates `GroupProject.ownerId` + `ProjectMember` roles atomically.

---

## Wave 5 — GitHub-Inspired Community Moderation, Corrections & Trust Signals
- **Mission**: Add abuse/dispute reporting (`POST /api/v1/community/reports`), moderator quarantine (`UNDER_REVIEW` / `HIDDEN`), appeal resolution, and clear UI/API distinction between self-claimed vs ORCID/institution-verified profile attributes.
- **Exact Files to Inspect & Change**:
  - `server/src/modules/community/{community.controller,community.service}.ts` & `entities/community-report.entity.ts` (new)
  - `client/app/(protected)/community/page.tsx` & `client/app/(protected)/profile/page.tsx`
- **Testing & Acceptance Criteria**: Vitest tests verifying reported posts hide from public feed on threshold/moderator action, audit log emission, and non-moderators cannot resolve reports (`403`).

---

## Wave 6 — Onboarding, Notification Preferences & OpenAPI Developer Ecosystem
- **Mission**: Add user notification preferences (`inApp`, `emailDigest`, `mentions`), role-tailored onboarding polish, and `npm --prefix server run openapi:export` generating `docs/api/openapi.json` + `CONTRIBUTING.md`.
- **Exact Files to Inspect & Change**:
  - `server/src/modules/notifications/{notifications.controller,notifications.service}.ts`
  - `server/package.json` & `server/scripts/export-openapi.ts` (new)
  - `CONTRIBUTING.md` (new)
- **Testing & Acceptance Criteria**: `openapi:export` emits valid OpenAPI 3.0 JSON without booting external DB; notification preferences persist and gate email/in-app dispatch cleanly.
