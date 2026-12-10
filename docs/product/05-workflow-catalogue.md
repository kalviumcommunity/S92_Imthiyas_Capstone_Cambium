# Cambium Research — Workflow & Finite-State Catalogue

> **Stage 3 Deliverable (`docs/product/05-workflow-catalogue.md`)**  
> Documents server-enforced state machines, preconditions, and transactional boundaries.

---

## 1. User Account Lifecycle (`users.status`)
- States: `ACTIVE` | `SUSPENDED` | `DEACTIVATED`
- Guards:
  - Only `ACTIVE` accounts may authenticate or call protected endpoints (`JwtAuthGuard` checks `status` + `tokenVersion`).
  - Rotating password or suspending/deactivating an account increments `tokenVersion`, immediately invalidating stale Bearer/Cookie JWTs across all sessions.

## 2. Workspace Collaboration & Invitation Lifecycle (`project_members.status`)
```mermaid
stateDiagram-v2
  [*] --> INVITED: Owner/Lead PI invites scholar
  INVITED --> ACCEPTED: Invitee explicitly accepts
  INVITED --> DECLINED: Invitee declines
  INVITED --> EXPIRED: TTL elapsed
  INVITED --> REVOKED: Owner/PI revokes invite
  ACCEPTED --> SUSPENDED: Owner/PI suspends member
  SUSPENDED --> ACCEPTED: Owner/PI restores member
  ACCEPTED --> REVOKED: Owner/PI removes or member exits
  SUSPENDED --> REVOKED: Permanent removal
```
- **Critical Rule**: Only `ACCEPTED` (or `Project.ownerId === userId`) grants read, upload, comment, or AI RAG context access. `SUSPENDED`, `REVOKED`, `DECLINED`, and `EXPIRED` return `403 Forbidden`.

## 3. Institution Membership Lifecycle (`institution_memberships.status`)
- States: `INVITED` -> `ACTIVE` -> `SUSPENDED` | `REVOKED`
- Guards:
  - Supports holding distinct scoped roles per institution (e.g., `PI` at Institution A, `ExternalReviewer` at Institution B).
  - Prevents self-escalation and blocks revoking the **last** `ACTIVE` administrator (`SuperAdmin` / `UniversityLeadership` / `R&DDirector`) of an institution (`409 Conflict`).

## 4. Opportunity Tracking Pipeline (`bookmarks.pipeline_stage`)
- States: `SAVED` -> `REVIEWING` -> `INTERESTED` -> `PREPARING` -> `SUBMITTED` | `CLOSED` | `ARCHIVED`
- Note: Explicitly models internal research preparation state — Cambium does not auto-submit applications to external funding agencies.
