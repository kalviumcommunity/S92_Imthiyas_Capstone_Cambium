# 05 — Caching Architecture and Invalidation

**Document ID:** `CAMBIUM-PERF-05`

## 1. Multi-Tier Cache (`MultiTierCacheService`)
- **L1:** Process-local `Map` (`maxL1Entries = 1000`) upgraded in P2-006 to **true LRU** (delete + re-insert on hit).
- **L2:** Redis via `RedisService.getClient()` (no private `.client` hack); L2→L1 backfill now queries **`pttl(key)`** and caps L1 TTL to remaining L2 TTL (max `60s`).
- **Stampede protection:** `wrap()` now uses a **singleflight `inFlight` Map** (cleaned up in `finally`) so concurrent misses execute the factory once.
- **Cold-start telemetry:** `getMetrics().hitRatio` now returns `0` when `hits + misses === 0` (was falsely `1.0`).
- **Tenant isolation:** Always use `buildScopedKey(domain, { organizationId, workspaceId, userId }, key)` for any non-public data.
- **Invalidation:** `IngestionService` now invalidates `opp:stats:global`, `opp:list:`, and `opp:deadlines:` after creating or archiving opportunities.

## 2. Shared CDN / Edge Cache (`EdgeCacheInterceptor`)
- Only the 4 unauthenticated public `OpportunitiesController` GET routes use `@EdgeCache` (**verified zero tenant leak**).
- Hardened in P2-006: whenever `options.public === false` **or** an `Authorization` header is present, emits `Cache-Control: private, no-store`, `CDN-Cache-Control: private, no-store`, `Cloudflare-CDN-Cache-Control: private, no-store`, and `Vary: Origin, Authorization, Cookie`.
- Public ETag uses truncated `sha256` (`32` hex chars) instead of `md5`.
