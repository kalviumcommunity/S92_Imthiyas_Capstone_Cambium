# Engineering Note: Intro-to-Landing Page Handoff

> **Connected Architecture**: [`CambiumIntroPreloader.tsx`](../../client/components/landing/CambiumIntroPreloader.tsx) → [`Home` & `Hero`](../../client/app/page.tsx) → [`CountUpMetric`](../../client/components/landing/MotionPrimitives.tsx)

---

## 1. Single-Route State Handoff (Zero Route Flicker)
- Rendering the opening experience cleanly on `/` inside `MotionProvider` avoids client/server route-change hydration flashes while allowing underlying Hero DOM and links to remain mount-ready immediately.
- Once `CambiumIntroPreloader` triggers `onComplete()` (either after its `1.85s` natural settle, intra-session fast skip, `prefers-reduced-motion` instant path, or `Skip [Esc]` click/keypress):
  1. `sessionStorage.setItem("cambium-intro-seen", "1")` records intra-session completion.
  2. `setIntroSettled(true)` fires in `Home`.
  3. `Hero` reveals typography elements cleanly via GSAP (`runReducedMotionSafeGsap`) while Hero ledger counters (`250M+`, `85,000+`, `100+`) begin counting smoothly from `0` over `2.35s–2.80s`.

---

## 2. Session & Replay Policy
- **First Visit in Tab/Session**: Plays full 5-stage opening sequence (~`1.85s` + `0.26s` fade).
- **Navigating Back to `/` or Reloading in Same Session**: Automatically skips immediately via `sessionStorage` check (`requestAnimationFrame`) so returning users reach the landing page without friction.
- **Explicit Replay (`/?replay=true`)**: Bypasses intra-session skip cleanly when requested.
- **Skip / Escape**: Immediately cancels active timers, persists `cambium-intro-seen`, and transitions cleanly out in `160ms`.
- **Verification**: Covered by Jest unit guards (`tests/unit/18-intro-experience.spec.ts`) and live Playwright E2E checks (`tests/e2e/11-intro-experience.spec.ts`, `05-accessibility-audit.spec.ts`, `08-responsive-viewports.spec.ts`, `09-motion-accessibility.spec.ts`).
