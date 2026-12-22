# Cambium Engineering Excellence Week — Programme Charter

**Programme Dates:** 21–27 December 2026  
**Baseline Commit:** `14ec559` (`main` — clean working tree; synced on `origin` and `personal`)  
**Programme Direction:** **A — Maximum Engineering Quality** + *Everything justified by the actual product and repository*  
**Cost Constraint:** ₹0 (free / self-hosted / existing infrastructure only; no new paid APIs, SaaS subscriptions, Kafka, Kubernetes, or microservices)  
**Target Execution Branch:** `engineering/excellence-week-transformation`

---

## 1. Mission
Transform Cambium Research from a feature-complete capstone codebase into a defensible, failure-resilient, thoroughly tested research operating system across five coordinated engineering workstreams—each operating as a specialist department with strict single-owner file boundaries and independent verification.

## 2. Strategic Basis (Post-`14ec559` Starting Point)
The previous Release Closure Sprint (`09d477e`–`14ec559`) already closed:
- Production billing mock escalation gate (`503` fail-closed without Stripe webhooks)
- `resetToken` `type: 'password_reset'` fail-closed JWT checks + `POST /api/v1/auth/revoke-sessions`
- Migration `013_release_closure_rls_fix.sql` (PascalCase `UserRole` RLS fix) and `014_user_orcid_id.sql`
- `run-migrations.js` drift reconciliation & deduplicated `start-prod.js` boot
- `DB_SSL_CA` / `DB_SSL_REJECT_UNAUTHORIZED` pinning in PG config & migration scripts
- Production `npm audit --omit=dev` → `0` vulnerabilities (`server` and `client`)
- `client/proxy.ts` migration (Next.js 16, zero build warnings)
- Profile `PUT /users/:id`, Settings erasure/notif/privacy/revoke-sessions, Audit `getAuditLogs()`, Billing mount/cancel, Community feed/comment wiring, `/community` landing link, `chatWithAssistant` `/v1`, native `confirm()` modal replacements

**This programme explicitly starts *beyond* `14ec559` so agents do not waste effort rediscovering closed defects.**

## 3. Programme-Wide Quality Gates
1. **Correctness:** Demonstrated via automated reproduction + regression tests, never assumed from compilation.
2. **Security:** Server-side authorization verified against tampered IDs, missing headers, expired memberships, and stale refresh tokens.
3. **Data Integrity:** Raw SQL matches live PG16 schemas; migrations run safely under concurrent replica startups (`pg_advisory_lock`); transactions never swallow errors (`25P02`).
4. **Reliability:** Retries use bounded exponential backoff + jitter; external calls enforce timeouts; dead-letter/stuck-job states are recoverable.
5. **Usability & Accessibility:** Critical workflows persist across reloads, surface honest error/empty states, and satisfy dialog/keyboard/heading semantics.
6. **AI Integrity:** Retrieval respects ACLs, eval covers real PG/pgvector where available, crawlers never mix synthetic fallback rows invisibly into production catalogs.
7. **Maintainability:** Minimal, cohesive diffs; single accountable owner per file.
8. **Release Integrity:** CI gates green, `openapi.json` synced, docs verified (`verify:docs`), rollback documented.

## 4. Prohibited Practices
1. **Agent theatre** (reports without bounded implementation outcomes during execution).
2. **Uncontrolled parallel editing** of shared files (`main.ts`, `app.module.ts`, `auth.service.ts`, `schema.sql`, `api.ts`).
3. **Architecture inflation** (Kafka, K8s, microservices, unrequested DB migrations).
4. **Fake completion** (marking `NOT VERIFIED` as `PASS`, swallowing errors, skipping failing tests).
5. **Unreviewed merging / unauthorized production deploys**.

## 5. Strict Planning Boundary
This document and all sibling files in `docs/engineering/cambium-excellence-week/` were created during the **planning-only phase**. **Zero application source code, database schemas, secrets, CI configs, or deployments have been modified.**
