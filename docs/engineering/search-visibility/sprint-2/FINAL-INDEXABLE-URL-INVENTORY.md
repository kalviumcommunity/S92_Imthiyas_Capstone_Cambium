# Final Indexable URL Inventory

| URL | Classification | Robots | Sitemap | Canonical |
| :--- | :--- | :--- | :--- | :--- |
| `https://cambium-research.vercel.app` | **P1 — Index** | `index, follow` | Yes (`priority: 1.0`, `weekly`) | `https://cambium-research.vercel.app` |
| `https://cambium-research.vercel.app/about` | **P1 — Index** | `index, follow` | Yes (`priority: 0.8`, `monthly`) | `/about` |
| `/contact`, `/privacy`, `/terms`, `/disclaimer` | **P2 — Held** | `noindex, follow` | No | *(none)* |
| `/pricing`, `/careers`, `/status`, `/bookmarks`, `/reader`, all `(protected)/*` | **P3 — Excluded** | `noindex, follow` | No | *(none)* |
| `/sign-in`, `/sign-up`, `/forgot-password`, `/reset-password`, `/verify-otp`, `/welcome`, `/institution-sso`, `/auth` | **P3 — Excluded** | `noindex, nofollow` | No | *(none)* |
| Any `VERCEL_ENV === "preview"` deployment | **P3 — Excluded** | `noindex, nofollow` | No | *(none)* |
