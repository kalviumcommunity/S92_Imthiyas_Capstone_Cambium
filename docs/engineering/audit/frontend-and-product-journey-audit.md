# Cambium Research — Frontend Engineering, Complete Controls & User Journey Audit

> **Audit Mode:** Plan-Only. Based on complete inspection of `client/package.json`, `next.config.ts`, `middleware.ts`, `layout.tsx`, all `50` `page.tsx` routes, `client/components/**`, and `client/lib/**`.

---

## 1. Next.js 16 Route Inventory, Boundaries & Gating Alignment

- **Stack Baseline (`client/package.json`)**: `next: ^16.4.6`, `react: ^19.0.0`, `react-dom: ^19.0.0`, `@tanstack/react-query: ^5.67.2`, `zustand: ^5.0.3`, `zod: ^4.6.7`, `react-hook-form: ^7.54.2`, `framer-motion: ^13.2.0`, `gsap: ^3.15.1`, `socket.io-client: ^4.8.4`.
- **Rendering Boundary (`47 / 50` Client Pages)**: Only `disclaimer/page.tsx`, `privacy/page.tsx`, and `terms/page.tsx` (20 lines each) are React Server Components. Every landing, auth, and protected route uses `"use client"`.

### Route Gating & Structure Mismatches

| Boundary Issue | Exact Files | Impact & Evidence |
| :--- | :--- | :--- |
| **Routes inside `(protected)` missing from `middleware.ts`** | `client/middleware.ts:8-33`, `client/app/(protected)/{observability,changelog,help}/page.tsx` | Edge middleware allows unauthenticated SSR HTML hydration for `/observability`, `/changelog`, and `/help` before `AuthGuard` redirects on client. |
| **Routes in `middleware.ts` outside `(protected)` layout** | `client/middleware.ts:11,17`, `client/app/{bookmarks,reader}/page.tsx` | `/bookmarks` (484 lines) and `/reader` (1417 lines) lack `AuthGuard`, `GlobalSidebar`, `MobileNavigation`, and `ProtectedGlobalOverlays`. |
| **Ungated authenticated mutator (`/welcome`)** | `client/app/welcome/page.tsx` (1,745 lines) | Omitted from both `middleware.ts` and `(protected)/layout.tsx`; attempts `PUT /api/v1/users/${user.id}` without client route protection. |
| **Mobile Navigation RBAC Bypass** | `client/components/MobileNavigation.tsx` vs `client/components/GlobalSidebar.tsx` | `GlobalSidebar` filters items with `filterNavItemsByRole()` (`client/lib/rbac.ts`), while `MobileNavigation` renders all `NAV_ITEMS` (exposing `/audit`, `/observability`, `/compliance`, `/grants`, `/peer-review`) and hardcodes a static unread notification dot. |
| **Error Boundaries Skip Telemetry** | `client/app/error.tsx`, `client/app/(protected)/error.tsx` | Log via `console.error(...)` only; never call `reportClientError` (`client/lib/api.ts:1363`). |
| **Redundant / Orphaned Routes & Stubs** | `client/app/auth/page.tsx`, `client/app/404/page.tsx`, `client/app/error-500/page.tsx`, `client/app/{dashboard,changelog}/loading.tsx` | `/auth` is a legacy redirect stub still linked in unused `BottomCta.tsx:43`; `app/dashboard/loading.tsx` duplicates `(protected)/dashboard/loading.tsx`; `app/changelog/loading.tsx` has no sibling `page.tsx`. |

---

## 2. End-to-End User Journey & Page-Level Completeness Matrix

