# 06 — Cambium Research Verification Evidence Index

**Assessment Date:** `2026-12-30` · **Baseline Commit:** `44b9aa9`  
**Audit Method:** Read-only coordinator checks + 4 parallel specialist read-only audits (`Frontend & UX`, `Backend/Auth/Multi-Tenancy`, `Database/Security/Distributed`, `AI/Integrations/SRE/QA`).

---

## 1. Repository Areas Inspected

| Area | Scope Inspected |
| :--- | :--- |
| **Frontend (`client/`)** | All `285` `.ts/.tsx` files across `app/` (`50` `page.tsx`), `components/` (`99`), `lib/` (`45`), `proxy.ts`, `next.config.ts`, `tailwind.config.ts`, `package.json`. |
| **Backend (`server/src/`)** | `app.module.ts`, `main.ts`, `database.config.ts`, all `35` NestJS controllers (`32` in `modules/` + `app`, `outbox`, `telemetry`), all `5` guards, `rls-context.interceptor.ts`, `all-exceptions.filter.ts`, `audit`, `auth`, `saml`, `settings-security`, `institution` (4 services), `projects`, `upload`, `sharing`, `chat` (REST + WS), `ai`, `assistant`, `reader`, `email`, `ingestion`, `opportunities`, `community`, `connections`, `contributions`, `relationships`, `billing`, `analytics`, `telemetry`, `resilience`, `performance`, `network`, `privacy`. |
| **Database (`server/src/database/`)** | Migrations `001`–`022`, `51` registered TypeORM entities (`48` module + `3` shared), `run-migrations.js`, RLS policies. |
| **Infrastructure & CI** | `.github/workflows/{ci.yml,release-verify.yml,archive-expired-grants.yml}`, `render.yaml`, `docker-compose.yml`, `Dockerfile`, `nginx/conf.d/cambium.conf`, `scripts/{backup-db.mjs,restore-db.mjs,docs/verify-docs.mjs,verify-client-bundle-secrets.mjs}`, `.env*.example`. |
| **Tests & Docs** | `36` root Jest suites (`tests/unit/`), `79` backend Vitest specs (`server/src/`), `13` Playwright E2E specs (`tests/e2e/`), `docs/api/openapi.json` (`363` paths), `docs/README.md`, `docs/audit/KNOWN_LIMITATIONS.md`, `20` programme directories under `docs/engineering/`. |

---

## 2. Coordinator Spot-Checks & Direct File Verification

