# Sprint 1 — 01: Performance Baseline

**Programme:** P2 Programme 006 — Performance Engineering, Caching Strategy & Application Responsiveness  
**Measurement Environment:** Local Windows development host (`node v24.18.1`, no `psql`/`docker`). *Not a production capacity benchmark.*  
**Baseline Commit:** `aae8397` (`origin/main`) + local P2-005 security changes  
**Live Backend Note:** Render production backend remains at `0bb97fb18e62` (`appliedMigrations: 24`).

---

## 1. Frontend Build & Chunk Baseline (`npm --prefix client run build`)

| Metric | BEFORE Baseline | Methodology |
| :--- | :---: | :--- |
| **Next.js Version / Bundler** | `16.4.6` (Turbopack) | `npm --prefix client run build` |
| **Compile Time** | `1116ms` | CLI build output |
| **TypeScript Check** | `2.4s` | CLI build output |
| **Static Prerender (`59/59` routes)** | `1088ms` | CLI build output |
| **Emitted Client JS Chunks** | `105` files | Recursive scan of `client/.next/static/chunks/**/*.js` |
| **Total Emitted Client JS Bytes** | **`3,606,782 B`** (`3.44 MiB`) | Sum of `.js` file sizes |
| **Largest Single Chunk** | **`234,535 B`** (`13ztn1-bv_10h.js`) | Sorted descending by file size |
| **Top 5 Chunks** | `234,535 B`, `197,563 B`, `164,048 B`, `126,489 B`, `112,594 B` | Same scan |
| **Existing `next/dynamic` Usage** | `3` files (`14` imports) | `workspace/page.tsx` (9), `HomePageClient.tsx` (2), `ProtectedGlobalOverlays.tsx` (3) |
| **Raw `<img>` vs `<Image>`** | `21` `<img>`, `0` `<Image>` | `next.config.ts:32` has `images: { unoptimized: true }` |

---

## 2. Largest Client TSX Source Files (Before Sprint 2)

| File | Size | Notes |
| :--- | :---: | :--- |
| `client/app/HomePageClient.tsx` | `210,754 B` | 17 inline below-the-fold sections; eager `fetchScholarlyWorks()` on mount |
| `client/app/(protected)/workspace/page.tsx` | `130,796 B` | Already splits 9 views via `next/dynamic`; inline non-default `RightPanel` tabs remain |
| `client/app/(protected)/opportunities/page.tsx` | `109,572 B` | Pre-existing unstaged file — **deferred / untouched** |
| `client/app/(protected)/settings/page.tsx` | `103,643 B` | 10 non-default tabs (`~81 KB` incl. `ArtifactDropzone`) bundled upfront |
| `client/app/(protected)/discover/page.tsx` | `100,194 B` | Closed `CitationExportModal` (`10.3 KB`) statically imported |
| `client/app/(protected)/community/page.tsx` | `86,519 B` | Closed `StructuredReviewModal` (`14.2 KB`) & `DestructiveModal` (`5.8 KB`) statically imported |
| `client/app/(protected)/profile/page.tsx` | `80,330 B` | Wizard Steps 1–5 (`~21.5 KB`) bundled on Step 0 |

---

## 3. Backend, Caching & Database Static Baseline

- **`MultiTierCacheService`:** FIFO eviction (claimed LRU), cold-start `hitRatio: 1.0`, hardcoded `60s` L2→L1 TTL dropping tags, `(this.redisService as any).client` bypass, zero singleflight coalescing, **`buildScopedKey()` had `0` production callers**.
- **`EdgeCacheInterceptor`:** Emitted `CDN-Cache-Control: max-age=...` even when `public: false`, no `Authorization` guard, `md5` ETag. All 4 `@EdgeCache` routes are on unauthenticated `OpportunitiesController` GETs (no tenant leak).
- **Database Config (`database.config.ts:166-179`):** `DB_POOL_MAX=20`, `idleTimeoutMillis=30000`, `connectionTimeoutMillis=5000`, `statement_timeout=15000ms`, **no `lock_timeout` / `idle_in_transaction_session_timeout` / `maxQueryExecutionTime` slow-query log**.
- **Pagination Reality:** **Zero** audited modules use keyset/cursor pagination (`CursorPaginationUtil` has `0` production callers; only `AuditService.verifyLedgerIntegrity` uses `chain_seq` keyset).
- **Live PG16 `EXPLAIN (ANALYZE, BUFFERS)`:** **Not available locally** (requires Linux/CI PG16).
