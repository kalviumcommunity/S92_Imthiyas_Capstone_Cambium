# 01 — Performance Engineering Overview

**Document ID:** `CAMBIUM-PERF-01` · **Programme:** P2 Programme 006  
**Baseline Environment:** Local Windows host (`node v24.18.1`, no `psql`/`docker`). Live Render backend remains at `0bb97fb18e62` (`appliedMigrations: 24`).

Cambium prioritizes **correctness-preserving, tenant-safe performance** over speculative micro-optimization. See [`sprint-1/01-PERFORMANCE-BASELINE.md`](./sprint-1/01-PERFORMANCE-BASELINE.md) for baseline data and [`sprint-1/03-PERFORMANCE-BOTTLENECK-REGISTER.md`](./sprint-1/03-PERFORMANCE-BOTTLENECK-REGISTER.md) for `PERF-01`–`PERF-12`.

Key changes landed in P2-006: `ResearchOpportunity.embedding` `select: false`, true LRU + singleflight + `pttl` + cold `hitRatio: 0` in `MultiTierCacheService`, private/auth CDN safety in `EdgeCacheInterceptor`, `IntersectionObserver` deferral on `HomePageClient.tsx` + `loading` skeletons, `next/dynamic` splits on 3 closed modals (`discover`/`community`), duplicate `unreadCount` elimination, `content` omitted from `listWorkspaceDocuments`, `Promise.all` parallelization in `AnalyticsController`/`CommunityService`/`ProjectsService`, and `IngestionService` cache invalidation.
