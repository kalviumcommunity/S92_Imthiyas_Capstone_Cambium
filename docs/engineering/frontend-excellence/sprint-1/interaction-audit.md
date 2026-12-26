# Interaction & Usability Audit (Community, Collaboration & Platform)

> **Auditors:** `@visual-ux-interaction` + `@browser-qa-engineer` · **Verifier:** `@fe-s1-verifier` (`#40`).

---

## 1. Live Public Interactive Checks (`browser-qa-engineer`)

| Control / Flow | Status | Observed Behavior |
| :--- | :---: | :--- |
| Landing mega-menu (`Platform`) | `PASS` | Hover opens (`aria-expanded: "false"→"true"`, 7 links); `Escape` closes. *(Visual note: hero text faintly bleeds behind translucent panel.)* |
| Theme toggle (`LandingMegaNav`) | `PARTIAL` | Persists `localStorage.cambium-theme="dark"` & `#0E140F` across reload (`PASS`). Collapsed tap clicks active `Auto` rather than cycling; radio buttons lack `aria-label` (only `title`). |
| Mobile drawer (`390×844`) | `PARTIAL` | Opens/closes with `Escape`, but lacks backdrop scrim, collides visually with `CookieConsent`/hero, and shows dual theme toggles. |
| `/sign-in` ↔ `/sign-up` switch | **`FAIL`** | **`CookieConsent` `<aside>` intercepts pointer events on `"Create account"` and covers `"Sign in"` CTA** (`interaction-signin-cookie-obstruction-1440x900-light.png`). Passes only after dismissing banner. |
| `/contact` empty submit validation | `PARTIAL` | Blocks network submit and shows inline messages, but sets `0` `aria-invalid` and `0` `required` attributes. |
| Footer links on `/` (23 unique) | `PARTIAL` | `11` public `200 OK`, `11` internal `307` → `/sign-in` without auth/lock indicator, `1` external GitHub unprobed. |

## 2. Core UX, Heuristics & Interaction Defects (`FE-UX-*`, `FE-INT-*`)

- **Deceptive / fake-success actions (`FE-CAN-07`, P1):**
  - `/community:1177`: `Cite` triggers `"Citation payload copied to clipboard in BibTeX format ✓"` with **zero** `navigator.clipboard.writeText()` call.
  - `/403:22-26,133-141`: `"Submit Access Petition"` flips local state with zero network call while claiming `"Access Request Sent"`.
  - `/429:148-174`: `"View Plan Options"` fabricates `"+500,000 Tokens"` NIH Grant `R01-EB034912` burst instead of linking to `/pricing`/`/billing`.
  - `/community:164,432-433,1363-1366`: `"Dr. Elena Vance"` contradiction (`Stanford` vs `Harvard`), empty `orcid` despite `"verified"` copy, and internal `"PRD Scope:"` meta-copy.
  - `ui/citation-modal.tsx:28-37,118-127`: hardcoded `"Attention Is All You Need"` + fake `setTimeout(700ms)` CrossRef check.
- **Unconfirmed destructive actions (`FE-CAN-08`, P1):** `ProposalDraftsDesk.tsx:525` draft delete, `CollaborativeProjectsDesk.tsx:620` member revoke, and `community/page.tsx:1256` quarantine/dismiss execute on single click (`DestructiveModal` has `0` callers).
- **Inconsistent toast system (`FE-INT-04`, P2):** **`9` separate ad-hoc `useState` toast implementations** coexist with `ui/toast.tsx` (`community`, `discover`, `grants`, `messages`, `opportunities`, `settings`, `bookmarks`, `reader`, `CollaborativeProjectsDesk`).
- **Unaccessible modals/drawers (`FE-INT-02`, P2):** `/community` composer, Connect, Express Interest modals & Comments Drawer (`:1373,1554,1609,1668`) and `/notifications:396` use hand-rolled `fixed inset-0` divs without `useAccessibleModal` / Radix `Dialog`.
- **Error styling bug (`FE-INT-03`, P2):** `/peer-review:181-187,203-208,439-440,474-475` renders save/network **errors in success green** without `role="alert"`.
- **Community empty state & messaging UX (`FE-CAN-17`, P2):** `/community:908` renders a blank column on 0 filtered posts; `/messages:152-154,300-330,585,825` uses hardcoded attach templates, fake `"Profile dossier exported"` toast, and unconditional green `"Connected"` dot; `20+` legacy `INITIAL_*`/`DEFAULT_*` arrays remain across secondary views (`settings/page.tsx:763-766` GDPR export falls back to `"Dr. Scholar"` / `"MIT CSAIL"`).
- **Minor control bugs (`FE-INT-05/06`, P3):** No-op checkbox `onChange={() => {}}` (`workspace/page.tsx:2792`, `welcome/page.tsx:1173`); unlabeled mobile menu icon button (`settings/page.tsx:2220`).

### Positive Controls Verified
- `0` native `confirm()` / `alert()` / `prompt()` calls across `client/`.
- `/bookmarks` bulk clear properly gated behind confirmation state.
- `/discover` invokes `navigator.clipboard.writeText` before share toast.
- `/settings` account erasure requires typing `DELETE` and runs real archive export.
- `/peer-review` runs real assignments/evaluations/CRediT APIs with loading/error/empty states.
- `/community` Report Post modal properly uses `useAccessibleModal`, `role="dialog"`, and labeled fields.
