# Performance & Page Experience Audit

- **Lab vs Field Distinction**: No GSC CrUX field data available in this environment. `client/components/WebVitalsReporter.tsx` records local CWV (`LCP`, `INP`, `CLS`, `TTFB`) on `window.__CAMBIUM_WEB_VITALS__`.
- **Measured HTML Sizes (Live)**: `/` = `542,186` bytes (`HomePageClient.tsx` monolith); `/about` = `74,110` bytes; `/pricing` = `69,990` bytes; `/contact` = `23,079` bytes.
- **Recommendation**: Continue gradual server/client decomposition of `HomePageClient.tsx` and `/about` in future iterations — no risky redesign during this SEO sprint.
