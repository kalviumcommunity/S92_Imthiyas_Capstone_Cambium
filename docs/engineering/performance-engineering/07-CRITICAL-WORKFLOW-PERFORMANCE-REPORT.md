# 07 — Critical Workflow Performance Report

**Document ID:** `CAMBIUM-PERF-07`

Measured locally where tooling allows; live DB/production metrics explicitly marked pending:
- **Discovery & Catalog (`PERF-01`, `PERF-04`, `PERF-05`, `PERF-08`):** Removed 768-float `embedding` column transfer/parse on all non-fallback `ResearchOpportunity` reads; deferred `OpportunitiesSection` external fetch via `IntersectionObserver`; split `CitationExportModal` (`10.3 KB`) via `next/dynamic`; wired `IngestionService` cache invalidation.
- **Community & Workspace (`PERF-05`, `PERF-06`, `PERF-07`):** Split `StructuredReviewModal` (`14.2 KB`) & `DestructiveModal` (`5.8 KB`); parallelized `toggleReaction`/`deleteComment` and `deleteProject` WS revokes; omitted `content: text` from `listWorkspaceDocuments`.
- **Notifications & Ops Dashboards (`PERF-06`, `PERF-07`):** Removed duplicate `unreadCount` query when `unreadOnly=true`; parallelized 6 independent sources in `AnalyticsController.collectEngineeringSnapshot` with deterministic error ordering.
- **Live Render/Vercel CWV & PG16 `EXPLAIN ANALYZE`:** Pending production deploy (`0bb97fb18e62` → latest `main`) and Linux/CI PG16.
