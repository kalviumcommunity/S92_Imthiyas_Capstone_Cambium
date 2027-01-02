# 08 — Performance Regression Testing

**Document ID:** `CAMBIUM-PERF-08`

- **Cache & Query Regression Suite:** `server/src/modules/performance/p2-prog006-cache-and-perf.spec.ts` (`8/8` passed):
  - Cold-start `hitRatio === 0`
  - True LRU eviction order
  - Singleflight miss coalescing (`1` factory call under 10 concurrent misses)
  - Remaining L2 `pttl` respected on L1 backfill + `buildScopedKey()` tenant non-collision
  - `EdgeCacheInterceptor` blocking public CDN headers on `private` or `Authorization` requests + SHA-256 ETag
  - `ResearchOpportunity.embedding` TypeORM metadata `select: false`
  - `NotificationsService.findByUserId` skipping duplicate `unreadCount` when `unreadOnly=true`
  - `IngestionService` cache invalidation on expired-grant archive
- **Advisory Bundle Budget Gate:** `node scripts/perf/check-perf-budgets.mjs` (exits `0` in advisory mode, `1` on `--strict` overrun).
- **Existing Regressions Re-verified:** `multi-tier-cache.service.spec.ts`, `opportunities.service.spec.ts`, `community.service.spec.ts`, `notifications.service.spec.ts`, `projects.service.spec.ts`, `slice6-ai-integrity.spec.ts`, `slice8-observability-jobs.spec.ts`, `p2-prog005-option-a.spec.ts`, `p2-prog005-assurance.spec.ts`.
