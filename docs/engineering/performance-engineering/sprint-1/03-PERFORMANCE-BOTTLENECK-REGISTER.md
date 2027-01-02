# Sprint 1 — 03: Performance Bottleneck Register

**Programme:** P2 Programme 006

| ID | Layer | Bottleneck & Location | Impact | Plan Action |
| :--- | :---: | :--- | :---: | :--- |
| **PERF-01** | Backend/DB | `ResearchOpportunity.embedding` (768 floats) lacks `select: false` (`research-opportunity.entity.ts:97-101`) | **High** | **Fix in Sprint 3** (`select: false` + `.addSelect('opp.embedding')` only in `fallbackInMemorySemanticSearch`) |
| **PERF-02** | Cache | `MultiTierCacheService` FIFO vs LRU, cold `hitRatio: 1.0`, hardcoded `60s` L2→L1 TTL, no singleflight coalescing, private `.client` access | **High** | **Fix in Sprint 3** |
| **PERF-03** | Edge Cache | `EdgeCacheInterceptor` sends `CDN-Cache-Control: max-age=...` even when `public: false` or `Authorization` header present | **High (Safety)** | **Fix in Sprint 3** |
| **PERF-04** | Frontend | `HomePageClient.tsx` `OpportunitiesSection:2121` fires `fetchScholarlyWorks()` on mount; `PlatformCollageSection`/`HexContributionGraph` lack `loading:` skeletons | **High** | **Fix in Sprint 2** (`IntersectionObserver` + skeletons) |
| **PERF-05** | Frontend | Closed modals statically imported in `discover/page.tsx` (`CitationExportModal` `10.3 KB`) & `community/page.tsx` (`StructuredReviewModal` `14.2 KB`, `DestructiveModal` `5.8 KB`) | **Medium-High** | **Fix in Sprint 2** (`next/dynamic`) |
| **PERF-06** | Backend | `AnalyticsController.collectEngineeringSnapshot` awaits 6 independent sources sequentially; `CommunityService.toggleReaction`/`deleteComment` sequential `findOne`s; `ProjectsService.deleteProject` sequential WS revokes | **Medium** | **Fix in Sprint 3** (`Promise.all` / `Promise.allSettled`) |
| **PERF-07** | Backend | `NotificationsService.findByUserId` duplicate `unreadCount` query when `unreadOnly=true`; `ProjectsService.listWorkspaceDocuments` loads full `content: text` | **Medium** | **Fix in Sprint 3** |
| **PERF-08** | Cache | `IngestionService.crawlAndIngest`/`archiveExpiredOpportunities` do not invalidate `MultiTierCacheService` | **Medium** | **Fix in Sprint 3** |
| **PERF-09** | Frontend | Monolithic inline tab/section splits remaining in `HomePageClient.tsx` (`~155 KB` TSX), `settings/page.tsx` (`~81 KB`), `profile/page.tsx` (`~21.5 KB`), `workspace/page.tsx` `RightPanel` (`~15 KB`) | **Medium-High** | Deferred modular refactor *(documented)* |
| **PERF-10** | DB / Index | FTS expression mismatch (`idx_opps_fts` & `idx_doc_chunks_fts`), missing `document_chunks(owner_id)`, `notifications` partial unread index, `audit_logs(user_id, created_at DESC)`, `academic_posts` GIN `tags`, `project_members` partial active index, `background_jobs` stale-`RUNNING` partial index | **High (at scale)** | **Pending live PG16 `EXPLAIN (ANALYZE, BUFFERS)`** |
| **PERF-11** | Backend/DB | Unbounded list endpoints (`projects`, `institution`, `funding`, `execution-compliance`, `community.getFeed` comments); full-row JS aggregation in `InstitutionService`/`ProductAnalyticsService`/`AiObservabilityService`; N+1 in `OpportunitiesService.bulkCreate`/`resolveTags` & `ProjectsService.addComment` mentions | **High (at scale)** | Deferred API/query refactor |
| **PERF-12** | DB Ops | Missing `lock_timeout`, `idle_in_transaction_session_timeout`, `maxQueryExecutionTime` slow-query logging; no TTL purge for `idempotency_keys`/`rate_limit_buckets` | **Medium** | Deferred DB ops/P2-004 |