Direct file reads performed by the coordinator to confirm highest-severity claims:
- [`server/src/modules/auth/settings-security.controller.ts:305-335`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/server/src/modules/auth/settings-security.controller.ts#L305-L335) — Confirmed `createInvite` accepts arbitrary `dto.role` from `DEPARTMENT_HEAD` without ceiling check.
- [`server/src/modules/audit/audit.service.ts:50-98`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/server/src/modules/audit/audit.service.ts#L50-L98) — Confirmed zero `organizationId` filter in `getAuditLogs()`.
- [`client/app/(protected)/billing/page.tsx:155-190`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/client/app/(protected)/billing/page.tsx#L155-L190) — Confirmed unescaped `printWindow.document.write(...)` interpolation.
- [`server/src/config/database.config.ts:105-120`](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/server/src/config/database.config.ts#L105-L120) — Confirmed `rejectUnauthorized` defaults to `Boolean(sslCa)` (`false` without CA).

---

## 3. Executed Commands & Observed Results

| Command | Observed Output | Status |
| :--- | :--- | :---: |
| `GET https://cambium-api-ufj3.onrender.com/health` | `{"status":"ok","service":"Cambium Core Platform API","version":"2.0.0","gitSha":"fb0f0bce1a7f","uptime":212.63,"database":"connected","redis":"degraded","circuitBreakers":{},"environment":"production"}` | Verified Live |
| `GET https://cambium-research.vercel.app/` (earlier session verification) | HTTP `200`, updated `44b9aa9` copy & cookie-free screenshots verified | Verified Live |
| `npm run test:jest -- --silent` (on `44b9aa9`) | `36/36 suites, 197/197 tests passed` | Passed |
| `node scripts/docs/verify-docs.mjs` | `{"checkedFilesCount":42,"ok":true,"errors":[]}` | Passed |
| `node scripts/verify-client-bundle-secrets.mjs` | `PASSED (0 leaks)` | Passed |
| `npm --prefix server run test` (Vitest) | `78 passed \| 1 skipped (79)` files, `429 passed \| 2 skipped (431)` tests (`218.39s`; `pg-runtime.pg.spec.ts` skipped without local PG URL, 1 skip in `ws4-ai-data-intelligence.spec.ts`) | Passed (`exit 0`) |
| `npm --prefix server run lint` (`tsc --noEmit`) | Zero TypeScript errors (note: typecheck only, no ESLint configured) | Passed (`exit 0`) |
| `npm --prefix client run lint` (`eslint app components lib`) | `0 errors, 5 warnings` (`community`, `discover`, `opportunities`, `user-avatar`, `ProposalDraftsDesk`) | Passed (`exit 0`) |

---

## 4. Unavailable Evidence & Unverified Claims

- **Production database runtime state:** Direct access to live PostgreSQL role privileges (`SUPERUSER`/`BYPASSRLS`), applied migration checksums, actual row counts, query plans (`EXPLAIN ANALYZE`), and live RLS enforcement were **not accessible** during this read-only audit.
- **Production environment variables:** Actual Render/Vercel secret values (`ENABLE_RLS_INTERCEPTOR`, `DB_SSL_REJECT_UNAUTHORIZED`, `REDIS_TLS_REJECT_UNAUTHORIZED`, `TOTP_ENCRYPTION_KEY`, `AI_DAILY_COST_CAP_USD`, `CAMBIUM_ADMIN_TOKEN`, `GEMINI_API_KEY`, `RESEND_API_KEY`) cannot be confirmed without host dashboard access.
- **Live load / latency / Core Web Vitals / error rates:** No production APM/Sentry/OTel/RUM dashboard exists; zero fabricated throughput, latency, uptime, or test-coverage percentages are reported.
- **Live authenticated multi-tenant exploit test:** Findings were identified statically via code inspection and policy tracing; **no destructive or unauthorized requests were executed against production.**
- **Europe PMC integration:** Claimed in landing/README copy, **no implementation found** in `server/src/` or `client/`.
- **`notifications.service.ts:241,268` QueryBuilder column-casing defect:** Identified statically; requires live PG16 execution to confirm whether TypeORM translates `userId`/`isRead` or throws `column "userid" does not exist`.
- **Full `client` dark-mode parity scan:** Only `notifications/page.tsx:198` is directly confirmed; additional single-line grep hits in `community`/`dashboard`/`graph`/`discover`/`os`/`lab` require live DOM/visual verification.

---

## 5. Known Limitations of This Assessment

1. Strictly read-only — no fixes applied, no commits/pushes made, no production config altered.
2. Pre-existing uncommitted local changes (`README.md`, `docs/assets/readme/`, `client/app/(protected)/opportunities/page.tsx`, `client/lib/hooks/use-current-time.ts`, `tests/unit/36-live-calendar-and-dates.spec.ts`) were left untouched.
3. All live Vitest and lint checks (`task-35134`) completed cleanly and are recorded above (`78 passed | 1 skipped` Vitest files, `0` server TS errors, `0` client ESLint errors / `5` warnings).

---

## 6. P0 Security Slice 1 Remediation Verification (`2026-12-30`, Uncommitted)

- **Targeted Vitest Security Suite (12 files):** `85/85` tests passed (`slice1-security-boundary.spec.ts`: `18/18` including adversarial fixes `B1`–`B7`, plus 11 existing auth/audit/institution suites: `67/67`).
- **Server Lint (`tsc --noEmit`) & Build (`tsc`):** `EXIT=0` (0 errors).
- **Root Jest (`npm run test:jest -- --silent`):** `36/36 suites, 197/197 tests passed`.
- **Independent Adversarial Review:** Fresh read-only reviewer audited the Slice 1 diff and identified 7 blocking edge cases (`B1`–`B7`), all 7 of which were fixed and covered by negative regression tests.
- **Still unverified in this slice:** Live PostgreSQL 16 2-tenant HTTP E2E runs (`pg-runtime.pg.spec.ts` remains skipped locally without a live PG URL); RLS (`mig 020` recursion) remains intentionally inactive pending Slice 5 / `data-trust` non-superuser migration.
