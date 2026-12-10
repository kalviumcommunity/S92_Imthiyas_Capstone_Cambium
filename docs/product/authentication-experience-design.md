# Cambium Research — Authentication Experience Design & Motion System

> **Design & Motion Specification**  
> **Scope**: `client/app/(auth)/layout.tsx`, `client/components/auth/CambiumAuthNetwork.tsx`, and all `(auth)` routes + provider modals.

---

## 1. Visual Architecture & Brand Identity

Cambium preserves the refined editorial two-column composition across authentication surfaces (`md` and above) paired with a compact mobile bar below `768px`:

- **Left Column — Narrative & Living Ecosystem (`#F2EBDD` Light / `#131C15` Dark)**:
  - Displays `CambiumLogo` (`href="/"`) cleanly aligned with editorial serif headline `"Research begins with a connection."` and concise workflow copy (*"Discover opportunities, organize your research, connect with collaborators, and bring your scholarly work into one connected workspace."*).
  - Features `CambiumAuthNetwork` — an illustrative diagram connecting scholarly entities (`Researcher Hub`, `Grant Call`, `Workspace`, `Collaborator`, `Journal`, `Citation`, `Institution`, `Fellowship`). Explicitly labeled as an illustrative diagram rather than live telemetry.
- **Right Column — Clear Authentication Panel (`#FAF7F0` Light / `#0E140F` Dark)**:
  - Maximum content width constrained cleanly (`max-w-[420px]`) for rapid eye scanning.
  - Compact top utility bar pairs `<CambiumLogo />` (on mobile), `<ThemeToggle variant="minimal" />`, and `Back to CAMBIUM RESEARCH` link.
  - Strict theme parity between **Parchment Light** and **Bioluminescent Botanical Dark** tokens (`#3E6248` Canopy / `#4ADE80` Emerald Glow, `#202920` / `#EDEAE2` primary ink, `#B33D35` / `#F87171` semantic error ink).

---

## 2. Motion Choreography Specification

All motion in `(auth)/*` executes inside `MotionProvider` (`LazyMotion` + `domAnimation` + `MotionConfig reducedMotion="user"`):

| Element | Timing | Mechanism | Settle Behavior |
| :--- | :--- | :--- | :--- |
| Form / Page Entrance (`fadeUpVariants`) | `280ms–450ms` | GPU `opacity` + `translateY` (`m.div`) | Immediate interactive readiness; never blocks input focus or button clicks |
| `CambiumAuthNetwork` Nodes | `120ms–740ms` stagger | GPU `opacity` + `translateY` (`m.g`) | Settles completely after entrance (`0` infinite SVG SMIL loops) |
| `CambiumAuthNetwork` Edges | `350ms–1040ms` sequential | SVG `pathLength` (`m.line`) | Draws connections once cleanly and rests calmly |
| Pointer Cluster Highlight | `200ms` CSS transition | Hover state on connected edges/halo | Stationary readable labels; pointer never hijacks form interaction |
| Reduced Motion (`prefers-reduced-motion: reduce`) | `0ms` | `useReducedMotion()` + `MotionConfig` | Instant settled state with full visual legibility |
