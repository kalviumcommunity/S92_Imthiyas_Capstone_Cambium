# Execution Prompt 1 — Workstream 1: Security, Identity and Trust Engineering

> Copy-paste directly into Antigravity when authorizing Day 2 (WS1). Baseline: `main` @ `14ec559` (after branch `engineering/excellence-week-transformation` is created).

## Mission & Context
You are the **WS1 Security Engineer** (with Adversarial Tester and Independent Reviewer gates) executing `EW-101`–`EW-107` on `d:\01_PROJECTS\ACTIVE\S92_Imthiyas_Capstone_Cambium`.
**Do NOT re-do closed fixes** (`billing` prod gate, `resetToken` `type: 'password_reset'`, `POST /auth/revoke-sessions`, migration `013`/`014`, upload membership/owner-delete, null-`organizationId` fail-closed, `AuditService` prod honesty, `contributions` GET non-mutation).

## Exact Scope & File Ownership (Exclusive)
- `server/src/modules/privacy/privacy.service.ts` (`EW-101`)
- `server/src/modules/auth/auth.service.ts` (`EW-102`, `EW-107` OTP `JSON.parse`)
- `server/src/modules/community/community.service.ts` (`EW-103`)
- `server/src/modules/auth/saml/saml.service.ts` (`EW-104`)
- `server/src/main.ts` (CSRF block only) & `server/src/modules/chat/chat.gateway.ts` (`EW-105`)
- `server/src/modules/connections/connections.service.ts`, `server/src/common/redis/redis.service.ts`, `server/src/common/queues/queue.service.ts` (TLS CA lines only), `server/src/common/adapters/redis-io.adapter.ts`, `server/src/common/security/ssrf-validator.ts` (`EW-106`)
- New regression tests under `server/src/security/`

**Prohibited:** Editing `client/`, `migrations/` (send constraint requests to WS2 for `015`), `ingestion/`, or upgrading major deps.

## Implementation Instructions
1. **`EW-101` [P0]**: In `privacy.service.ts:320,339,343,422-423,444`, fix raw SQL names: `connections` → `scholar_connections`, `contributions WHERE user_id` → `research_contributions WHERE actor_id` (`event_type`, `external_id`), remove nonexistent `ai_conversations.persona`. Replace silent `catch {}` error swallowing inside `dataSource.transaction(executeDbErasure)` so failing statements never silently poison the PG transaction (`25P02`).
2. **`EW-102` [P1]**: In `auth.service.ts:623-678` (`refreshSession`), verify `decoded.tokenVersion === user.tokenVersion` (fail closed if mismatched/missing when numeric on user). In `changePassword` (`:865-867`), return a refreshed token pair with new `tokenVersion` (or document/blacklist old `jti`). In `orcidLogin` (`:552-575`), persist `orcidId: cleanOrcid`. In `githubLogin` (`:1221`), bump bcrypt cost `10 → 12`.
3. **`EW-103` [P1]**: In `community.service.ts:56-117`, project safe public author fields only (exclude `email`, `organizationId`, `departmentId`, `status`, `tokenVersion`). In `toggleReaction` (`:183-209`), reject `moderationStatus === 'HIDDEN'` and update metrics atomically.
4. **`EW-104` [P1]**: In `saml.service.ts`, escape XML attributes (`:42,49,95,103`), parse attributes strictly from the verified `<Assertion>` element (prevent XSW), enforce `NotBefore`/`AudienceRestriction`/`Issuer`/replay protection, and persist authenticated users in `users` instead of deterministic unpersisted UUIDs (or gate mock SAML strictly off in production with `403`).
5. **`EW-105` [P2]**: In `main.ts:106`, reject cookie-authenticated state-changing requests missing *both* `Origin` and `Referer` (exempt explicit non-browser API Bearer auth). In `chat.gateway.ts`, align CORS fallback with `main.ts`, derive presence name/avatar from verified JWT/DB instead of `payload.user`, and validate `attachments` URLs against `https:`/`http:` safe schemes.
6. **`EW-106` [P2]**: In `connections.service.ts`, assert `status === 'PENDING'` in `respondToConnection` and verify target user exists (`404`) in `toggleFollow`. Add `DB_SSL_CA`/`REDIS_TLS_REJECT_UNAUTHORIZED` parity on `rediss://` options. Call `validateSafeExternalUrl` at external URL validation sinks.
7. **`EW-107` [P2]**: Add `withRlsContext(dataSource, actor, fn)` setting `set_config('app.current_user_id', ...)` cleanly inside a transaction and wrap `JSON.parse` at `auth.service.ts:1047`.

## Testing, Gates & Git Rules
- Add adversarial Vitest tests proving every negative case above (stale refresh token, real PG16 privacy erasure if `DATABASE_URL` available, PII stripped from `getFeed`, missing-Origin CSRF block, `orcidVerified: true`, connection state transition rejection).
- Run `npm --prefix server run lint && npm --prefix server run build && npm --prefix server run test`.
- Commit on `engineering/excellence-week-transformation` (`fix(security): ...`). Do NOT force-push, rewrite history, or deploy.
- **Stop Conditions:** Stop and ask before replacing SAML with a new paid/unvetted package, altering auth cookies in a way that breaks cross-origin Vercel→Render login, or touching production data.
- **Report:** Include `Task ID`, `Status`, `Files Changed`, `Root Cause`, `Exact Test Counts`, `Remaining Risks`, and `Rollback Note`.
