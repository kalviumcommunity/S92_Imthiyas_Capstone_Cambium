# Sprint 2 — Content Implementation Plan (Sprint 3 Execution Blueprint)

> **Owner:** `@metadata-claims-owner` · **Status:** `SPRINT 2 SPEC` (Docs only — zero source edits)  
> **Target Branch:** `engineering/cambium-product-content-excellence` · **Hard Rule:** **Never touch port `3000`** (use **`PORT=3100`** for any local Next.js verification server). Zero `package.json`/lockfile edits unless explicitly approved.

---

## 1. Strictly Disjoint Sprint 3 File Ownership Map

> **Zero-Overlap Invariant:** No file appears in more than one writer's scope. `layout.tsx` files belong **exclusively** to `i18n-server-metadata`; `page.tsx` files (except the metadata export block inside the 3 legal `page.tsx` files) belong **exclusively** to the page owner.

| Agent | Exclusive Write Ownership | Explicit Exclusions | Primary Defect IDs |
| :--- | :--- | :--- | :--- |
| **`public-auth-copy`** | `client/app/page.tsx` · `client/app/{about,careers,contact,pricing,status,welcome,auth,institution-sso,bookmarks,reader,403,404,429,error-500,maintenance}/page.tsx` · `client/app/(auth)/{sign-in,sign-up,forgot-password,reset-password,verify-otp}/page.tsx` · `client/app/{error.tsx,global-error.tsx,not-found.tsx}` · `client/components/landing/**` *(incl. delete `EcosystemGraph.tsx`)* · `client/components/auth/**` · `client/components/{Footer.tsx,CambiumLogo.tsx,OpportunityCard.tsx,CreateOpportunityModal.tsx,CookieConsent.tsx,PublicHeader.tsx,Navbar.tsx}` · `client/components/legal/DisclaimerContent.tsx` *(gated on legal/owner input!)* | Zero `layout.tsx`, zero `(protected)/*`, zero `privacy/terms/disclaimer/page.tsx`, zero `server/`, zero `translations.ts`, **never alter `"Your research world, connected."`** | `CNT-CAN-01c`, `03` (`pricing`), `07` *(gated)*, `08b`, `09` (`pricing`), `13` (`page`, `status`), `14` (`PlatformCollageSection`), `17`, `18` (`welcome`), `20`, `21` (`OpportunityCard`), `24` (landing/nav/footer), `25` (`CambiumLogo`, `maintenance`), `26` (`DisclaimerContent`, gated), `CNT-CLM-10` |
| **`app-ux-copy`** | `client/app/(protected)/**/page.tsx` *(all 26 protected pages, incl. delete `_unusedOld()` in `portfolio/page.tsx:456`)* · `client/components/{workspace,ai,ui,portfolio,billing,community,graph,opportunities,publications,intelligence,motion}/**` · `client/components/{CitationExportModal.tsx,GlobalSidebar.tsx,LanguageSelector.tsx,MobileNavigation.tsx,OfflineBanner.tsx,OfflineSyncBanner.tsx,ProtectedGlobalOverlays.tsx,WebVitalsReporter.tsx}` · `client/lib/{orcid-api.ts,citation.ts,offline-store.ts,scholar-export.ts}` | Zero `layout.tsx`, zero public/auth/error/legal `page.tsx`, zero `server/`, zero `translations.ts` | `CNT-CAN-01b`, `03` (`compliance`), `04`, `05`, `05b`, `06`, `09` (`compliance`), `10`, `11`, `12`, `13` (`dashboard`, `graph`), `14` (`GlobalRagAssistant`, `settings`), `18` (`command-palette` + protected), `19` (`graph`), `21` (`command-palette`, `opportunities`), `22` (`messages`, `audit`), `23` (`GlobalRagAssistant`), `24` (`lab`), `26` (`command-palette`), `CNT-CLM-06` pt 1, `CNT-CLM-07` |
| **`i18n-server-metadata`** | `client/app/layout.tsx` · `client/app/opengraph-image.tsx` · `client/app/sitemap.ts` *(verify unchanged)* · `client/app/robots.ts` *(verify unchanged)* · `client/app/**/layout.tsx` *(all 48 non-root layouts)* · `client/app/{privacy,terms,disclaimer}/page.tsx` *(metadata export lines 1-14 ONLY)* · `client/public/manifest.json` · `client/lib/i18n/translations.ts` · `server/src/**` · `docs/content/content-quality-standard.md` | Zero `page.tsx` body JSX, zero `client/components/**` | `CNT-CAN-01` (server), `02`, `08` (server), `15`, `16`, `19` (`upload/layout`, `translations.ts`), `22` (`pdf-ocr.service.ts`), `23` (layouts), `25` (`all-exceptions.filter.ts`), `CNT-INV-02a..d`, `03`, `04` |
| **`content-qa-engineer`** | `tests/unit/**` · `tests/e2e/**` *(adds/updates assertions for content blocklist, metadata/robots parity, email snapshots, a11y labels)* | Zero edits to `client/` or `server/` source files | Automated regression gates for `CNT-CAN-01..26` |
| **`content-s3-verifier`** | **READ-ONLY** across entire repository *(may write Gate 3 report under `docs/engineering/content-excellence/sprint-3/` only)* | Zero source edits, zero commits, never touch port `3000` | Independent Gate 3 sign-off |

