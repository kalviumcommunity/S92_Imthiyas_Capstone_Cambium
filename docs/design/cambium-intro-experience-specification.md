# Cambium Research — Signature Intro Experience Specification

> **Design Direction**: `Living Research Instrument` (`#141A14` Forest-Black Canvas, Ivory `#FAF7F0`, Subdued Botanical Green `#78A880`, Mono `#A3B899`)  
> **Component**: [`client/components/landing/CambiumIntroPreloader.tsx`](../../client/components/landing/CambiumIntroPreloader.tsx)  
> **Principle**: *"An opening that introduces the identity. A transition that respects the user. A product that earns the experience."*

---

## 1. Brand Assets & Typography Preserved
- **Dual Fibonacci Spiral Mark**: Rendered directly from official vector asset `/public_logo/cambium-logo-dark.svg` without distortion or continuous infinite rotation.
- **Wordmark Hierarchy (`Manrope`)**: Monumental uppercase `CAMBIUM` (`font-bold`, `-0.04em` tight tracking, `#FAF7F0`) paired with subdued botanical `RESEARCH` (`font-light`, `0.04em` wide tracking, `#78A880`).
- **Editorial Serif & Monospace Pairing**: `"The Research Operating System."` in `Newsreader` italic serif balanced against `JetBrains Mono` labels (`CAMBIUM RESEARCH · WORKSPACE` and `DISCOVERY · KNOWLEDGE GRAPH · WORKSPACES`).

---

## 2. Truthful Metadata & Removal of Simulated Telemetry
- Eliminated `"Kernel 2.4"`, rotating `"INDEXING RESEARCH TOPICS"` strings, `"READY"` assertions, and numeric `"0%..100%"` counters that contradicted readiness.
- Replaced the bottom-right loader meter with an unlabelled GPU-accelerated (`scaleX`) choreography hairline completing in sync with the 5-stage entrance.
- Rendered the central wordmark inside an accessible presentation block (`aria-label="Cambium Research"`) so the underlying Hero retains the document's single primary `<h1>` landmark.

---

## 3. Accessibility & Viewport Verification Matrix (`PASS`)

| Criterion | Status | Evidence |
| :--- | :--- | :--- |
| Keyboard `Escape` & visible `Skip [Esc]` control | `PASS` | Verified in `tests/e2e/09-motion-accessibility.spec.ts` & `11-intro-experience.spec.ts` |
| Same-session persistence (`sessionStorage`) + `?replay=true` | `PASS` | Plays once per browser session unless `?replay=true` is passed |
| `prefers-reduced-motion: reduce` instant exit | `PASS` | Exits via `requestAnimationFrame` (`0ms` fade) with zero trap |
| `320×568` through `1920×1080` layout fit | `PASS` | Verified zero clipping / zero horizontal overflow across responsive breakpoints |
| WCAG 2.2 AA critical Axe checks on `/` | `PASS` | Verified zero critical violations in `05-accessibility-audit.spec.ts` |
