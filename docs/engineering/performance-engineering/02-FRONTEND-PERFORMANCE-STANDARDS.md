# 02 — Frontend Performance Standards

**Document ID:** `CAMBIUM-PERF-02`

1. **Lazy-load closed modals, drawers & non-default tabs:** Use `next/dynamic(..., { ssr: false })` with matching height/surface `loading` skeletons to avoid blank flashes/CLS. Applied in `discover/page.tsx` (`CitationExportModal`), `community/page.tsx` (`StructuredReviewModal`, `DestructiveModal`), and skeletons on `HomePageClient.tsx` (`PlatformCollageSection`, `HexContributionGraph`).
2. **Defer below-the-fold network calls:** Use `IntersectionObserver` (`rootMargin: '400px 0px'`) before fetching external preview data (`OpportunitiesSection` in `HomePageClient.tsx`).
3. **Keep advisory JS budgets:** Track via `node scripts/perf/check-perf-budgets.mjs` (`4,000,000 B` total emitted JS, `300,000 B` max single chunk).
4. **Deferred modular splits:** Extract inline sections from `HomePageClient.tsx` (`~155 KB`), `settings/page.tsx` (`~81 KB`), `profile/page.tsx` (`~21.5 KB`), `workspace/page.tsx` `RightPanel` (`~15 KB`), and `opportunities/page.tsx` (currently unstaged).
5. **Images & fonts:** `next.config.ts:32` currently sets `images: { unoptimized: true }`; audit `Newsreader` italic weight subsetting and unused `next/image` imports (cleaned in `cold-start-splash.tsx`).
