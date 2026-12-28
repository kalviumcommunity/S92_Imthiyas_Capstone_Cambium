# Sprint 3 — Authorization, Isolation & Reliability Report

## Verified Controls
- **Controller Guard Sweep:** `31/32` controllers apply `@UseGuards(...)`. The sole unguarded controller (`server/src/modules/auth/saml/saml.controller.ts`) hosts public SSO metadata/login/ACS endpoints and explicitly blocks `POST /mock-idp` with `ForbiddenException` when `NODE_ENV === 'production'`.
- **Opportunity Ownership:** `opportunities.service.ts` enforces `assertOpportunityOwnerOrAdmin(opp, caller)` on all 3 mutation methods (`update`, `updateTags`, `remove`).
- **Retrieval Sharing ACL (`CAN-02`):** `DocumentRetrievalService` resolves active `resource_shares` before ranking and fails closed on lookup failure (`6c0264e`).
- **Error Sanitization:** `ai-tool-registry.ts` (`PO-BE-01`), `pdf-ocr.service.ts`, and `all-exceptions.filter.ts` no longer leak raw `err.message` or `requestId` identifiers.
- **New Regression Suite:** `tests/unit/27-product-ops-workflows.spec.ts` guards `PO-UX-01..03`, `PO-BE-01`, `projects.controller.ts`, `opportunities.service.ts`, and `saml.controller.ts`.

## Deferred / Honest `NOT VERIFIED` Items
- Live PG16 execution of `020` / `RlsContextInterceptor` (`CAN-01`) — `psql`/`docker` absent locally.
- Durable object storage migration for `uploads/artifacts` on Render free tier.
- Remaining silent `.catch(() => {})` calls on background read-only hydration in `settings/page.tsx` (`583, 1095, 1112`) and `community/page.tsx:378` (lower risk, non-mutating).