---

## 2. Execution Order & Dependencies

1. **Wave 1 — P0 Trust, Safety & Integrity (`CNT-CAN-01`–`CNT-CAN-07`)**
   - `i18n-server-metadata`: Fix `audit.service.ts` (remove prod fallback, align compliance/CA/hash-chain labels) + `messages/layout.tsx` (remove E2EE claim).
   - `app-ux-copy`: Fix `/audit`, `/compliance`, `/billing`, `/agent-reader`, `AiAutocompleteCopilotStudio.tsx`, `ai-progress-modal.tsx`, `/help`.
   - `public-auth-copy`: Fix `pricing/page.tsx:87,90`.
   - **Legal Gate (`CNT-CAN-07`):** Leave `DisclaimerContent.tsx:18,187` untouched until owner/legal provides monitored contact email & approves phrasing.
2. **Wave 2 — P1 Credibility, SEO & Accessibility (`CNT-CAN-08`–`CNT-CAN-18`)**
   - `i18n-server-metadata`: Fix `contributions.service.ts` COPE label, `opengraph-image.tsx`, all `11` root + `verify-otp` + `12` `(protected)` layouts (`robots` + remove `23` non-`/` canonicals), and `CNT-SEO-03/04` descriptions.
   - `app-ux-copy`: Fix `/lab`, `/workspace/upload`, `orcid-api.ts`, `/portfolio:1210`, `/profile:1303,1315`, `/dashboard`, `/graph`, `GlobalRagAssistant.tsx`, `/settings:343`, `command-palette.tsx:718-739`, `ProjectDigitalTwinOverview.tsx`.
   - `public-auth-copy`: Fix `PlatformCollageSection.tsx`, `pricing/page.tsx:77,86`, `page.tsx:546-567,621,1856,2035,2568`, `status/page.tsx:79`, `welcome/page.tsx:528-531`.
3. **Wave 3 — P2–P4 Polish, i18n, Emails & Dead Code (`CNT-CAN-19`–`CNT-CAN-26`)**
   - `i18n-server-metadata`: Update `manifest.json` + PNG icons, `translations.ts` (prune/fix deprecated `en` keys; flag changed non-English keys for native review), 4 email templates (`email.service.ts`, `auth.service.ts`, `settings-security.controller.ts`), `all-exceptions.filter.ts`, `pdf-ocr.service.ts`, `notifications.service.ts`, spot-check remaining `server/src/` HTTP exceptions, sync `docs/content/content-quality-standard.md`.
   - `public-auth-copy`: **Delete** `client/components/landing/EcosystemGraph.tsx`; fix `page.tsx` tropes/raw route CTAs/em dashes (`"Your research world, connected."` untouched), `OpportunityCard.tsx`, `LandingMegaNav.tsx`, `Footer.tsx`, `CambiumLogo.tsx`, `maintenance/page.tsx`.
   - `app-ux-copy`: **Delete** `_unusedOld()` in `portfolio/page.tsx:456`; fix `command-palette.tsx:93` (`calender` typo), `opportunities/page.tsx:1239` dead `Manage` CTA, `messages/page.tsx:321`, `audit/page.tsx:145`, `lab/page.tsx:296`, remaining icon-only `aria-label`s.
