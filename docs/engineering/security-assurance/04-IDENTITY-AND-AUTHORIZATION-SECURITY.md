# 04 — Identity and Authorization Security

**Document ID:** `CAMBIUM-SEC-ASSURANCE-04`

## 1. Identity & Session Controls (Verified)

- **JWT Verification (`server/src/modules/auth/guards/jwt-auth.guard.ts`):** Pins `HS256`, requires `type === 'access'`, checks Redis `jti` blacklist, `user_sessions.revoked_at` via `sid`, `users.status`, and `tokenVersion` with live DB hydration. Transient DB failures propagate `ServiceUnavailableException` (`503`) rather than masking as `401`.
- **Token Secrets (`jwt.config.ts`):** `getJwtSecret()` and `getJwtRefreshSecret()` fail closed in production if unset.
- **Session Rotation & Logout (`auth.service.ts`, `auth.controller.ts`):** `HttpOnly`, `Secure` (prod), `SameSite=None` (prod default) cookies; `refreshToken` stripped from JSON; `logout()` verifies JWT signatures before revoking `jti` and `user_sessions`; `refreshSession()` atomically rotates via Redis `setIfNotExists`.
- **Password Recovery & Lockout:** Uniform `forgotPassword()` response (no enumeration/oracle), 45s Redis cooldown, hashed 6-digit OTPs (`randomInt`, `timingSafeEqual`, atomic single-use DB update), 5-attempt lockout (15m), bcrypt cost 12, tight `@RateLimit` decorators. `githubLogin()` now calls `clearLoginLockouts()` on success.
- **MFA / TOTP (`settings-security.controller.ts`):** Step-up required, AES-256-GCM encrypted secrets, `@RateLimit(10, 60)` on setup and `@RateLimit(5, 60)` on verify/disable, **TOTP step-replay protection** (`verifyTotpCodeWithStep` + Redis `setIfNotExists` with bounded memory fallback), Redis-backed `pendingTotpSecrets`.

## 2. Authorization & Tenant Isolation (Verified at App Layer)

- **10 `UserRole` values** (`user.entity.ts`); `SuperAdmin` is the only cross-org platform role.
- **Multi-org isolation:** `resolveEffectiveRoles()` restricts roles to matching `organizationId` and active memberships; `PolicyGuard` ignores `?organizationId=` query params.
- **Privilege ceiling:** `INVITE_ROLE_CEILING` and `ALLOWED_INVITE_ROLES` exclude `SuperAdmin`; inviter status/org/ceiling are re-checked atomically at `register()`.
- **Resource authZ:** `assertTenantRecordAccess()`, `assertWorkspaceAccess()` (`isMembershipActive`), explicit proposal/peer-review assignment & COI checks (Slice 2), `UsersController` `assertSelfOrAdmin`.

## 3. Remaining Identity & AuthZ Gaps

| Gap | Location | Severity | Planned Remediation |
| :--- | :--- | :---: | :--- |
| **`cambium_token` non-`HttpOnly` & `localStorage` access token** | `client/lib/auth-redirect.ts:71-81`, `useAuthStore.ts:137-143` | Medium | Migrate Edge `proxy.ts` and client fetch to `HttpOnly` cookie session only (requires coordinated frontend/proxy design). |
| **No active `EMAIL_VERIFY` flow** | `auth-verification-otp.entity.ts:9` | Medium | Add opt-in email verification issuance/check before sensitive actions. |
| **Identifier-split lockout (`username` vs `email`)** | `auth.service.ts:447-520` | Low-Medium | Key lockout on canonical `user.id` when resolved (keeping anti-enumeration timing). |
| **`TOTP_ENCRYPTION_KEY` warning fallback** | `env.validation.ts:55` | Medium | Populate Render env var first, then upgrade warning to hard startup failure. |
| **OAuth `state`/PKCE & `redirectUri` allowlist (GitHub/ORCID)** | `auth.service.ts:763-809,1545-1600`, `auth-helpers.ts:142-152` | High | Add signed/session `state` + PKCE + strict `redirectUri` origin allowlist. |
| **Runtime DB RLS inactive (`RSK-04`)** | `rls-context.interceptor.ts:35` | High | Migrate repos to `getActiveRlsManager()`, provision non-superuser DB role, run live PG16 2-tenant check. |
