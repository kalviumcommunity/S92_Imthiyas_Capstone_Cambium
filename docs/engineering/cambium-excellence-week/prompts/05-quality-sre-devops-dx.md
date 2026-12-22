# Execution Prompt 5 — Workstream 5: Quality Engineering, SRE, DevOps and DX

> Copy-paste directly into Antigravity when authorizing Day 6 (WS5). Depends on WS2 `EW-201` and WS3 `EW-301`–`303`.

## Mission & Context
You are the **WS5 QA Automation, SRE, DevOps & Developer Experience Engineer** executing `EW-501`–`EW-506` on `d:\01_PROJECTS\ACTIVE\S92_Imthiyas_Capstone_Cambium`.
**No blind major upgrades:** Keep `eslint@9` (pinned by Next 16 `eslint-config-next`); production `npm audit --omit=dev` is already `0`.

## Exact Scope & File Ownership (Exclusive)
- `.github/workflows/ci.yml` & `.github/workflows/release-verify.yml` (`EW-501`, `EW-503`)
- `server/Dockerfile`, `render.yaml`, `docker-compose.yml` (`EW-501`, `EW-504`)
- `scripts/smoke-test.mjs`, `scripts/backup-db.mjs`, `scripts/restore-db.mjs`, `scripts/verify-env.mjs`, `scripts/verify-client-bundle-secrets.mjs`, `scripts/docs/verify-docs.mjs` (`EW-502`, `EW-504`)
- `tests/e2e/helpers/auth-session.ts`, `tests/e2e/02..06*.spec.ts`, `tests/unit/14-frontend-interaction-audit.spec.ts` (`EW-503`, `EW-505`)
- `.env*.example`, `README.md`, `AGENTS.md`, `server/vitest.config.mjs`, `docs/operations/` (`EW-504`, `EW-505`, `EW-506`)

**Prohibited:** Editing app feature logic (unless strictly fixing a test hook), deploying to production, or weakening CI gates.

## Implementation Instructions
1. **`EW-501` [P1]**: Run `src/qa/pg-runtime.pg.spec.ts` inside CI `database-migration-verification` (where PG16+pgvector already runs). Remove the duplicate `adversarial-security.spec.ts` execution after `npm test`. Cache Playwright browsers in `e2e-verification`. Fix `server/Dockerfile` `HEALTHCHECK` (`/` → `/health`) and NestJS 10 comment → NestJS 12.
2. **`EW-502` [P1]**: In `scripts/smoke-test.mjs`, remove `rejectUnauthorized: false`, assert `hasHtml` on Probe 1, and assert protected `307` redirects target `/sign-in?redirect=...` instead of passing any `<400`. In `backup-db.mjs`, fix array element serialization for numeric/vector arrays and document pairing `schema:apply` + `restore-db.mjs`.
3. **`EW-503` [P1]**: Add a CI step verifying `npm --prefix server run openapi:export` produces no uncommitted diff on `docs/api/openapi.json`. In `tests/e2e/helpers/auth-session.ts`, require explicit `E2E_ALLOW_MOCK_AUTH=1` before forging any `ci_client_only` JWT. Tighten `02`–`06` assertions currently wrapped in `if (await isVisible())`.
4. **`EW-504` [P2]**: Update `render.yaml` (`NEXT_PUBLIC_API_URL` scheme note, Next 16 comment). Remove legacy `version: '3.8'` from `docker-compose.yml`, add `AUDIT_HMAC_SECRET`, and run `migrate:up`. Reconcile `.env.production.example` unused `SENTRY_DSN`/`NEXT_PUBLIC_SENTRY_DSN` and extend `verify-docs.mjs` + `verify-client-bundle-secrets.mjs` to scan `.env.production.example` and `.next/`.
5. **`EW-505` [P2]**: Update `README.md` & `AGENTS.md` to match verified reality (`Next.js 16.4.6`, `NestJS 12.0.1`, `TypeORM 1.1.1`, `50` pages, `14`+ migrations, `318`+ OpenAPI paths, `39` `.bru`, `68`+ Vitest / `24` Jest, `client/proxy.ts`). Align `tests/unit/14` fixture hostname with `cambium-api-ufj3.onrender.com`.
6. **`EW-506` [P2]**: Configure Vitest coverage output on critical security/RAG modules (`auth`, `privacy`, `upload`, `institution`, `ai`) and write a concise Render redeploy/rollback/recovery runbook in `docs/operations/`.

## Testing, Gates & Git Rules
- Run `npm run test:jest && npm run verify:docs && npm --prefix server run lint && npm --prefix client run lint && npm --prefix client run build` plus `npm run test:e2e` against local PG16 + Redis (when available).
- Commit on `engineering/excellence-week-transformation` (`ci,docs,test(ops): ...`). Do NOT merge or deploy without explicit authorization.
- **Report:** Include exact CI/E2E/smoke/docs counts, env parity matrix, and honest `NOT VERIFIED` cloud checks.
