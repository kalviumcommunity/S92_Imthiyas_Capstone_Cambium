# Milestone 01 — Foundation & Security Verification Report

**Programme Branch / Target:** `main` (per user authorization)  
**Baseline Commit:** `350e571`  
**Cost Impact:** `₹0` (zero new paid services or packages)

## Delivered Repairs & Controls
1. **Production Dependency Audit Fixed (`GHSA-mc5p-3gj7-h877`):** Upgraded `@nestjs/swagger` to `^12.2.0` (`es-toolkit` >= `1.53.1`), restoring **`0` high/critical prod vulnerabilities** in `server`, `client`, and root.
2. **CI Diagnostics & Playwright Production Parity Fixed (`.github/workflows/ci.yml`, `client/lib/http-client.ts`):**
   - Root cause of CI `Playwright E2E & Accessibility Suite` failure: `resolveApiBase()` did not append `/api` when `NEXT_PUBLIC_API_URL` omitted it (such as `http://localhost:5000` in CI), causing `404 Cannot POST /auth/login` and `Cannot POST /auth/forgot-password` in production builds.
   - Fixed `resolveApiBase()` to always normalize to `/api`, updated `ci.yml` to `http://localhost:5000/api`, updated `tests/unit/14-frontend-interaction-audit.spec.ts`, added `PW_SKIP_WEBSERVER=1` support in `playwright.config.ts`, and added `server-ci.log` tail export to `$GITHUB_STEP_SUMMARY` on failure.
3. **Server-Side Identity Lifecycle Integrated (`AuthService` + `AuthController` + `client`):**
   - `login()` now enforces RFC 6238 TOTP 2FA (`TOTP_REQUIRED` / `TOTP_INVALID`) when `users.totp_enabled = TRUE`.
   - `register()`, `login()`, `refreshSession()`, `logout()`, `changePassword()`, and `revokeAllSessions()` now create, verify, and revoke `public.user_sessions` rows via refresh-token `sid` claims.
   - `register()` validates and atomically consumes optional SHA-256 `organization_invites` tokens matching the registering email.
   - `sign-in/page.tsx` renders the conditional 6-digit authenticator code field on `TOTP_REQUIRED`; `sign-up/page.tsx` forwards `?invite=...`.
4. **Unified Authorization Helper (`AuthorizationPolicyService.assertResourceAccess`):** Consolidated owner, participant, workspace-member, org, and admin checks.
5. **Live PG16 Schema Gate Extended (`pg-runtime.pg.spec.ts`):** Added migration `017` (`peer_review_*`) and `018` (`user_sessions`, `organization_invites`, `users.totp_*`) parity checks.

## Residual Risks (Explicitly Tracked for M02 / M03)
- `EW-104` (`xml-crypto` SAML upgrade) remains deferred until university SSO IdP certs are provisioned.
- `EW-506` (`@vitest/coverage-v8` thresholds) remains deferred to avoid adding an uninstalled devDependency.
- Unified `resource_shares` expiring links, WS+REST `ChatService` unification, `NotificationsService` wiring on DMs/invites/mentions, and cross-platform ACL-filtered search are scheduled for **Milestone 02**.
