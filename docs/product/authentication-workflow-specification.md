# Cambium Research — Authentication Workflow & Security Specification

> **Engineering & Behavioral Specification**  
> **Backend API Base**: `/api/v1/auth/*` (`AuthController`, `SamlController`)  
> **Frontend Helpers**: `client/lib/auth-helpers.ts`, `client/lib/auth-redirect.ts`, `client/lib/api.ts`

---

## 1. End-to-End Authentication Flows

### A. Context-Aware Sign-In & Sign-Up (`/sign-in`, `/sign-up`)
1. When an unauthenticated visitor hits a protected route (e.g., `/workspace` or `/opportunities`), navigation redirects to `/sign-in?notice=auth_required&redirect=%2Fworkspace`.
2. `sanitizeInternalRedirect` strips external URLs or protocol-relative redirects, displaying the clear notice: **"Access to institutional workspaces — Sign in or create an account to continue. Some research workspaces require an active institutional membership."** plus the safe destination path.
3. Switching between `Create account` (`/sign-up`) and `Sign in` (`/sign-in`) preserves both `redirect` and `notice` query parameters via `buildAuthSwitchHref`.
4. After valid login, registration, Google sign-in, or ORCID login, the user routes directly to their preserved internal destination (or defaults to `/dashboard` / `/welcome`).

### B. Provider Scoping & Honesty
- **Email & Password**: Backed by `POST /api/v1/auth/login` (with Redis 5-attempt lockout) and `POST /api/v1/auth/register` (`bcryptjs` cost 12, HttpOnly refresh cookie, 15-minute JWT access token).
- **Google OAuth**: Rendered only when `isGoogleAuthConfigured()` confirms a real `NEXT_PUBLIC_GOOGLE_CLIENT_ID` is bundled; backend verifies tokens via Google `oauth2/v3/userinfo` or `verifyIdToken`.
- **ORCID iD**: Public ORCID lookup + session creation via `POST /api/v1/auth/orcid`. Copy explicitly clarifies that ORCID links a scholarly record identifier and **does not** grant institutional SSO membership.
- **University Portal (SAML 2.0)**: `InstitutionalSsoModal` and `/institution-sso` gate sandbox login strictly behind `NEXT_PUBLIC_ENABLE_MOCK_SAML === "true"`. Unconfigured deployments disclose `SAML_IDP_CERT` / SP metadata registration requirements honestly instead of presenting a simulated Duo 2FA screen.

### C. Password Recovery & In-Session Password Change
- **Forgot Password (`/forgot-password`)**: Validates email inline (`validateEmailInput`) and honestly discloses that automated outbound SMTP reset email is not active during the controlled mentor pilot, directing users to Pilot Coordinator support or Settings if already signed in.
- **Change Password (`/settings` -> `Security & Access`)**: Calls authenticated endpoint `POST /api/v1/auth/change-password` (`JwtAuthGuard`, `ChangePasswordDto`):
  - Verifies local password existence (`400 BadRequest` for OAuth/SSO-only accounts without a local hash).
  - Verifies `currentPassword` via `bcrypt.compare` (`401 Unauthorized` on mismatch).
  - Enforces minimum 8 characters and rejects reusing the current password (`400 BadRequest`).
  - Re-hashes at cost `12` and clears sensitive inputs on `200 OK`.
