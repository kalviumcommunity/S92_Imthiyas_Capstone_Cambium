# Cambium Research — Intro Experience Phase Zero Audit

> **Phase Zero Reconnaissance Deliverable**  
> **Component**: [`client/components/landing/CambiumIntroPreloader.tsx`](../../client/components/landing/CambiumIntroPreloader.tsx)  
> **Host Route**: [`client/app/page.tsx`](../../client/app/page.tsx)  
> **Classification**: `PARTIAL` (Strong visual identity undermined by fake progress telemetry, continuous procedural canvas overhead, conflicting `<h1>`, and per-reload replay without intra-session persistence)

---

## 1. Visual & Brand Assets Inventory
- **Primary Emblem**: Official SVG asset `/public_logo/cambium-logo-dark.svg` (dual Fibonacci golden spiral mark).
- **Wordmark Typography**: `Manrope` (`var(--font-sans)`), paired contrast between heavy `CAMBIUM` (`font-bold`, `tracking-[-0.04em]`, `#FAF7F0`) and light `RESEARCH` (`font-light`, `tracking-[0.04em]`).
- **Descriptor Typography**: `Newsreader` italic (`var(--font-serif)`) for `"The Research Operating System."` + `JetBrains Mono` (`var(--font-mono)`) for small edge labels.
- **Animation Architecture**: Root wrapped in `<MotionProvider>` (`LazyMotion` + `domAnimation`, `framer-motion` tree-shaken `{ m, AnimatePresence }`) cleanly on `app/page.tsx`.

---

## 2. Specific Technical & Credibility Defects Identified

1. **Misleading Runtime Theatre (`PASS` -> `FAIL` credibility check)**:
   - Top header renders `"Cambium Runtime · Kernel 2.4"`, implying a kernel subsystem version that does not exist in code.
   - Center subtitle cycles `"INDEXING RESEARCH TOPICS"`, `"CONNECTING CITATION GRAPH"`, `"PREPARING WORKSPACE"` based solely on an elapsed `requestAnimationFrame` timer (`TOTAL_DURATION_MS = 780`), while the bottom-left simultaneously asserts `"RESEARCH PLATFORM · READY"` next to a `0%..100%` loading counter.
2. **Duplicate Primary Heading Landmark (`<h1>`)**:
   - Intro uses `<h1>CAMBIUM RESEARCH</h1>` while Hero renders `<h1>Your research world, connected.</h1>`, creating two top-level `<h1>` headings during initial render.
3. **Lack of Intra-Session Skip Persistence**:
   - While `?replay=true` works for intentional replays, navigating back to `/` or reloading within an active session replays the overlay unconditionally unless OS `prefers-reduced-motion` is enabled.
4. **Heavy Procedural Canvas Loop**:
   - Full-viewport `<canvas>` renders 10 quadratic bezier paths + pulsing nodes + particle tracers on every animation frame even though `0.8s–2s` intro fades out almost immediately. Replacing with lightweight GPU-composited Motion choreography reduces main-thread work and respects reduced-motion cleanly.
5. **Contrast Calibration on `#141A14`**:
   - Subdued green `#3F5844` on `#141A14` renders dimly (`< 2.5:1`); upgrading to `#78A880` preserves subdued botanical green hierarchy while improving legibility and Axe compliance.

---

## 3. Verification Classification Baseline

| Capability | Baseline Status | Notes |
| :--- | :--- | :--- |
| Visual identity & dark forest instrument aesthetic | `PASS` | Core colors, spiral emblem, grid, and font hierarchy preserved |
| Truthful status & progress indicator | `FAIL` | Shows `"Kernel 2.4"` and `"0%..100%"` alongside `"READY"` |
| `Skip [Esc]` button & Escape keyboard dismissal | `PASS` | Preserved and enhanced with `focus-visible` ring + `aria-label` |
| Same-session persistence (`sessionStorage`) | `NOT IMPLEMENTED` | Only `?replay=true` existed |
| Reduced motion instant reveal | `PASS` | Preserved and verified immediately on mount |
