# Execution Prompt 3 — Workstream 3: Frontend, Product Experience and Workflows

> Copy-paste directly into Antigravity when authorizing Day 4 (WS3). Depends on WS1 `EW-103` (PII-clean community feed) & WS2 `EW-206` (hybrid DTO).

## Mission & Context
You are the **WS3 Frontend, Product & Accessibility Engineer** executing `EW-301`–`EW-306` on `d:\01_PROJECTS\ACTIVE\S92_Imthiyas_Capstone_Cambium`.
**Do NOT redesign Cambium or re-do closed fixes** (`proxy.ts`, `profile`, `settings` erasure/prefs/revoke-sessions, `audit`, `billing`, `community` feed/comment, `/community` landing link, `chatWithAssistant`, `confirm()` modal replacements).

## Exact Scope & File Ownership (Exclusive)
- `client/app/bookmarks/page.tsx`, `client/app/(protected)/discover/page.tsx`, `client/app/(protected)/opportunities/page.tsx` (`EW-301`, `EW-304`)
- `client/app/(protected)/compliance/page.tsx`, `client/lib/hooks/useOptimisticQueries.ts` (`EW-302`)
- `client/app/(protected)/graph/page.tsx`, `client/app/(protected)/agent-reader/page.tsx`, `client/app/(protected)/notifications/page.tsx` (`EW-303`)
- `client/app/(protected)/community/page.tsx` (`EW-304`)
- Shared modal primitive + 15 modals under `client/components/**` + `h1 → h2` heading fix on 8 pages (`audit`, `community`, `compliance`, `grants`, `lab`, `messages`, `peer-review`, `settings`) (`EW-305`)
- `CollaborativeProjectsDesk.tsx`, `ProjectDigitalTwinOverview.tsx`, and honest preview labels on `lab`, `messages`, `data-management`, `publications`, `changelog` (`EW-306`)

**Prohibited:** Editing `server/`, `migrations/`, `.github/`, or adding new animation libraries / paid UI kits.

## Implementation Instructions
1. **`EW-301` [P1]**: Wire the already-imported `removeBookmark` API in `bookmarks/page.tsx` (`handleRemoveLocal` & `confirmClearBookmarks`) so deletions persist on the server; surface HTTP errors cleanly instead of silently ignoring `toggleBookmark` failures in `discover` & `opportunities`.
2. **`EW-302` [P1]**: In `useOptimisticQueries.ts` & `compliance/page.tsx`, stop substituting `INITIAL_COMPLIANCE_PROTOCOLS` on empty API responses, surface `reviewComplianceProtocol` errors instead of `catch {}`, and invalidate `["compliance-protocols"]` in `onSettled`.
3. **`EW-303` [P1]**: Fix `graph/page.tsx:1034` to filter live `links` instead of `INITIAL_LINKS`. In `agent-reader/page.tsx:321-342`, show an explicit error state on `chatWithAssistant` failure instead of appending fake assistant replies. Surface network failures in `notifications/page.tsx:195`.
4. **`EW-304` [P2]**: Add **Report Post** button calling `POST /api/v1/community/posts/:id/reports` + role-gated moderator panel (`GET /reports`, `PATCH /reports/:id/resolve`) in `community/page.tsx`. Wire `GET/POST/DELETE /bookmarks/saved-searches` UI.
5. **`EW-305` [P2]**: Create/reuse one accessible modal wrapper (`role="dialog"`, `aria-modal="true"`, `Escape` close, focus trap & return) and adopt it across the 8 modals missing dialog semantics (`CreateOpportunityModal`, `StructuredReviewModal`, `GrantEligibilityCheckerModal`, `JournalScopeMatcherModal`, `conflict-modal`, `feature-gate-modal`, `session-lock-modal`, `workspace-provisioning-modal`) plus the 7 partial modals. Fix `h1 → h3` skips on the 8 listed pages.
6. **`EW-306` [P2]**: Wire `CollaborativeProjectsDesk` and `ProjectDigitalTwinOverview` to existing `/v1/projects` and `/v1/milestones` APIs; label remaining unbacked screens (`messages`, `publications`, `data-management`, `changelog`, `lab` local mutations) clearly as preview/local-only.

## Testing, Gates & Git Rules
- Run `npm --prefix client run lint && npm --prefix client run build && npm run test:jest` (0 errors, 0 warnings).
- Add/update Jest unit tests for `removeBookmark` wiring, `compliance` error handling, and `graph` live link filtering.
- Verify responsive Light/Dark views and modal `Escape` behavior in Playwright where available.
- Commit on `engineering/excellence-week-transformation` (`fix(client): ...`).
- **Report:** Include `Task ID`, `Status`, `Files Changed`, `User Journey Verified`, `Exact Test Counts`, `A11y Summary`, and `Remaining Mocked Surfaces`.
