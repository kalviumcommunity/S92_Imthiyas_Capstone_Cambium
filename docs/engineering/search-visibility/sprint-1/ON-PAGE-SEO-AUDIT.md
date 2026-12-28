# On-Page SEO Audit

- **`/`**: Unique title, description, canonical, OG/Twitter card (`/opengraph-image`), `H1` inside `HomePageClient.tsx`. Heavy `542 KB` HTML payload noted for future splitting.
- **`/about`**: Good editorial hierarchy (`H1`, `H2`, `H3`, `74 KB`), missing canonical/OG/Twitter tags, claimed unverified sources (`NSF, NIH, Horizon Europe, IEEE, Springer`), and linked hero/closing CTAs to auth-gated `/opportunities` (fixed in Sprint 2).
- **Non-indexable pages**: Keep concise, clear titles via `%s · Cambium Research` template without polluting sitemap or emitting site-level JSON-LD.
