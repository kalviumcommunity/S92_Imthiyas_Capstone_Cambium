# Cambium Research — End-to-End User Journeys (Journeys A–L)

> **Stage 1 Deliverable (`docs/product/02-end-to-end-user-journeys.md`)**  
> Defines entry points, validation, authorization, state persistence, failure recovery, and audit hooks across all 12 core user journeys.

```mermaid
flowchart LR
  A["A. First Visit"] --> B["B. Auth & Lifecycle"]
  B --> C["C. Research Discovery"]
  C --> D["D. Opportunity Pipeline"]
  B --> E["E. Workspace Creation"]
  E --> F["F. Invitations & Roles"]
  F --> G["G. Authorized Documents"]
  B --> H["H. Portfolio & Privacy"]
  E --> I["I. Grounded AI Copilot"]
  F --> J["J. Institutional Governance"]
  E --> K["K. Scoped Notifications"]
  B --> L["L. Exit & Ownership Transfer"]
```

---

## 1. Critical Journey Contracts

| Journey | Entry -> Primary Flow | Validation & AuthZ | Failure & Recovery |
| :--- | :--- | :--- | :--- |
| **A. First Visit & Onboarding** | `/` -> `/sign-up` -> `/welcome` -> `/dashboard` | Skip optional profile steps safely; never claim email verified without provider confirmation | Unreachable API preserves email input & shows honest retry message |
| **B. Auth & Lifecycle** | `/sign-in`, `/forgot-password`, `/settings` (`change-password`), logout | Redis 5-attempt lockout, bcrypt cost-12, `tokenVersion` + `user.status` verification in `JwtAuthGuard` | Deactivated/suspended sessions get `401` and force clear local cookie/store |
| **C. Research Discovery** | `/discover`, `/opportunities` -> filter -> sort -> save | Parameterized query DTOs, live freshness timestamps, pagination | Empty results display filter-reset CTA cleanly without fake data |
| **D. Opportunity Management** | Save opportunity -> set stage (`SAVED -> REVIEWING -> PREPARING -> SUBMITTED -> ARCHIVED`) | Persisted in `bookmarks` (`pipeline_stage`); explicit disclaimer that Cambium tracks readiness (no external grant portal submission) | Duplicate save idempotent (`200`); invalid transition -> `400` |
| **E. Workspace Creation** | `/workspace` -> create workspace -> persists project + creator `LEAD_PI` (`ACCEPTED`) | Single DB transaction (`GroupProject` + `ProjectMember` + `ActivityLog` + `OutboxEvent`) | Validation errors highlight required title; DB failure rolls back cleanly |
| **F. Collaboration & Invitations** | Workspace -> invite user by email -> recipient sees `INVITED` -> Accept / Decline / Revoke / Suspend | Reject self-invite, duplicate active member (`409`), insufficient inviter permission (`403`), unauthorized privilege escalation (`403`) | Invalid/expired/revoked invite blocked cleanly from workspace read/upload/AI |
| **G. Document Management** | `/workspace/upload` -> multipart upload -> magic-byte + MIME validation -> SHA-256 hash -> authorized download | Owner OR active workspace member OR `SuperAdmin`; cross-tenant UUID returns `403` | Corrupt/disallowed file returns `400/415` without orphaned artifact metadata |
| **H. Portfolio & Visibility** | `/profile`, `/portfolio`, `/publications` -> configure `PUBLIC \| INSTITUTION \| WORKSPACE \| PRIVATE` | Public profile filters strictly to `PUBLIC`; private unpublished items hidden from unauthorized callers | Cross-user modification blocked (`403`) |
| **I. AI Research Intelligence** | `/agent-reader` / Copilot -> query -> ACL check -> pgvector chunks + citations -> synthesis | `ProjectsService.canUserAccessWorkspace` + privacy consent checked BEFORE chunk retrieval; prompt-injection delimiters on chunk text | External LLM failure falls back cleanly with honest `abstained`/degraded banner |
| **J. Institutional Administration** | `/grants`, `/compliance`, `InstitutionController`, `FundingController` | Canonical `PolicyGuard` (`institution.*`), prevents self-role escalation & last-admin lockout | Unauthorized users routed to `/403` and receive HTTP `403 Forbidden` |
| **K. Notifications & Activity** | Domain event -> recipient ACL check -> notify -> mark read | Deduplicate event deliveries; redact private resource names from cross-tenant feeds | Clicking deleted/revoked resource handles `403/404` gracefully |
| **L. Account & Workspace Exit** | Deactivate/exit account or leave workspace | Prevents sole active owner abandonment unless ownership transferred; retains shared institutional audit/docs without deleting collaborative artifacts | Returns explicit `409 Conflict` guiding ownership transfer first |
