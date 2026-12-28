# Cambium Research — Product Operations Programme Index

> **Branch:** `engineering/cambium-product-operations` (branched from `main` `0d650c1`)  
> **Git / Deploy State:** **Not committed, not merged, not deployed** (awaiting owner approval)  
> **Execution Mode:** Lean direct execution (zero Swarm burn; builds strictly on `two-sprint-product-transformation` + `content-excellence` + `first-implementation-sprint`).

## Verified Snapshot
- **32** NestJS controllers (`31` guarded with `@UseGuards`; `saml.controller.ts` intentionally public SSO with `mock-idp` disabled in `production`).
- **48** module TypeORM entities · **20** SQL migrations (`001`–`020`) · **25** `(protected)` route directories.
- **27** Jest unit suites · **78** Vitest spec files · **13** Playwright E2E specs.

## Sprint Records
- [Sprint 1 — Discovery & Gap Matrix](sprint-1/workflow-completeness-matrix.md)
- [Sprint 2 — Implementation Summary](sprint-2/implementation-summary.md)
- [Sprint 3 — Reliability & Security Report](sprint-3/authorization-and-isolation-test-report.md)
- [Sprint 4 — Acceptance & Remaining Risks](sprint-4/final-product-operations-report.md)
