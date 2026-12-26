# Frontend Performance Audit (Static & `.next` Build Artifacts)

> **Build Inspected:** Existing fresh `client/.next` (`2026-12-25 16:15:46`, `BUILD_ID: VAbYcVWL430IuYgkI4IJc`).  
> **Actual Totals:** `104` JS chunks = **`3,660.6 KB`** · `2` CSS chunks = **`220.8 KB`** (`1xrutt5ejyxrs.css` = **`194.9 KB`**) · `26` media files = **`995.5 KB`** · `client/public/` = `58` files / **`15.33 MB`**.  
> **Honest `NOT VERIFIED`:** Live Lighthouse scores (FCP, LCP, INP, CLS, TTFB, TBT), gzip/brotli wire bytes, React Profiler timings, `document.fonts` runtime check, `Cache-Control` headers, and 60fps traces were **not measured**.

---

## 1. Per-Route Uncompressed Disk Chunk Sizes (`page_client-reference-manifest.js`)

| Route | JS Chunks | JS KB | CSS KB | Total Disk KB |
| :--- | ---: | ---: | ---: | ---: |
| `/` (`page.tsx`) | 16 | **649.5 KB** | 220.8 KB | **870.3 KB** |
| `/opportunities` | 20 | **490.7 KB** | 220.8 KB | **711.5 KB** |
| `/discover` | 20 | **483.7 KB** | 220.8 KB | **704.5 KB** |
| `/settings` | 21 | **477.7 KB** | 220.8 KB | **698.5 KB** |
| `/community` | 20 | **441.1 KB** | 220.8 KB | **661.9 KB** |
| `/workspace` | 20 | **439.0 KB** | 220.8 KB | **659.8 KB** |
| `/dashboard` | 19 | **423.7 KB** | 220.8 KB | **644.5 KB** |

*Largest single JS chunk: `2sv0z1j4iepqx.js` (**303.5 KB**, contains `gsap` + `ScrollTrigger`), followed by `13ztn1-bv_10h.js` (`229.0 KB`, `react-dom`), `1rwxu9b8455vz.js` (`160.2 KB`, `discover`).*

## 2. Performance Findings (`FE-PERF-01` – `FE-PERF-12`)

| ID | Sev | Status | Verified Finding | Recommended Fix |
| :--- | :---: | :---: | :--- | :--- |
| **`FE-PERF-01`** | **P1** | `FAIL` | `client/public/Profile.png` is **`2,425.6 KB`** (`896×1195 px`), referenced in 11 places (incl. `GlobalSidebar.tsx:464` as fallback `32×32 px` avatar and hardcoded in `settings/page.tsx:2235`); live `/` reported `naturalWidth === 0` intermittently at `1366`/`1440D`/`1920`. Unreferenced `cambium-emblem*.png` (`10` files, `588–727 KB` each) & `cotton-seed.png` (`377.1 KB`). | Convert `Profile.png` to AVIF/WebP (`≤160px` avatar, `≤600px` card, ~`15–40 KB`); delete unused PNGs (target `public/` `< 2 MB`). |
| **`FE-PERF-02`** | **P1** | `FAIL` | **`13` base64-raster SVGs >20 KB** (`@fe-s1-verifier` exact count): `client/app/icon.svg` (`538.5 KB` emitted verbatim into `.next/static/media/`), `favicon.svg` (`538.5 KB × 2`), logo SVGs (`256–283 KB × 10`). `CambiumLogo.tsx:58,63` renders both light & dark `<img>` tags simultaneously. | Replace with true vector SVG (`<5 KB`) or small PNG/WebP; drop duplicates; render single theme-aware icon. |
| **`FE-PERF-03`** | **P1** | `FAIL` | `next.config.ts:20-22` sets `images: { unoptimized: true }`; `26` raw `<img>` tags across `16` files, **`0` `next/image` usages**; only `1/26` has `loading="lazy"`; `0/26` have explicit `width`/`height`. `monarch-butterfly.png` (`473.6 KB`) & `dandelion-puffball.png` (`301.3 KB`) rendered much smaller. | Pre-size WebP/AVIF + migrate to `<Image>` with `width`/`height`/`sizes`, `priority` on LCP only, `loading="lazy"` below fold. |
| **`FE-PERF-04`** | **P1** | `FAIL` | `layout.tsx` loads **`20` Google Font faces** (~`380 KB` woff2), yet `globals.css:12-18` overrides vars with unloaded `Instrument Sans`/`IBM Plex Mono`. | Drop overrides, bind `JetBrains Mono` cleanly, prune unused weights/italics. |
| **`FE-PERF-05`** | **P1** | `FAIL` | `page.tsx:27-29` eagerly imports `gsap` + `ScrollTrigger` for only **`2` calls** (`:407`, `:3886`), pushing landing JS to **`649.5 KB`** (`303.5 KB` chunk). | Replace 2 calls with existing `framer-motion` `m.*` / `IntersectionObserver`. |
| **`FE-PERF-06`** | **P2** | `PARTIAL` | `optimizePackageImports` omits `@radix-ui/*` & `framer-motion`; `/public_logo/*` sets `max-age=0, must-revalidate`; no long-term immutable cache headers for `/landing/*`/`/backgrounds/*`. | Expand `optimizePackageImports`; add versioned immutable cache headers. |
| **`FE-PERF-07`** | **P2** | `PARTIAL` | `GoogleOAuthProvider` mounted globally (`layout.tsx:183`); `socket.io-client` (`autoConnect: true`) imported on all 49 protected routes (`GlobalSidebar.tsx:45,93`); duplicate `LazyMotion` in `ui/toast.tsx:52`. | Scope `GoogleOAuthProvider` to `(auth)/layout.tsx`; defer socket; drop duplicate `LazyMotion`. |
| **`FE-PERF-08`** | **P2** | `FAIL` | Monolith hook density: `page.tsx` (`33` `useState`, `0` memo), `settings/page.tsx` (`45` `useState`, `14` `fetch`/`apiFetch`), `community/page.tsx` (`34` `useState`), `workspace/page.tsx` (`26` `useState`). | Split monoliths + migrate `useEffect` fetches to `useQuery`. |
| **`FE-PERF-09`** | **P2** | `PARTIAL` | `@tanstack/react-virtual` used in only `1` file (`VirtualizedAuditLedger.tsx`); `0` usages on `discover`, `opportunities`, `community`, `publications`. | Virtualize or paginate unbounded feeds/tables >50 rows. |
| **`FE-PERF-10`** | **P2** | `PARTIAL` | `194.9 KB` single global CSS (`220.8 KB` total CSS on every route); duplicate `.animate-drift-1..4` (`globals.css:705-708` vs `:1009-1031`); heavy `:not(...)` `!important` dark shims. | Deduplicate keyframes & migrate shims to CSS variables. |
| **`FE-PERF-11`** | **P3** | `PARTIAL` | Layout animation on `reader/page.tsx:748` (`width: 0→380`); `pulseGlow` animates `filter: drop-shadow` (`globals.css:994-996`); `367` `transition-all`, `90` `backdrop-blur`. *(Positive: all 30 `framer-motion` files use `m` / `LazyMotion`!)* | Use `transform`, opacity glow pseudo-element, and targeted `transition-colors`/`transform`. |
| **`FE-PERF-12`** | **P3** | `PARTIAL` | Only `3` files use `next/dynamic`; `community/page.tsx:17-20` eagerly imports `StructuredReviewModal`. | Dynamically import modals, graph explorers, and heavy tab panels. |
