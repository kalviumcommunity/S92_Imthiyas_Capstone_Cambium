# Structured Data Validation

- **Placement**: Scoped solely to `client/app/page.tsx` (`WebSite` + `Organization` `@graph`), removed from `RootLayout` so auth/private/noindex pages emit zero site-level JSON-LD.
- **Canonical URLs**: Uses normalized `siteUrl` (no trailing slash mismatch).
- **Verified Identity**: `name: "Cambium Research"`, `logo: "${siteUrl}/public_logo/cambium-icon-192.png"`, `sameAs: ["https://github.com/shaikimthiyas/cambium-research"]`.
- **Post-Deploy Check**: Validate rendered `/` HTML in Google Rich Results Test / Schema.org Validator after approved deployment.
