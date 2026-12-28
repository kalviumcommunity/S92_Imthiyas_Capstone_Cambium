# Structured Data & Schema Audit

- **Before**: `WebSite` and `Organization` JSON-LD emitted inside `RootLayout`, so every route (including `/sign-in`, `/welcome`, `/pricing`) served site-level structured data. URLs included a trailing slash while `<link rel="canonical">` omitted it.
- **After (Sprint 2)**: Scoped strictly to `client/app/page.tsx` using normalized `siteUrl` (no trailing slash), keeping verified `sameAs` (`github.com/shaikimthiyas/cambium-research`) only.
- **Explicitly Excluded**: Zero `AggregateRating`, `Review`, `Offer`/pricing markup, or unverified `SoftwareApplication` claims.
