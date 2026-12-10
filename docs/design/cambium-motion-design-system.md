# Cambium Research — Intro Motion Design System

> **Motion Stack**: `framer-motion` (`LazyMotion features={domAnimation} strict` via `MotionProvider`), `CAMBIUM_EASING`, GPU-composited properties only (`opacity`, `transform`, SVG `pathLength`).

---

## 1. Five-Stage Intro Choreography (`1,850ms` Active + `260ms` Exit)

| Stage | Window | Visual Action | Motion Properties |
| :--- | :--- | :--- | :--- |
| **Stage 1 — Environment** | `0–300ms` | Deep forest-black canvas, layered `40px`/`160px` topological grid, subtle radial luminescence | `opacity: 0 -> 0.20` (grid), `opacity: 0 -> 1` (glow) |
| **Stage 2 — Brand Emblem** | `250–800ms` | Dual Fibonacci spiral mark enters at center and settles calmly | `scale: 0.94 -> 1`, `rotate: -6 -> 0`, `opacity: 0 -> 1` |
| **Stage 3 — Wordmark & Axis** | `550–1300ms` | Dotted horizontal calibration axis draws; `CAMBIUM` appears followed by `RESEARCH` | `pathLength: 0 -> 1`, `opacity: 0 -> 1`, `y: 8 -> 0`, `x: -6 -> 0` |
| **Stage 4 — Identity Copy** | `1050–1600ms` | `"The Research Operating System."` serif italic & monospace descriptor reveal | `opacity: 0 -> 1`, `y: 6 -> 0` |
| **Stage 5 — Hairline & Exit** | `1380–2110ms` | Footer brand line + decorative hairline finish; `AnimatePresence` fades smoothly into Hero | `scaleX: 0 -> 1`, exit `opacity: 1 -> 0`, `scale: 1 -> 1.012` |

---

## 2. Design Decisions & Guardrails
- **Zero Continuous Loops**: No `repeatCount="indefinite"`, no infinite spinning logos, and no continuous 60fps procedural `<canvas>` loop blocking main-thread idle time.
- **No Unapproved Dependencies**: Uses Cambium's established tree-shaken `MotionProvider` (`{ m, AnimatePresence }` from `framer-motion`) without adding redundant animation libraries.
- **Performance Discipline**: All animated layers operate strictly on compositor properties (`transform`, `opacity`, SVG stroke `pathLength`) causing zero layout shifts (`CLS = 0`).
