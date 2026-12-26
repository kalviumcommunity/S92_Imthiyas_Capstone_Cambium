# Responsive Design Audit (`375px` – `1920px`)

> **Viewports Audited:** `375×812`, `390×844`, `768×1024`, `1366×768`, `1440×900` (Light + Dark), `1920×1080`.  
> **Live Overflow Result:** **`0 / 154` cells** overflow horizontally (`PASS` across all 22 accessible public/auth/legal/error routes). Protected-route runtime checks remain `NOT VERIFIED` (no prod creds).

| ID | Component / Route | Viewports | Sev | Status | Exact File:Line & Root Cause | Recommended Fix |
| :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| **`FE-RSP-01`** | `ToastProvider` | `375`, `390` | **P1** | `FAIL` | `ui/toast.tsx:56`: `max-w-sm (384px) + right-6 (24px) = 408px > 375/390px` (clips left edge) & `bottom-6` collides with `MobileNavigation` dock (`h-14`). | `left-4 right-4 sm:left-auto sm:right-6 sm:max-w-sm bottom-20 md:bottom-6`. |
| **`FE-RSP-02`** | Protected shell, modals, error pages | `375`, `390`, landscape | **P1** | `FAIL` | `87` `h-screen` + `13` `100vh` + `0` `dvh` hits; `max-h-screen overflow-hidden` on `error.tsx:136` & `not-found.tsx:120` clips CTAs on short viewports; `w-screen` (`(protected)/layout.tsx:26`, `InstitutionalSsoModal:111`, `OrcidLoginModal:181`). | Migrate to `h-dvh` / `min-h-dvh overflow-y-auto` and `w-full` / `inset-0`. |
| **`FE-RSP-03`** | `CookieConsent`, `UniversalThemeGearbox`, `MobileNavigation` | `375`, `390`, `768` | **P1** | `FAIL` | `CookieConsent.tsx:52` (`bottom-4 z-40`) collides with `MobileNavigation.tsx:293` (`h-14 z-40`); `UniversalThemeGearbox` (`theme-toggle.tsx:223`, `bottom-6 right-6 z-50`) overlaps `ToastProvider`. | Offset overlays `bottom-[calc(4rem+env(safe-area-inset-bottom))] md:bottom-6` with distinct z-index/corner slots. |
| **`FE-RSP-04`** | `DialogContent` | `375`, `390`, `1366×768` | **P2** | `FAIL` | `ui/dialog.tsx:35`: full width edge-to-edge, no `max-h-[90dvh] overflow-y-auto`. | Add `w-[calc(100%-2rem)] max-h-[90dvh] overflow-y-auto`. |
| **`FE-RSP-05`** | `(auth)/layout.tsx` | `768×1024`, `1366×768` | **P2** | `FAIL` | `md:grid-cols-[minmax(440px,45%)_1fr]` leaves only `248px` inner width at `768px`; `md:overflow-hidden` clips tall forms/errors. | Switch split to `lg:` and use `md:overflow-y-auto`. |
| **`FE-RSP-06`** | `MobileNavigation` dock | `375`, `390` | **P2** | `PARTIAL` | `6` tabs across `375px` (~`59px` each) truncate `"Opportunities"`/`"Workspace"`; missing `env(safe-area-inset-bottom)`. | Shorten label or cap to `5` tabs + add safe-area inset padding. |
| **`FE-RSP-07`** | `/reader`, `/` | `375`, `390`, `768` | **P2** | `PARTIAL` | `reader/page.tsx:751` (`w-[380px] shrink-0`), `:1255` (`w-[390px]`), `page.tsx:1462` (`min-w-[1060px]` scroll pan). | Responsive width / mobile sheet on `/reader`; compact mobile summary on `/`. |
| **`FE-RSP-08`** | Data tables (`5` tables) | All | **P3** | `PASS` | All 5 tables (`audit`, `observability`, `peer-review`, `settings`, `workspace`) wrapped in `overflow-x-auto`. | Maintain wrapper pattern. |
| **`FE-RSP-09`** | Wide desktop (`1920px`) & `Footer` | `1920` | **P3** | `PASS` | Proper max-widths (`max-w-7xl`, `1380px`, `1360px`, `1280px`) and `flex-wrap` footer. | Re-verify after Sprint 2 token updates. |
