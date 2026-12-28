# Indexable Page Strategy

| Tier | Routes | Directive | Sitemap? | Rationale |
| :--- | :--- | :--- | :--- | :--- |
| **P1 — Priority Indexable** | `/`, `/about` | `index, follow` | Yes | Core brand identity, product overview, substantive editorial content (`542 KB` / `74 KB`). |
| **P2 — Candidate (Held `noindex`)** | `/contact`, `/privacy`, `/terms`, `/disclaimer` | `noindex, follow` | No (for now) | Helpful trust pages; hold until legal review closes and substantive copy is finalized. |
| **P3 — Excluded** | `/pricing` (preview/billing `503`), `/careers`, `/status`, `/welcome`, `/institution-sso`, `/auth`, `/bookmarks`, `/reader`, all `(auth)/*`, all `(protected)/*`, error pages, `VERCEL_ENV=preview` | `noindex, nofollow` (auth/entry) or `noindex, follow` | No | Private, auth-gated, preview, or low search-intent routes. |
| **P4 — Obsolete / Redirect** | None identified on App Router | — | No | Monitor GSC 404/redirect reports post-deploy. |