| Journey / Route | Lines | Status | What Actually Works (Backend) | What Is Mocked / Local-Only / Broken |
| :--- | :---: | :--- | :--- | :--- |
| **Landing (`/`)** | 4,169 | **VERIFIED** (with unused dupe files) | Mega-nav (`LandingMegaNav`), `HeroSmartSearch`, `CountUpMetric`, `ResearchPrincipleSection`, 3-layer footer. | `10` dead components in `client/components/landing/` (`HeroSection`, `LandingNav`, `FeaturesSection1-3`, `FeatureZigZag`, `ProblemSolutionSection`, `LifecycleStepper`, `TargetAudienceSection`, `BottomCta`) have **0 imports**. |
| **Auth (`/sign-in`, `/sign-up`, `/forgot-password`, `/verify-otp`, `/reset-password`)** | 142–449 | **PARTIALLY VERIFIED** | `/auth/login`, `/register`, `/google`, `/github`, `/forgot-password`, `/verify-otp`, `/reset-password`. | `/sign-up` lacks `fullName` & `institution` fields (`fullName: normalizedUsername`); `reset-password/page.tsx:22` shows `"Password reset complete"` immediately if `?token=` is missing; `OrcidLoginModal` includes `PRESET_SCHOLARS` fallback; unused `client/lib/schemas/auth.ts`. |
| **Institutional SSO (`/institution-sso`)** | 380 | **MOCKED** | Calls `/auth/saml/mock-idp` when `NEXT_PUBLIC_ENABLE_MOCK_SAML` enabled. | No live university IdP login button outside mock SAML flow; SAML ACS creates ephemeral `usr-sso` token. |
| **Onboarding (`/welcome`)** | 1,745 | **PARTIALLY VERIFIED** | Persists user profile update via `PUT /api/v1/users/${user.id}`. | No `AuthGuard` wrapper; writes local flags (`cambium_onboarding_completed`). |
| **Dashboard (`/(protected)/dashboard`)** | 827 | **HARDCODED / PARTIAL** | Reads auth user & basic stats where loaded. | Static `ATTENTION_CARDS`, `FOR_YOU_ITEMS`, `RESEARCHERS`, `"Imthiyas"` fallback; **3 dead buttons** (Comment `L351`, Repost `L359`, `+ Connect` `L784`). |
| **Opportunities (`/(protected)/opportunities`)** | 2,022 | **HARDCODED / BROKEN** | Fetches `serverOpps` via raw `fetch` (`L1308`). | **`serverOpps` and `isServerLoading` are completely unused!** UI renders hardcoded `STRONG_MATCHES` / `EXPLORE_OPPS`; `handleSave` (`L1406`) writes only to `localStorage`; `handleTrack` (`L1446`) is local state only. |
| **Discover (`/(protected)/discover`)** | 2,282 | **PARTIALLY VERIFIED** | Live OpenAlex/Crossref/arXiv/DOAJ/Wikipedia search (`scholarly-api.ts`). | `handleSave` (`localStorage`-only) and `handleFollow` (React state only) do not persist to `/bookmarks` or `/connections`. |
| **Bookmarks (`/bookmarks`)** | 484 | **LOCAL-ONLY / BROKEN** | Imports `removeBookmark` (unused). | Mutates `localStorage` only; renders broken `https://${b.url}` href (`L431`) when `b.url` starts with `/`; uses `window.confirm` (`L155`). |
| **Intelligence (`/(protected)/intelligence`)** | 1,083 | **MOCKED** | None (UI only). | `handleSubmit` (`L726-734`) runs `setTimeout(2800)` + static `ANSWER_GAPS`, `SOURCES_LIST` (`Imthiyas et al.`), and static `ClaimEvidenceGraphStudio`. |
| **Global RAG (`GlobalRagAssistant.tsx`)** | 400+ | **MOCKED** | None (client-only). | Queries local 11-chunk `SCHOLARLY_CORPUS` (`client/lib/ai/rag-engine.ts:331-398`); renders raw markdown & `$...$` LaTeX as plain text. |
| **Agent Reader (`/(protected)/agent-reader`)** | 793 | **PARTIALLY VERIFIED / FAILING** | Calls `chatWithAssistant` and `uploadArtifact`. | Hardcodes non-UUID `opportunityId: "cell-systems-2025-0914"` (fails server `@IsUUID()` -> silently falls back to local `rag-engine`); `handleManuscriptUpload` lacks `catch`. |
| **Static Reader (`/reader`)** | 1,417 | **MOCKED** | None. | Overlapping legacy viewer outside `(protected)`. |
| **Workspace (`/(protected)/workspace`)** | 3,451 | **PARTIALLY VERIFIED** | `uploadArtifact`, project CRUD/comments/DOI linking in sub-desks. | Notebook sections & `triggerSave` (`L1806-1811`) fake save via `setTimeout` + `localStorage`; `ProjectDigitalTwinOverview` is local-only; `ProposalDraftsDesk` swallows `updateProposal` errors (hiding `409` conflicts). |
| **Workspace Upload (`/(protected)/workspace/upload`)** | 690 | **PARTIALLY VERIFIED** | `POST /api/upload`, `extractArtifactTables`. | Seeds `SEED_ARTIFACTS` and never fetches `GET /api/upload`; uses `window.confirm` (`L197`). |
| **Community (`/(protected)/community`)** | 1,506 | **PARTIALLY VERIFIED** | `POST /api/v1/community/posts`. | Never fetches `GET /community/feed`; renders `INITIAL_ACADEMIC_POSTS` + `localStorage`; comments, likes, follows, reviews stay local. |
| **Messages (`/(protected)/messages`)** | 760 | **MOCKED / PARTIAL** | Emits Socket.IO messages on `dm:*`. | Uses `INITIAL_SCHOLARS` & `INITIAL_MESSAGES`; never loads persistent threads or `connections`; `MoreVertical` (`L490`) emits fake `"Profile dossier exported"` toast. |
| **Grants (`/(protected)/grants`)** | 674 | **PARTIALLY VERIFIED** | Funding accounts & expenses APIs. | Hardcoded KPIs, `"16 / 28"` milestones, `ACTIVE_GRANTS`, scorecard (`1.4/1.1/1.8`); Tab 2 CFPs saved to `localStorage`; missing submit guard on `handleCommitExpense`, swallowed errors on approve/reject. |
| **Compliance (`/(protected)/compliance`)** | 489 | **PARTIALLY VERIFIED** | Fetches/creates/reviews `compliance/protocols`. | Falls back to `INITIAL_COMPLIANCE_PROTOCOLS`; Tab 2 (`icf-diff`), Tab 3 (`reliance`), and `handleSubmitAmendment` are static; errors swallowed (`catch {}`). |
| **Audit (`/(protected)/audit`)** | 561 | **PARTIALLY VERIFIED** | `verifyAuditLedger`, `exportSignedLedgerProof`. | Never fetches `getAuditLogs()`; displays hardcoded 5-row `AUDIT_LOGS` / synthetic `10k` generator + static `ROLES_RBAC`. |
| **Peer Review (`/(protected)/peer-review`)** | 365 | **MOCKED** | None. | Hardcoded `CO_AUTHORS`, local CRediT matrix, **2 dead buttons** (`Submit Encrypted Evaluation` `L230`, `Initiate Formal Ethics Inquiry` `L355`). |
| **Data Management (`/(protected)/data-management`)** | 490 | **MOCKED** | None. | Hardcoded `REGISTERED_DATASETS` + `localStorage`; count `{REGISTERED_DATASETS.length}` ignores edits; hardcoded `"Imthiyas"` JSON-LD. |
| **Lab (`/(protected)/lab`)** | 712 | **PARTIALLY VERIFIED** | `getInstitutionOverview`, `exportInstitutionReport`. | Hardcoded `CAMPUS_DEPARTMENTS`, `LAB_MEMBERS` + `localStorage`, SLURM queues; swallows export errors. |
| **Portfolio & Profile (`/(protected)/{portfolio,profile}`)** | 1,259 / 1,464 | **PARTIALLY VERIFIED** | `getContributionSummary`, `PUT /api/v1/users/:id`. | Hardcoded `"Imthiyas, Ph.D."`, `420+` citations, `h-index 11`, pinned artifacts; dead `href="#"` social links & `q.links` buttons in Portfolio; random non-ISO-checksum ORCID generator in Profile. |
| **Billing (`/(protected)/billing`) & `useSubscriptionStore`** | 838 | **MOCKED / PARTIAL** | `PaymentCheckoutModal` posts `/billing/subscribe` with dummy defaults. | `billing/page.tsx` never reads `/billing/subscription`, `/billing/invoices`, or `/billing/cancel`; defaults to `"pro"` at `"Stanford"` in `localStorage`; uses unsafe `document.write` for invoice print. |
| **Settings (`/(protected)/settings`)** | 2,027 | **PARTIALLY VERIFIED** | `AccountSection` (`PUT /users/:id`) & `changePassword`. | `PrivacySection` never calls `privacy` APIs (purge clears 3 `localStorage` keys only); 2FA, session revocation, API keys, notifications, and audit rollback are local-only; **2 dead buttons** in `IdentitySection` (`L471`, `L514`). |
| **Help, Contact, Status, 403, 429** | 153–541 | **MOCKED** | None (`/status` never checks `/health`). | Help support form (`setTimeout(2500)`), Contact (`700ms` `localStorage`), Status (hardcoded `1420` / `84200`), `403` Access Petition & `429` Burst Quota buttons flip local state only while claiming audit logging. |

