# Release Readiness Checklist (Template — Pre-Execution)

> Status: **NOT STARTED** — populated on Day 7 (27 December 2026) after execution.

## Mandatory Release Gates
- [ ] **WS1 Security Gate:** `EW-101`–`EW-107` `VERIFIED`; zero open P0/P1 auth, privacy, PII, CSRF, or SAML defects.
- [ ] **WS2 Backend/DB Gate:** `EW-201`–`EW-206` `VERIFIED`; migration `015` verified idempotent on PG16 under advisory lock.
- [ ] **WS3 Frontend Gate:** `EW-301`–`EW-306` `VERIFIED`; `client` lint/build 0 errors/warnings; bookmarks/compliance/graph/agent-reader tested.
- [ ] **WS4 AI/Data Gate:** `EW-401`–`EW-405` `VERIFIED`; crawlers flag fallbacks; ACL retrieval verified on PG16; eval report separates unit vs PG metrics.
- [ ] **WS5 QA/Ops Gate:** `EW-501`–`EW-506` `VERIFIED`; CI PG16 gate green; OpenAPI drift clean; `verify:docs` green; `smoke-test.mjs` strict TLS + redirect pass.
- [ ] **Prod Audit:** `npm audit --omit=dev` reports `0` vulnerabilities in both `server` and `client`.
- [ ] **Owner Cloud Verification:** Render `cambium-api-ufj3` confirmed serving latest `main` SHA via `/health`; required env vars (`AUDIT_HMAC_SECRET`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, optional `REDIS_URL`/`DB_SSL_CA`) set.
- [ ] **Rollback Plan Verified:** Migration `015` is additive; rollback is reverting app deploy commit on Render/Vercel without destructive DDL.

## Merge & Deploy Rule
Merge PR on `engineering/excellence-week-transformation` **only** when required CI checks are green, diff is independently reviewed, and user authorizes merge/production deployment.
