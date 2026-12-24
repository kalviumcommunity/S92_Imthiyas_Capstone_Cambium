# Milestone 01 — Unified Authorization Matrix

> Authoritative policy implemented in `server/src/modules/auth/authorization-policy.service.ts` (`ROLE_PERMISSION_MAP`, `assertWorkspaceAccess`, `assertResourceAccess`).

| Resource | Owner | Accepted Workspace Member | DM Participant | Institution Admin (`UniversityLeadership`/`RDDirector`) | `SuperAdmin` | Non-Member / Revoked |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **User Profile (`self`)** | Read/Write | — | — | Read directory | Read/Write | Denied (`403`) |
| **TOTP 2FA / Device Sessions (`user_sessions`)** | Self only | — | — | Denied | Self only | Denied (`401`/`403`) |
| **Org Invites (`organization_invites`)** | Inviter view | Redeem w/ matching email | — | View/Manage | Full | Invalid/mismatch (`400`) |
| **Workspace (`group_projects`)** | Full | Read/Contribute (non-expired) | — | Same-org overview | Full | Denied (`403`) |
| **Workspace Documents / Revisions** | Full | Read/Write (`expectedVersion`) | — | Same-org (policy) | Full | Denied (`403`) |
| **Direct Messages (`dm:*`)** | Sender | — | Read/Post | Denied | Admin policy only | Denied (`403`) |
| **Project Chat (`project:*`)** | Full | Read/Post | — | Denied unless member | Admin policy only | Denied (`403`) |
| **Blind Peer Review (`peer_review_*`)** | Reviewer self | — | — | Assigned editor (M02) | Full | Denied (`403`) |
| **Uploads / Private Artifacts** | Full | Same workspace (if shared) | — | Policy gated | Full | Denied (`403`) |
| **Telemetry / Prometheus / Ingestion** | Denied | Denied | Denied | Metrics (read) | Full incl. `archive-expired` | Denied (`403`) |
| **AI Retrieval (`document_chunks`)** | Owner chunks | Member workspace chunks | — | Org-scoped chunks | Policy gated | Pre-filtered (`0` leak) |

### Enforcement Notes
- Authentication never implies resource authorization: `JwtAuthGuard` establishes caller identity, while `AuthorizationPolicyService` and ownership checks enforce object/tenant scope.
- Revoked `user_sessions` (`revoked_at IS NOT NULL`) are rejected during `refreshSession()`.
- `totp_enabled = TRUE` requires a verified RFC 6238 6-digit code in `AuthService.login()` before any tokens are issued.