---

## 3. API Contract, Session Storage & Tenant Cache Leakage

1. **Silent Mock Masking (`client/lib/api.ts:736-797`, `useAiAutocomplete.ts`)**: `getContributionSummary` catches network/HTTP errors and returns fabricated `{ totalContributions: 6, totalCitations: 420, hIndex: 11 }`. `useAiAutocomplete` uses raw `fetch` (skipping `apiFetch` auth refresh) and falls back to synthetic completions.
2. **Stale Environment Capture (`client/lib/api.ts:9`, `useRealtimeEvents.ts:63`)**: Module-scope `API_BASE = resolveApiBase()` freezes URL resolution during SSR if `window` is undefined.
3. **Missing `Idempotency-Key` on Mutations**: `PaymentCheckoutModal` (`/billing/subscribe`), `createOpportunity`, `toggleBookmark`, `requestPasswordResetOtp`, `verifyPasswordResetOtp`, `completePasswordReset`, `changePassword`, `uploadArtifact`, `createManualContribution`, `linkWorkspaceDoi`, `reviewComplianceProtocol`, `completeMilestone`, `updateProposal`, `recordPrivacyConsent`, `executeAccountErasure`, `submitPrivacyRequest`, `POST /community/posts`, `PUT /users/:id`.
4. **Auth Storage & Account-Switch Contamination**:
   - `useAuthStore.ts` duplicates bearer JWTs into `localStorage` (`cambium_token`, `cambium_access_token`) and non-`HttpOnly` `document.cookie` (`cambium_token`) alongside `HttpOnly` backend cookies.
   - `useAuthStore.setAuth()` does not purge React Query cache (`clearFrontendQueryCache`).
   - `useAuthStore.logout()` (`clearClientSessionStorage`) removes only **6** auth keys—leaving **30+ user/workspace `localStorage` keys** behind—and never resets `useSubscriptionStore` or disconnects `globalSocket` (`client/lib/hooks/useSocket.ts`), leaking WebSocket & UI state across users on shared browsers.

