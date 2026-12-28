# Sprint 1 — Workflow Completeness Matrix & Defect Register (`PO-*`)

| Domain | Workflow | Status | Verified Evidence / Gap |
| :--- | :--- | :--- | :--- |
| **A. Identity** | Register, login, OTP reset, Google/ORCID, SAML mock guard | `COMPLETE` (prod SAML C14N deferred) | `31/32` controllers guarded; `saml.controller.ts` `mock-idp` throws `403` in prod. |
| **B. Discovery** | Search, filters, bookmarks, saved searches | `COMPLETE` | OpenAlex/Europe PMC/Crossref live proxy + `/bookmarks/saved-searches`. |
| **C. Workspaces** | Create, update, invite, accept/decline, role change, activity, transfer ownership, delete | `COMPLETE` | All 20 routes under `@UseGuards(JwtAuthGuard)` in `projects.controller.ts`; empty states honest (`44bc133`). |
| **D. Collaboration** | Comments, resolve, doc revisions (`409` optimistic lock), sharing, peer review | `COMPLETE` | `SharingService` + `DocumentRetrievalService` active ACL (`6c0264e`); `PO-UX-02` fixed silent load catch on `/peer-review`. |
| **E. Information Mgmt** | Upload, OCR, revisions, archival | `PARTIALLY IMPLEMENTED` | Uploads persist to local ephemeral disk (`80d9be7` warning); durable object storage still pending. |
| **F. Grants** | Browse, commit expense, approve/reject expense | `COMPLETE` (fixed) | **`PO-UX-01` (P1):** `grants/page.tsx:434,441` previously swallowed Approve/Reject errors silently; fixed with `try/catch` + `toast`. |
| **G. Notifications** | Create, preference filter, read/delete, WS/SSE | `COMPLETE` | `community/page.tsx` moderator queue refresh failure now surfaced (`PO-UX-03`). |
| **H. AI Intelligence** | Grounded chat, tool registry, retrieval ACL | `COMPLETE` (fixed) | **`PO-BE-01` (P1):** `ai-tool-registry.ts` returned raw `err?.message`; sanitized to generic message + server log. |
| **I. Governance** | Audit hash chain (`NO_RECORDS`), RBAC, RLS GUCs | `PARTIALLY IMPLEMENTED` | `CAN-01` `RlsContextInterceptor` safely gated behind `ENABLE_RLS_INTERCEPTOR=true` pending repo migration. |
