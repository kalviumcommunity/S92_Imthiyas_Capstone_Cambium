# 09 — Performance Implementation Report

**Document ID:** `CAMBIUM-PERF-09`

- **Frontend:** `client/app/HomePageClient.tsx` (`loading` skeletons + `IntersectionObserver` deferral), `client/app/(protected)/discover/page.tsx` (`next/dynamic` `CitationExportModal`), `client/app/(protected)/community/page.tsx` (`next/dynamic` `StructuredReviewModal`, `DestructiveModal`), `client/components/ui/cold-start-splash.tsx` (removed unused `Image` import).
- **Backend / Cache:** `multi-tier-cache.service.ts` (LRU, `hitRatio: 0`, singleflight, `getClient()`, `pttl`), `edge-cache.interceptor.ts` (private/auth CDN safety, `Vary`, SHA-256 ETag), `research-opportunity.entity.ts` (`select: false`), `hybrid-search.service.ts` (`.addSelect('opp.embedding')` only in in-memory fallback), `notifications.service.ts` (skip duplicate unread count), `analytics.controller.ts` (`Promise.all` + deterministic `alertCheckErrors`), `community.service.ts` (`Promise.all`), `projects.service.ts` (`Promise.allSettled` WS revoke + `listWorkspaceDocuments` metadata projection), `ingestion.service.ts` (catalog cache invalidation), `performance.controller.ts` (truthful strategy metadata).
- **Tooling:** `scripts/perf/check-perf-budgets.mjs`, `server/src/modules/performance/p2-prog006-cache-and-perf.spec.ts`.
- **Untouched:** `opportunities/page.tsx`, `use-current-time.ts`, `36-live-calendar-and-dates.spec.ts`. No push/deploy executed.
- **Next Recommended Programme:** P2 Programme 007 — Integration Engineering, External API Reliability & Interoperability Validation.
