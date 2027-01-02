# 10 — Performance Decision Register

**Document ID:** `CAMBIUM-PERF-10`

| Decision | Choice | Rationale |
| :--- | :--- | :--- |
| **No new caching infra / CDN** | Keep `MultiTierCacheService` + `RedisService` + existing `@EdgeCache` | Fixes correctness/stampede bugs first with zero added cost. |
| **`embedding` `select: false`** | Exclude 768-float vector by default; opt in only for in-memory fallback | Cuts SQL transfer, sync `parseFloat` CPU, and cache/JSON bloat without altering HNSW behavior. |
| **Surgical `next/dynamic` vs full file split** | Defer closed modals + below-fold fetch now; defer splitting 4k-line `HomePageClient.tsx` / `settings/page.tsx` | High value with zero visual/copy/animation regression risk. |
| **No fabricated `EXPLAIN ANALYZE` or prod CWV** | Document index candidates pending Linux/CI PG16 & Render deploy | Grounded evidence only. |
| **Reconcile legacy perf docs** | Link `docs/engineering/sprint-05-performance-engineering.md` & `performance-and-reliability.md` to P2-006 | Removes stale keyset/LRU/migration claims without deleting history. |
