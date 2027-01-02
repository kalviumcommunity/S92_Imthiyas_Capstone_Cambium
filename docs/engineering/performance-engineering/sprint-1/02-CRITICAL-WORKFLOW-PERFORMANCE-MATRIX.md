# Sprint 1 — 02: Critical Workflow Performance Matrix

**Programme:** P2 Programme 006  
**Honesty Note:** Timings requiring live PG16/Render/Vercel telemetry are explicitly marked `Pending live env`; no latency numbers are invented.

| Priority | Workflow | Frontend Bottleneck | Backend / DB Bottleneck | Cache Safety |
| :---: | :--- | :--- | :--- | :--- |
| **1** | **Authentication & Onboarding** | `layout.tsx` loads 4 fonts (`Manrope`, `Plus_Jakarta_Sans`, `Newsreader` italic/normal, `JetBrains_Mono`) | Tight `@RateLimit` added; bcrypt(12) intentionally CPU-bound | **Never cache** (`private, no-store`) |
| **2** | **Research Discovery & Search** | `HomePageClient.tsx` eager `fetchScholarlyWorks()` on mount; `discover/page.tsx` `CitationExportModal` static import | `ResearchOpportunity.embedding` (768 floats) lacked `select: false`; FTS expression mismatch vs `idx_opps_fts`; `ILIKE '%...%'` without `pg_trgm`; 2-phase RRF hydrates up to 200 rows | Public `@EdgeCache` on `OpportunitiesController` (verified tenant-safe); `IngestionService` previously missed invalidation |
| **3** | **Researcher Profiles** | `profile/page.tsx` bundles Steps 1–5 (`~21.5 KB`) incl. ORCID API | `NotificationsService.findByUserId` ran duplicate `unreadCount` when `unreadOnly=true` | User-scoped only (`buildScopedKey`) |
| **4** | **Workspace Operations** | `workspace/page.tsx` splits 9 views via `next/dynamic`; inline non-default `RightPanel` tabs remain | `listWorkspaceDocuments` loaded full `content: text`; `assertMemberOrOwner` loads full roster; unbounded sub-resources | Tenant/workspace-scoped only |
| **5** | **Collaborative Workflows** | `community/page.tsx` statically imported `StructuredReviewModal` (`14.2 KB`) & `DestructiveModal` (`5.8 KB`) | `CommunityService.getFeed` loads unbounded `comments` per post; sequential `findOne` pairs in `toggleReaction`/`deleteComment`; `addComment`/`deleteComment` re-save full post | Auth/user-scoped only |
| **6** | **Grants & Funding** | `opportunities/page.tsx` (`110 KB`, deferred — pre-existing unstaged) | `FundingService.listAccounts`/`listExpenses` unbounded; `OpportunitiesService.bulkCreate`/`resolveTags` N+1 loops | Public catalog cache invalidated by CRUD + ingestion |
| **7** | **Institutional Dashboards** | `settings/page.tsx` bundles 10 non-default tabs (`~81 KB`) | `InstitutionService.getCommandCentreOverview` loads 6 tables into JS; `AnalyticsController.collectEngineeringSnapshot` ran 6 sequential awaits; `ProductAnalyticsService` JS aggregation | Admin/org-scoped only (`private, no-store` on CDN) |
| **8** | **AI Research Workflows** | `GlobalRagAssistant` already dynamically loaded in `ProtectedGlobalOverlays.tsx` | `DocumentRetrievalService` FTS expression mismatch vs `idx_doc_chunks_fts`; missing leading `owner_id` index on `document_chunks`; external Gemini latency bounded by `AbortController` + circuit breaker | Never share across tenants; PII redacted |
