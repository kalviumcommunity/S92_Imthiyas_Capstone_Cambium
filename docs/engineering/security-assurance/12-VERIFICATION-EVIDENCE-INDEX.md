# 12 — Verification Evidence Index

**Document ID:** `CAMBIUM-SEC-ASSURANCE-12`  
**Baseline:** `origin/main` `aae8397` + local P2 Programme 005 changes (uncommitted)

## 1. Automated Verification Recorded

| Check | Command | Result |
| :--- | :--- | :--- |
| **Server TypeScript Build** | `npm --prefix server run build` | Executed & re-verified after final test edit (`EXIT=0` logged in task output). |
| **P2-005 Assurance Suite** | `src/security/p2-prog005-assurance.spec.ts` | Covers prompt escaping (chunks/query/autocomplete), citation stripping, tool allowlist & budget 4, output sanitization, embedding PII redaction, fail-closed missing authZ DI, auth/assistant `@RateLimit`, `PENDING_DELETE` filtering, Cloudflare prod fail-closed, Google `email_verified === true`. |
| **P2-005 Option A Suite** | `src/security/p2-prog005-option-a.spec.ts` | `7/7` passed (`P2-02`, `P2-03`, `P2-04`, `P2-16`, `RSK-12`). |
| **Slices 1–8 + BL-05/09 + RSK-04 + Auth** | `14` Vitest suites (`142` tests) | Re-run after fixing `AiToolRegistry` budget loop (denied call consumes 1 of 4 slots). |
| **Docs Integrity** | `npm run verify:docs` | Re-verified after authoring all `15` docs under `docs/engineering/security-assurance/`. |

## 2. Deliverable Inventory (`docs/engineering/security-assurance/`)

- `sprint-1/01-SECURITY-ARCHITECTURE-OVERVIEW.md`
- `sprint-1/02-TRUST-BOUNDARY-AND-DATA-FLOW-MAP.md`
- `sprint-1/03-THREAT-MODELLING-REGISTER.md`
- `01-SECURITY-ARCHITECTURE-AND-BOUNDARIES.md`
- `02-THREAT-MODELLING-REPORT.md`
- `03-APPLICATION-SECURITY-ASSESSMENT.md`
- `04-IDENTITY-AND-AUTHORIZATION-SECURITY.md`
- `05-DATA-AND-STORAGE-SECURITY.md`
- `06-AI-AND-INTEGRATION-SECURITY.md`
- `07-SOFTWARE-SUPPLY-CHAIN-SECURITY.md`
- `08-SECURITY-TESTING-STRATEGY.md`
- `09-SECURITY-INCIDENT-RESPONSE-PLAYBOOK.md`
- `10-SECURITY-ASSURANCE-IMPLEMENTATION-REPORT.md`
- `11-SECURITY-RISK-AND-EXCEPTION-REGISTER.md`
- `12-VERIFICATION-EVIDENCE-INDEX.md`

## 3. Unverified Items Requiring External Infrastructure

- Live PG16 2-tenant RLS enforcement (`RSK-04`) — `psql`/`docker` unavailable on Windows host.
- Live PG16 backup/restore drill (`RSK-16`) — requires Linux/CI PG16.
- Live Render deployment verification (`0bb97fb18e62` → latest `main`, `appliedMigrations: 29`).
- Independent third-party penetration test / formal ASVS assessment (**not conducted; no certification claimed**).
