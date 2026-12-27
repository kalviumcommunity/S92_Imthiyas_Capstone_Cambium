# Sprint 1 — Complete Content Inventory

> **Programme:** Cambium Research — Product Language, UX Writing, Content Design & Terminology Excellence  
> **Baseline Commit:** `0b2e135` · **Branch:** `engineering/cambium-product-content-excellence` · **Mode:** Read-only  
> **Status:** `VERIFIED` (Gate 1 signed off by `@content-s1-verifier` `#69`)

## 1. Source Layer Inventory

| Source Layer | Verified Count | Breakdown |
| :--- | :--- | :--- |
| **`client/app/**/page.tsx`** | **50 routes** (`43,089` lines) | **Public (7):** `/`, `/about`, `/careers`, `/contact`, `/pricing`, `/status`, `/welcome` · **Auth (7):** `/sign-in`, `/sign-up`, `/forgot-password`, `/reset-password`, `/verify-otp`, `/auth`, `/institution-sso` · **Protected (26):** `/agent-reader`, `/audit`, `/billing`, `/changelog`, `/community`, `/compliance`, `/dashboard`, `/data-management`, `/discover`, `/grants`, `/graph`, `/help`, `/intelligence`, `/lab`, `/messages`, `/notifications`, `/observability`, `/opportunities`, `/os`, `/peer-review`, `/portfolio`, `/profile`, `/publications`, `/settings`, `/workspace`, `/workspace/upload` · **Standalone App (2):** `/bookmarks`, `/reader` · **Legal (3):** `/privacy`, `/terms`, `/disclaimer` · **Error (5):** `/403`, `/404`, `/429`, `/error-500`, `/maintenance` |
| **`client/app/**/layout.tsx` & special files** | **49 layouts** + **44 specials** | `1` root + `2` group layouts (`(auth)`, `(protected)`) + `46` route layouts (the `3` legal routes export `metadata` from `page.tsx`, giving `50/50` route metadata parity). Specials: `33` `loading.tsx`, `3` `error.tsx`/`global-error.tsx`, `not-found.tsx`, `robots.ts`, `sitemap.ts`, `opengraph-image.tsx`, `favicon.ico`, `icon.png`, `icon.svg`, `apple-icon.png` |
| **`client/components/**/*.tsx`** | **96 components** | `ui` (`36`), root (`15`), `landing` (`11`), `auth` (`7`), `workspace` (`7`), `legal` (`5`), `ai` (`3`), `motion` (`3`), `intelligence` (`2`), `portfolio` (`2`), `billing` (`1`), `community` (`1`), `graph` (`1`), `opportunities` (`1`), `publications` (`1`) |
| **`client/lib/i18n/translations.ts`** | **6 locales × 71 keys** | `en=71`, `fr=71`, `de=71`, `es=71`, `zh=71`, `ja=71` (`0` missing, `0` extra, `0` duplicate keys). **Only `22/71` (`31%`) used; `49/71` (`69%`) unused.** Only `5` consumer files (`opportunities/page.tsx`, `GlobalSidebar.tsx`, `LanguageSelector.tsx`, `MobileNavigation.tsx`, `OfflineBanner.tsx`). |
| **`server/src/` user-facing copy** | **346 HTTP exceptions** + **4 email templates** | Exceptions across `22` modules (`auth:112`, `projects:46`, `institution:33`, `upload:24`, `community:17`, `sharing:12`, `assistant:11`, `bookmarks:11`, `connections:10`, `peer-review:9`, `chat:8`, `notifications:8`, `opportunities:6`, `users:6`, `contributions:4`, `analytics:3`, `network:3`, `relationships:3`, `billing:2`, `events:2`, `privacy:2`, `ai:1`). Email templates: `email.service.ts` (`sendWeeklyDeadlineDigest`, `sendGrantMatchAlert`), `auth.service.ts:1194` (OTP), `settings-security.controller.ts:342` (workspace invite). |

## 2. Largest Page Files (Blast-Radius Planning Note — `CNT-INV-05`)

Five routes represent **`33.1%`** of all `43,089` `page.tsx` lines:
1. `client/app/page.tsx` (`4,009` lines)
2. `client/app/(protected)/workspace/page.tsx` (`3,437` lines)
3. `client/app/(protected)/discover/page.tsx` (`2,373` lines)
4. `client/app/(protected)/settings/page.tsx` (`2,327` lines)
5. `client/app/(protected)/opportunities/page.tsx` (`2,135` lines)

## 3. Inventory Findings

- **`CNT-INV-01` (P2, `CONSOLIDATE`):** `client/lib/i18n/translations.ts:21-531` has `49/71` unused keys (`opp.type_*`, `opp.fit_score`, `opp.rolling`, `opp.days_left`, `opp.due_today`, `opp.passed`, `opp.bookmark`, `opp.bookmarked`, `opp.export_citation`, `opp.apply_portal`, all `15` `comp.*`, all `10` `lab.*`, all `6` `audit.*`, `common.online`, `common.virtualized`, `common.filter`, `common.close`) and bakes jargon (`"Knowledge Constellation"`, `"optimistically with zero latency"`, `"DOM Virtualization Active"`) across all 6 locales.
- **`CNT-INV-02` (P2, `REWRITE` + `CONSOLIDATE`):** `server/src/modules/email/email.service.ts:147,171` uses decorative crypto footer copy and ML jargon (`"hybrid vector matcher"`, `"taxonomy profiles"`); `settings-security.controller.ts:343-345` emits bare unbranded invite HTML missing expiry notice and safety footer. (`auth.service.ts:1194-1197` OTP email is clean.)
- **`CNT-INV-03` (P3, `REWRITE`):** `notifications.service.ts:199,228,264` mixes curly/straight apostrophes and `"scholar"`; `all-exceptions.filter.ts:38` leaks camelCase `requestId` into user fallback text.
- **`CNT-INV-04` (P2, `REWRITE`):** `pdf-ocr.service.ts:23` forwards raw `err.message`; `projects.service.ts:777`, `ai-model-registry.ts:165`, and `saml.service.ts:294` expose internal concurrency/token/crypto phrasing. Note: `SreErrorClassifier.recommendedAction` is server-logged only via `graceful-degradation.interceptor.ts:30-32`.

## 4. `NOT VERIFIED` Exclusions
- Exhaustive manual review of all `346` `server/src/` HTTP exception throws (key offenders spot-checked; full sweep scheduled in Sprint 3).
- Native linguistic review of `fr`/`de`/`es`/`zh`/`ja` keys in `client/lib/i18n/translations.ts`.
