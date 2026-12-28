# Metadata & Canonical Implementation

- **Origin Normalization**: `.replace(/\/+$/, "")` applied consistently across `layout.tsx`, `page.tsx`, `sitemap.ts`, and `robots.ts`.
- **Homepage (`/`)**: Explicit `alternates: { canonical: siteUrl }`, unique title/description, OG/Twitter image (`/opengraph-image`).
- **About (`/about`)**: Explicit `alternates: { canonical: "/about" }`, `robots: { index: true, follow: true }`, OG/Twitter metadata.
- **Non-Root Guardrail**: `Suite 26` ensures every non-root layout declares explicit `robots:` metadata and forbids `alternates.canonical` outside `client/app/about/layout.tsx`.
