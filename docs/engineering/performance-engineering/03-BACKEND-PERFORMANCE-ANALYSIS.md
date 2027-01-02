# 03 — Backend Performance Analysis

**Document ID:** `CAMBIUM-PERF-03`

## Applied Optimizations
- **Eliminated 768-float vector payload tax (`PERF-01`):** `ResearchOpportunity.embedding` marked `select: false`; explicitly selected via `.addSelect('opp.embedding')` **only** in `HybridSearchService.fallbackInMemorySemanticSearch()`.
- **Eliminated duplicate `unreadCount` query (`PERF-07`):** `NotificationsService.findByUserId()` reuses `findAndCount` `total` when `unreadOnly=true && !type`.
- **Omitted `content: text` from workspace doc listings (`PERF-07`):** `ProjectsService.listWorkspaceDocuments()` projects metadata columns only (confirmed `0` UI list callers read `.content`).
- **Parallelized independent I/O (`PERF-06`):** `Promise.all` across `AnalyticsController.collectEngineeringSnapshot()` (6 sources, with deterministic `alertCheckErrors` ordering) and `CommunityService.toggleReaction()`/`deleteComment()`; `Promise.allSettled` on `ProjectsService.deleteProject()` WS revokes.
- **Truthful telemetry (`PerformanceController`):** Corrected hardcoded `optimizationTier` wording to match actual LRU + Offset/Keyset usage.

## Deferred Backend Refactors (`PERF-11`)
- Paginate unbounded endpoints (`ProjectsService`, `InstitutionService`, `FundingService`, `ExecutionComplianceService`, `CommunityService.getFeed` comments).
- Replace JS aggregations in `InstitutionService.getCommandCentreOverview`, `ProductAnalyticsService`, and `AiObservabilityService` with SQL `COUNT(*) FILTER`/`SUM`/`GROUP BY`.
- Batch `OpportunitiesService.bulkCreate`/`resolveTags` and `ProjectsService.addComment` mention notifications.