---

## 4. Frontend Performance, Architecture, Responsiveness & Accessibility

- **Monolithic Code Concentration**: **22 files exceed 800 lines** (`page.tsx` at 4,169 lines; `workspace/page.tsx` at 3,451; `discover/page.tsx` at 2,282; `settings/page.tsx` at 2,027; `opportunities/page.tsx` at 2,022).
- **Minimal Code Splitting & Unoptimized Assets**: `next/dynamic` is used in only 3 files; heavy workspace/graph/intelligence routes load synchronously; both `framer-motion` (`^13.2.0`) and `gsap` (`^3.15.1`) are shipped; `next/image` is used **0 times** (`26` raw `<img>` tags, `images.unoptimized: true`).
- **Mobile & Viewport Overflow Defects**:
  - `(protected)/layout.tsx` sets `h-screen w-screen overflow-hidden`, while 9 child pages nest redundant `h-screen` / `min-h-screen`.
  - `billing/page.tsx:681,698` renders unwrapped `grid-cols-[1fr_120px_1fr_100px_90px]` (`410px+` fixed columns overflowing `320–430px` screens).
  - `messages/page.tsx` lacks a mobile stacked/drawer toggle for the `w-80` thread list.
  - `workspace/page.tsx:1816` hardcodes `padding: "40px 40px 80px"`.
- **Accessibility & Content Hygiene**:
  - `client/app/error.tsx` and `client/app/not-found.tsx` run continuous canvas `requestAnimationFrame` loops (`NetworkBackground`) ignoring `prefers-reduced-motion`.
  - `GlobalSidebar.tsx:463` performs direct `parentElement.innerText` DOM mutation inside an `<img>` `onError` handler.
  - Extensive `AGENTS.md` §8 violations (hardcoded `"Imthiyas"`, `"Stanford"`, `"MIT"`, `"NIH-R01-HG012345"`, `"Join thousands of scholars"`) remain inside protected dashboards and unused landing components.