4. **Wave 4 — QA Tests & Independent Gate 3 Verification**
   - `content-qa-engineer`: Run/add automated blocklist grep + metadata/robots test + email template tests.
   - `content-s3-verifier`: Execute Section 3 verification suite, confirm `git diff` respects zero-overlap ownership, verify live `PORT=3100` responses, issue Gate 3 sign-off.

---

## 3. Exact Verification Commands (Sprint 3 Gate 3)

```powershell
# 1. TypeScript type-check (zero errors)
npx tsc -p client/tsconfig.json --noEmit
npm --prefix server run build

# 2. Linting (zero warnings/errors on touched files)
npm --prefix client run lint
npm --prefix server run lint

# 3. Production build & unit tests
npm --prefix client run build
npm run test:jest -- --silent
npm --prefix server run test

# 4. Docs verification
node scripts/docs/verify-docs.mjs

# 5. Prohibited-claims quick grep gate (expect 0 unexpected hits outside docs/tests)
Select-String -Path (Get-ChildItem client/app,client/components,client/lib,server/src -Recurse -Include *.ts,*.tsx) `
  -Pattern 'end-to-end encrypted|Merkle Root|Air-Gap Checksum|Cryptographic COPE receipt|99\.9% Uptime SLA|VERIFIED BY LLM AUTOCOMPLETE|1536d Cosine|Sub-20ms LLM|57 ENTERPRISE ROUTES|calender|authoritative authorities|\[Support or research-data contact email\]'

# 6. Live single-URL indexing & metadata check on PORT=3100 (NEVER 3000!)
$env:PORT = "3100"
$proc = Start-Process -FilePath "node" -ArgumentList "client/scripts/start-standalone.mjs" -PassThru -WindowStyle Hidden
try {
  Start-Sleep -Seconds 4
  (Invoke-WebRequest -Uri "http://localhost:3100/" -UseBasicParsing).Headers["X-Robots-Tag"]         # expect: index, follow (prod) / noindex, nofollow (preview)
  (Invoke-WebRequest -Uri "http://localhost:3100/pricing" -UseBasicParsing).Headers["X-Robots-Tag"]  # expect: noindex, follow
  (Invoke-WebRequest -Uri "http://localhost:3100/sitemap.xml" -UseBasicParsing).Content              # expect: ONLY '/'
  (Invoke-WebRequest -Uri "http://localhost:3100/pricing" -UseBasicParsing).Content | Select-String 'name="robots"|rel="canonical"'
  (Invoke-WebRequest -Uri "http://localhost:3100/manifest.json" -UseBasicParsing).Content
  # Run Playwright/Axe smoke suite against PORT=3100 here (if configured with BASE_URL)
} finally {
  if ($proc -and !$proc.HasExited) { Stop-Process -Id $proc.Id -Force }
}
```

---

## 4. Known Deferred / `NOT VERIFIED` Gate Items

- **Legal counsel approval** for `DisclaimerContent.tsx:18,187`, GDPR Article references (`settings/page.tsx:741,804,821`, `scholar-export.ts:62`), `PrivacyContent.tsx`, `TermsContent.tsx`.
- **Native linguistic review** for updated `fr`/`de`/`es`/`zh`/`ja` strings in `client/lib/i18n/translations.ts`.
- **Public HTTP resolution** of `sameAs` GitHub URL in `client/app/layout.tsx:131`.
- **Authenticated runtime screenshots & NVDA/VoiceOver screen-reader verification** on protected routes.
- **Full manual audit** of all `346` `server/src/` HTTP exception strings (spot-check in Wave 3; complete sweep tracked as follow-up).
