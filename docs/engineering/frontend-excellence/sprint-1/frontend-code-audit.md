# Frontend Code & Architecture Audit

> **Branch:** `engineering/frontend-ux-design-system-excellence` · **Commit:** `7399c0e`  
> **Scope:** `50` `page.tsx`, `48` `layout.tsx`, `97` components, `33` `loading.tsx`, `4` error boundaries, `client/lib/**`, `client/eslint.config.mjs`.

---

## 1. Key Findings (`FE-ARCH-01` – `FE-ARCH-04`)

| ID | Severity | Status | Verified Facts & Root Cause | Recommended Fix |
| :--- | :---: | :---: | :--- | :--- |
| **`FE-ARCH-01`** | **P1** | `FAIL` | `/bookmarks` and `/reader` are in `proxy.ts:26,30` `PROTECTED_PREFIXES` yet live **outside `(protected)/`**, bypassing `AuthGuard` and sidebar shell. `(protected)/layout.tsx:35` renders `<div id="main-content">` (no `<main>`). `observability/page.tsx` lacks a sibling `layout.tsx` (no page `<title>`). | Move `/bookmarks` & `/reader` into `(protected)/` (or align `proxy.ts`); change `(protected)/layout.tsx` to `<main>`; add `observability/layout.tsx`. |
| **`FE-ARCH-02`** | **P1** | `FAIL` | **`47/50` pages (`94%`)** and **`83/97` components (`85.6%`)** declare `"use client"` (only `/disclaimer`, `/privacy`, `/terms` are Server Component pages). **`18` files exceed `1,000` lines** (`page.tsx` `3,941L`, `workspace/page.tsx` `3,432L`, `settings/page.tsx` `2,311L`, `discover/page.tsx` `2,296L`, `opportunities/page.tsx` `2,145L`, `community/page.tsx` `1,846L`, `publications/page.tsx` `1,780L`, `welcome/page.tsx` `1,746L`, `os/page.tsx` `1,589L`, `lib/api.ts` `1,551L`, `profile/page.tsx` `1,489L`, `CollaborativeProjectsDesk.tsx` `1,439L`, `reader/page.tsx` `1,418L`, `portfolio/page.tsx` `1,274L`, `ProposalDraftsDesk.tsx` `1,229L`, `intelligence/page.tsx` `1,140L`, `graph/page.tsx` `1,131L`, `ui/command-palette.tsx` `1,022L`). | Extract thin Server Component shells + split high-churn desks into focused feature modules (`<400L` target). |
| **`FE-ARCH-03`** | **P2** | `PARTIAL` | **`19/50` routes** lack sibling `loading.tsx` (incl. `community`, `messages`, `workspace/upload`, `bookmarks`, `observability`, `changelog`). Only `app/error.tsx`, `app/global-error.tsx`, and `(protected)/error.tsx` exist (no per-module `error.tsx` on `workspace`, `discover`, `community`, `graph`, `intelligence`, `billing`). | Add dark-aware `loading.tsx` & module `error.tsx` boundaries. |
| **`FE-ARCH-04`** | **P2** | `FAIL` | **`130` `key={i\|idx\|index}` hits across `58` files**; SSR hydration hazard in `EvidenceBasedContributions.tsx:641` (`useState(new Date().toISOString().slice(0, 10))`); **`179` `: any`/`as any` hits across `44` files** (worst: `discover/page.tsx` `47`, `lib/scholarly-api.ts` `19`); `client/eslint.config.mjs:11-26` disables `8` key rules (`no-explicit-any`, `no-unused-vars`, `no-unescaped-entities`, `no-img-element`, 4 React 19 hooks rules), and `no-restricted-syntax` checks only `4` toy hexes. | Replace index keys on dynamic lists, defer `new Date()` to `useEffect`, re-enable lint rules incrementally, expand hex ratchet. |

## 2. Production CSP & Runtime Errors (`FE-CAN-09` / `FE-QA-03` / `FE-QA-07`)

- `client/next.config.ts:62-84` `connect-src` omits `www.ebi.ac.uk` & `doaj.org`, causing live CSP blocks on `/` (9 console errors incl. OpenAlex `429`). Proxy third-party scholarly queries through NestJS or declare clean CSP allowances / static landing preview.
- `/status` triggers live `GET /404?_rsc=...` prefetch `404` console errors (`768`, `1440L`, `1440D`, `1920`). Fix broken prefetch link target.
