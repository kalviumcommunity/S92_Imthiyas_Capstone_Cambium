# Cambium Research — Design System & Interaction Standards

> **Stage 3 Deliverable (`docs/product/04-design-system-and-interaction-standards.md`)**  
> Establishes consistent UI contracts using Cambium Living Materials tokens (`tokens/cambium.tokens.json`).

---

## 1. Standard Form & Interactive Control Contract
- **Validation**: Client-side inline hints (`aria-invalid`, `aria-describedby`) mirror backend DTO rules (`class-validator`), while server validation remains authoritative.
- **No Unwired Interactive Controls**: Every rendered button, tab, row action, and dropdown executes real persistence, navigation, or honest disabled explanation (`disabled` + tooltip/helper text) — never silent no-ops or simulated success toasts.
- **Async States**:
  - `Loading`: Content-shaped skeleton or button label lock (`disabled={isPending}`).
  - `Empty`: Honest explanation + direct next action (`Create workspace`, `Reset filters`).
  - `Error / 403 / 409`: Preserves user input, displays safe actionable error (`role="alert"`), and offers clear recovery path.

## 2. Theme, Contrast & Responsive Baselines
- All components support **Parchment Light** (`#FAF7F0` / `#202920` / `#3E6248`) and **Bioluminescent Botanical Dark** (`#0E140F` / `#EDEAE2` / `#4ADE80`).
- Evaluated across viewports `320×568`, `375×812`, `430×932`, `768×1024`, `1024×1366`, `1366×768`, `1440×900`, and `1920×1080` with `<= 1px` horizontal overflow and minimum `44×44px` interactive targets on mobile.
- Animations strictly execute GPU-composited transforms (`opacity`, `transform`) inside `MotionProvider` (`reducedMotion="user"`).
