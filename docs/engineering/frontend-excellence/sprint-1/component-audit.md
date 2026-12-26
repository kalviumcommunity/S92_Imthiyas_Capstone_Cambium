# Component System Audit (`97` Files in `client/components/`)

> **Auditors:** `@ds-arch-audit`, `@visual-ux-interaction`, `@a11y-responsive` · **Verifier:** `@fe-s1-verifier` (`#40`).

---

## 1. Critical Shared Component Defects

| ID | Component | Severity | Status | Evidence & Issue | Sprint 2 Action |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `FE-CAN-01` | `OfflineSyncBanner.tsx` vs `OfflineBanner.tsx` | **P0** | `FAIL` | `OfflineSyncBanner.tsx:38-40` (mounted in `layout.tsx:194,200`) deletes queued IndexedDB mutations with **zero HTTP replay** while claiming `"All local edits successfully pushed"`. `OfflineBanner.tsx` (`(protected)/layout.tsx:41`) uses a different store → dual conflicting banners. | Unify into single IndexedDB sync banner with real HTTP replay or honest offline-only status. |
| `FE-CAN-07` | `ui/citation-modal.tsx` vs `CitationExportModal.tsx` | **P1** | `FAIL` | `ui/citation-modal.tsx:28-37,118-127` falls back to `"Attention Is All You Need"` and simulates CrossRef verification with `setTimeout(700ms)`. | Consolidate into one `CitationExportModal` with zero mock fallbacks. |
| `FE-CAN-08` | `ui/destructive-modal.tsx` | **P1** | `FAIL` | **`0` importers app-wide.** Draft delete (`ProposalDraftsDesk.tsx:525`), member revoke (`CollaborativeProjectsDesk.tsx:620`), and moderation actions (`community/page.tsx:1256`) fire on single click. | Wire `DestructiveModal` to all irreversible/high-impact actions. |
| `FE-CAN-04` | `CookieConsent.tsx`, `ui/toast.tsx`, `ui/theme-toggle.tsx` | **P1** | `FAIL` | `CookieConsent` blocks `/sign-in` CTA & bleeds behind hero on `/`; `<h3>` at `:62` creates `h1→h3` skip on 7 routes. `ToastProvider` (`ui/toast.tsx:57`) clips left edge at `375/390px`, light-only colors, `role="status"` on errors, redundant nested `LazyMotion`. `ThemeToggle` lacks `aria-label` & arrow-key roving tabindex. | Fix z-index/corner slots, safe bottom offset, dark variants, `role="alert"` on errors, remove nested `LazyMotion`, change `<h3>`→`<h2>`, add ARIA/keys. |
| `FE-CAN-06` | `GlobalSidebar.tsx`, `MobileNavigation.tsx`, custom modals | **P1** | `FAIL` | `GlobalSidebar.tsx:434,480` nests `<button>` inside `<Link>`, hover-only expand (`:177`), Pin lacks `aria-label`/`aria-pressed` (`:199`). `MobileNavigation`, `InstitutionalSsoModal`, `OrcidLoginModal`, `ShortcutsModal`, `CommandPalette`, `GlobalRagAssistant` lack full focus trap/return. | Fix sibling markup + `focus-within` + `aria-*`; apply `useAccessibleModal` / Radix `Dialog`. |
| `FE-CAN-14` | `ui/button.tsx`, `ui/input.tsx`, `ui/badge.tsx`, `loading.tsx` | **P2** | `PARTIAL` | `Button` lacks `h-11` (`44px`) & `isLoading`/`aria-busy`; `Input` lacks `aria-invalid` error styling; `Badge` uses undefined Tailwind color names; **`0/33` `loading.tsx` files have `dark:` classes or `role="status"`**. | Complete variant/state matrices & dark-mode skeletons. |

## 2. Duplicate & Dead Component / Module Inventory (`FE-CMP-03` / `FE-CMP-04`)

- **Unused Radix UI primitives (`0` importers):** `ui/dialog.tsx`, `ui/dropdown-menu.tsx`, `ui/select.tsx`, `ui/tabs.tsx`, `ui/tooltip.tsx`, `ui/checkbox.tsx`, `ui/label.tsx`, `ui/separator.tsx`, `ui/textarea.tsx` — while the app maintains **`26` bespoke `role="dialog"` modals across `25` files**.
- **Duplicate UI pairs:**
  - `CambiumLogo.tsx` (`167L`, `20` refs) vs dead `ui/CambiumLogo.tsx` (`2L`, `0` refs)
  - `ui/skeleton.tsx` (`234L`, `11` refs) vs `ui/skeletons/skeleton.tsx` (`160L`, `1` ref)
  - `PublicHeader.tsx` (`188L`, `5` refs) vs dead `Navbar.tsx` (`128L`, `0` refs) vs `landing/LandingMegaNav.tsx` (`680L`, `1` ref)
  - Dead `ui/empty-states/empty-state.tsx` (`137L`, `0` refs) vs `ui/reactive-null-state.tsx` (`168L`, `1` ref — has `AGENTS.md §8` meta-commentary & `0 dark:` classes)
  - Dead landing files (`0` importers because `app/page.tsx` inlines them): `landing/{EcosystemGraph,IntelligenceSection,EcosystemMapSection,TestimonialsSection}.tsx` (`TestimonialsSection.tsx:66` exports a duplicate `Footer`!)
  - Duplicate `NetworkBackground` canvas in `app/error.tsx:17` & `app/not-found.tsx:17`
  - Dead/unused helpers: `ui/cold-start-splash.tsx`, `motion/Reveal.tsx`, `motion/StaggerContainer.tsx`, `lib/design-tokens.ts`
- **Duplicate `client/lib/` modules:** `3` offline stores (`offline-queue.ts`, `offline/offlineStorage.ts`, `storage/offline-store.ts`), `2` socket hooks (`hooks/useSocket.ts`, `realtime/useRealtimeEvents.ts`), `4` API modules (`api.ts`, `scholarly-api.ts`, `http-client.ts`, `orcid-api.ts`).
