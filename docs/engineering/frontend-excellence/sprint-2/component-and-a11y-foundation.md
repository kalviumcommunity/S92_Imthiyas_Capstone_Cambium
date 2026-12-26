# Sprint 2 — Shared Components, Shell & Accessibility Foundation

> **Owners:** `@shared-ui-owner` (`#47`) + `@shell-a11y-owner` (`#46`) + coordinator `sync-logos.mjs` fix.

---

## 1. Shared UI & Overlay Improvements

| Area | Canonical ID | Change Delivered |
| :--- | :---: | :--- |
| **Offline Sync Safety** | `FE-CAN-01` | Removed silent `removeSyncMutation()` deletion & fake `"All local edits successfully pushed"` claim from `OfflineSyncBanner.tsx`; unmounted duplicate `<OfflineSyncBanner />` from root `layout.tsx`; hardened `OfflineBanner.tsx` contrast & dark tokens. |
| **CookieConsent** | `FE-CAN-04`, `FE-CAN-16` | `<h3>` → `<h2>`; `z-[60] isolate`; docked bottom-right on auth routes (`md:left-auto md:right-6 md:max-w-sm`) so `/sign-in` form & `"Create account"` remain unobstructed; clears mobile bottom dock; `dark:text-[#0E140F]` on `#4ADE80`. |
| **ToastProvider** | `FE-CAN-04`, `FE-CAN-14` | Mobile bounds `left-4 right-4 sm:left-auto sm:right-6 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:bottom-6`; full dark mode; `role="alert"` (`assertive`) for errors; removed redundant nested `<LazyMotion><MotionConfig>`. |
| **ThemeToggle / Gearbox** | `FE-CAN-04`, `FE-A11Y-08` | Added explicit `aria-label` + Arrow/Home/End roving tabindex on radios; moved `UniversalThemeGearbox` to bottom-left above dock. |
| **CitationModal** | `FE-CAN-07` | Removed hardcoded `"Attention Is All You Need"` & simulated `setTimeout(700ms)` CrossRef check from `ui/citation-modal.tsx`; delegates to `CitationExportModal` (preserving `useAccessibleModal` / `EW-305`). |
| **UI Primitives** | `FE-CAN-14`, `FE-RSP-04`, `FE-A11Y-03/04/11` | `Button` (`h-11` / `isLoading` + `aria-busy`); `Input` (`aria-[invalid=true]` styling); `Dialog` (`w-[calc(100%-2rem)] max-h-[90dvh] overflow-y-auto`, removed `focus:ring-1`); `ConflictModal` keyboard radio buttons; `ShortcutsModal` & `CommandPalette` (`useAccessibleModal`, `role="listbox"`); `ArtifactDropzone` keyboard `Browse Files` button; `ReactiveNullState` meta-copy removed + dark mode. |
| **Public Assets** | `FE-CAN-10` | Resized `Profile.png` (`2.48 MB`→`145 KB`), `monarch-butterfly.png` (`485 KB`→`31 KB`), `dandelion-puffball.png` (`309 KB`→`36 KB`); removed 15 unused `cambium-emblem*.png` files across `public_logo/`, `public/`, `public/public_logo/` + `cotton-seed.png`; updated `client/scripts/sync-logos.mjs` so builds never restore them; added `width`/`height`/`decoding="async"` to `CambiumLogo.tsx`. Total `client/public/`: **`15.33 MB` (`58` files) → `5.96 MB` (`47` files), `-61.1%` (`-9.37 MB`)**. |

## 2. Application Shell, Navigation & Landmarks

- **`(protected)/layout.tsx` (`FE-CAN-05`):** `<div id="main-content">` → `<main id="main-content" tabIndex={-1}>`; `h-screen w-screen` → `h-dvh w-full`; raw hexes → `bg-canvas text-ink-primary`; dock safe-area inset padding.
- **`(protected)/observability/layout.tsx` (`FE-CAN-05`):** Added missing metadata layout (`title: "Observability"`).
- **`(protected)/error.tsx` (`FE-A11Y-06`):** `<h2>` → `<h1>`; `#85877B` → `#62685E`.
- **`(auth)/layout.tsx` (`FE-CAN-15`, `FE-PERF-07`):** Split-panel breakpoint `md:` → `lg:`; `md:overflow-y-auto`; `dvh`; scoped `<GoogleOAuthProvider>` here instead of root `layout.tsx`.
- **`GlobalSidebar.tsx` (`FE-CAN-06`):** Sign out `<button>` moved out of `<Link href="/profile">` as clean sibling; `h-[calc(100dvh-20px)]`; `onFocusCapture`/`onBlurCapture` expand; Pin `aria-label`/`aria-pressed`; nav links `aria-label`/`aria-current="page"`.
- **`MobileNavigation.tsx` (`FE-CAN-06`, `FE-RSP-06`):** `useAccessibleModal` + `aria-expanded`/`aria-controls`; `safe-area-inset-bottom` dock; shortened `"Dashboard"`→`"Home"` & `"Opportunities"`→`"Grants"`.
- **`InstitutionalSsoModal.tsx`, `OrcidLoginModal.tsx`, `GlobalRagAssistant.tsx`:** Wired `useAccessibleModal` focus trap/return/Escape + `inset-0`/`max-h-[90dvh]`.
- **`LegalViewer.tsx` (`FE-CAN-02`, `FE-CAN-05`, `FE-QA-04`):** Added `id="main-content" tabIndex={-1}`, `role="tablist"`/`tab`/`aria-selected`/`tabpanel`, labeled TOC `<nav>` & filter input, dark token overhaul + descendant overrides.
- **`LandingMegaNav.tsx`, `PublicHeader.tsx`, `Footer.tsx`:** Solid mega-menu & mobile drawer scrims; `Footer` `#85877B` → `#62685E` / `#A3B899`.
- **`33/33` `loading.tsx` files (`FE-CAN-14`):** All updated with `dark:` tokens, `role="status"`, `aria-label`, and `dvh`.
