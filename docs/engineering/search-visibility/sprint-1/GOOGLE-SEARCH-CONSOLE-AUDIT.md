# Google Search Console Audit (Sprint 1)

- **Property Verification Tag**: Confirmed present in `client/app/layout.tsx` (`NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` fallback meta tag).
- **Direct GSC Account Access**: **Unavailable** in this environment. No impressions, clicks, CTR, average position, crawl counts, or indexed-page totals are fabricated.

## Operator Retrieval Procedure (Zero Credentials Shared)
1. Open Google Search Console → select property `https://cambium-research.vercel.app/`.
2. Record **Indexing → Pages** counts by exact reason (*Discovered — currently not indexed*, *Crawled — currently not indexed*, *Excluded by `noindex`*, *Blocked by robots.txt*, *Duplicate, Google chose different canonical*).
3. Inspect `/` and `/about` via **URL Inspection** → note *Last crawl*, *User-declared canonical*, *Google-selected canonical*, and run **Test Live URL**.
4. Record **Sitemaps** status, last read date, and discovered URL count.
5. Check **Experience → Core Web Vitals**, **HTTPS**, **Manual actions**, and **Security issues**.
