# Sprint 2 — Performance Strategy

- **Multi-Tier Caching**: `MultiTierCacheService` bounds L1 to `1000` entries, uses non-blocking Redis `SCAN` for prefix invalidation, enforces tenant/org/workspace/user isolation via `buildScopedKey()`, and reports truthful `l2Status` via `RedisService.isReady()` (`SR-CACHE-01`).
- **Query Bounds**: `OpportunitiesService.findAll()` clamps `limit <= 100` and caches identical slices.
- **Request Timeouts**: `RequestTimeoutInterceptor` enforces `API_REQUEST_TIMEOUT_MS` (default `20000ms`) with `GatewayTimeoutException`, bypassing SSE streams and uploads.
