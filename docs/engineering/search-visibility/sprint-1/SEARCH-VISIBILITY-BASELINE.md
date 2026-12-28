# Search Visibility Baseline (Sprint 1)

- **Audit Date**: 2026-12-28
- **Verified Production Origin**: `https://cambium-research.vercel.app` (Next.js `16.4.6`, Vercel)
- **Total App Router Pages**: `50` (`client/app/**/page.tsx`): `5` `(auth)`, `26` `(protected)`, `5` error/status (`403`, `404`, `429`, `error-500`, `maintenance`), `14` public/legal/entry pages.

## Live HTTP Probe Baseline (Pre-Fix)
| URL | HTTP | `X-Robots-Tag` | `<meta name="robots">` | Canonical | JSON-LD | HTML Bytes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `/` | `200` | `index, follow` | `index, follow` | `https://cambium-research.vercel.app` | `True` | `542,186` |
| `/about` | `200` | `noindex, follow` | `noindex, follow` | *(none)* | `True` | `74,110` |
| `/pricing` | `200` | `noindex, follow` | `noindex, follow` | *(none)* | `True` | `69,990` |
| `/sign-in` | `200` | `noindex, follow` | `noindex, nofollow` | *(none)* | `True` | `59,645` |
| `/contact` | `200` | `noindex, follow` | `noindex, follow` | *(none)* | `True` | `23,079` |
| `/welcome` | `200` | `noindex, nofollow` | `noindex, nofollow` | *(none)* | `True` | `42,474` |
| `/sitemap.xml` | `200` | — | — | Only `https://cambium-research.vercel.app/` | — | `270` |
| `/robots.txt` | Timeout (20s) then OK | — | — | Contained `Disallow: /_next/` | — | — |
