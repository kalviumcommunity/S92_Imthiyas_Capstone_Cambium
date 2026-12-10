# Cambium Research — Authentication Experience & Security Audit

> **Phase Zero Reconnaissance Deliverable**  
> **Scope**: `client/app/(auth)/*`, `client/app/institution-sso/page.tsx`, `client/components/auth/*`, `client/app/(protected)/settings/page.tsx`, and `server/src/modules/auth/*`.  
> **Verification Principle**: Findings distinguish verified working implementation (`VERIFIED`), partial behavior (`PARTIAL`), simulated/gated behavior (`MOCKED`), and missing workflows (`NOT IMPLEMENTED`).

---

## 1. Route & Component Inventory

| Surface | Path | Current Implementation State | Identified Issues & Gaps |
| :--- | :--- | :--- | :--- |
| Auth Split Layout | `client/app/(auth)/layout.tsx` | `PARTIAL` | Left panel uses infinite `<animate repeatCount="indefinite" />` SVG loops; omits `<MotionProvider>`; headline `"Your research world, finally connected."` and footer/copy claim `"verified scholarly identity"` without cryptographic credential verification. |
| Sign-In Route | `client/app/(auth)/sign-in/page.tsx` | `PARTIAL` | `notice=auth_required` banner reads `"Institutional Authentication Required"` even though personal Google/email/ORCID accounts are allowed; switching to `/sign-up` drops `?redirect=...`; lacks inline per-field `aria-invalid`/`aria-describedby` errors; renders inline SVG eye icon instead of `lucide-react`. |
| Sign-Up Route | `client/app/(auth)/sign-up/page.tsx` | `PARTIAL` | Error banner missing `role="alert"`; footer still asserts `"verified ORCID encryption"`; no inline email/password strength criteria feedback; switching to `/sign-in` drops `?redirect=...`. |
| Forgot Password Route | `client/app/(auth)/forgot-password/page.tsx` | `PARTIAL` | Missing `dark:*` Tailwind utility classes across headings, borders, and labels — causes dark ink (`#202920`) on `#0E140F` dark canvas; coordinator-assisted pilot copy must be preserved (`07-pilot-journeys.spec.ts`). |
| Reset Password Route | `client/app/(auth)/reset-password/page.tsx` | `PARTIAL` | Static confirmation screen only; uses prohibited `animate-ping` on completion icon; missing `dark:*` classes (unreadable dark ink in Bioluminescent Dark mode); provides no password-change guidance for signed-in users. |
| ORCID Modal | `client/components/auth/OrcidLoginModal.tsx` | `PARTIAL` | Queries public ORCID / backend `/api/v1/auth/orcid` cleanly, with offline `PRESET_SCHOLARS` fallback, but does not clarify that linking an ORCID iD provides a scholarly identifier rather than university SSO membership. |
| Institutional SSO Modal & Page | `client/components/auth/InstitutionalSsoModal.tsx` & `client/app/institution-sso/page.tsx` | `MOCKED` (non-prod) / `PARTIAL` | Hardcodes 8 university presets, presents a simulated 6-digit Duo OTP step (`123456`) calling `samlMockAuthenticate` with hardcoded `eppn: "elena.vance@..."` — backend `/api/auth/saml/mock-idp` blocks mock SAML in production (`403`) unless configured, creating misleading UX in modal/page. |
| Settings Security Section | `client/app/(protected)/settings/page.tsx` | `MOCKED` | `"Send password reset email ->"` triggers a client toast `"Password reset email dispatched."` without calling any backend API, and offers no in-session current-password change form. |
| Backend Auth Controller | `server/src/modules/auth/auth.controller.ts` | `VERIFIED` (Login/Register/Google/ORCID/Refresh) / `NOT IMPLEMENTED` (Self-service Reset & Password Change) | Supports `/login` (with Redis 5-attempt lockout), `/register`, `/google`, `/orcid`, `/refresh`, `/logout`, `/me`. Missing `POST /api/v1/auth/change-password` for authenticated password updates and automated outbound SMTP reset-token dispatch. |

---

## 2. Provider Ground-Truth Audit

1. **Email & Password (`POST /api/v1/auth/login`, `POST /api/v1/auth/register`)**:
   - **Verified**: Real PostgreSQL TypeORM repository persistence, `bcryptjs` cost-12 password hashing, JWT 15-minute access token + 7-day refresh token, Redis-backed 5-attempt lockout.
2. **Google OAuth (`useGoogleLogin` + `POST /api/v1/auth/google`)**:
   - **Verified** when `NEXT_PUBLIC_GOOGLE_CLIENT_ID` is present (`client/.env.local` has `NEXT_PUBLIC_GOOGLE_CLIENT_ID` configured; `client/app/layout.tsx` wraps app in `GoogleOAuthProvider`). However, if deployed without `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, fallback `"dummy-client-id"` should be guarded cleanly in the UI so users see a clear configuration notice instead of an opaque Google popup error.
3. **ORCID iD (`OrcidLoginModal` + `POST /api/v1/auth/orcid`)**:
   - **Partial**: Queries ORCID Public API / OpenAlex fallback and authenticates/creates an ORCID-linked scholar record in Cambium. UX must clarify that ORCID is an external scholarly identifier and **does not** grant university membership or institutional SSO tenant privileges.
4. **University Portal / SAML 2.0 (`InstitutionalSsoModal`, `/institution-sso`, `SamlController`)**:
   - **Server SAML Metadata & ACS** (`server/src/modules/auth/saml/saml.controller.ts`): Real XML metadata, login redirect (`GET /api/v1/auth/saml/login/:institutionId`), and SAML ACS handler exist when `SAML_IDP_CERT` / institution IdP is configured, while `POST /api/v1/auth/saml/mock-idp` is strictly for sandbox testing (`403` in production).
   - **UI Gap**: `InstitutionalSsoModal` currently exposes a fake Duo OTP input and `Quick Demo: Auto-fill sample 2FA code` in all environments. In production or unconfigured SAML deployments, the UI must either direct users to real configured SAML IdP endpoints or explicitly disclose sandbox gating via `NEXT_PUBLIC_ENABLE_MOCK_SAML`.

---

## 3. Accessibility, Theme & Responsive Audit Summary

- **Dark Mode Contrast Bugs**: `/forgot-password` and `/reset-password` render light-mode ink `#202920` and `#62685E` inside `(auth)/layout.tsx`'s `#0E140F` dark surface, failing WCAG 2.2 AA contrast completely in Dark theme.
- **Reduced Motion & Prohibitions**: `(auth)/layout.tsx` uses indefinite SVG SMIL `<animate repeatCount="indefinite" />` animations, and `reset-password/page.tsx` uses `animate-ping`.
- **Inline Validation & Focus Management**: `sign-in` and `sign-up` currently show a single top-level error alert after submit without per-field `aria-invalid`, `aria-describedby`, or accessible password criteria feedback.
- **Redirect Destination Context**: Redirected visitors carrying `?redirect=/workspace` lose destination context if they switch between `/sign-in` and `/sign-up`.

---

## 4. Prioritized Remediation Plan

1. **P0 — Honest Access Messaging & Destination Context**: Replace ambiguous `"Institutional Authentication Required"` banner with `"Access to institutional workspaces — Sign in or create an account to continue. Some research workspaces require an active institutional membership."`, display safe destination pill, and preserve `?redirect=...` across `/sign-in` <-> `/sign-up`.
2. **P0 — Honest Providers**: Explicitly scope ORCID vs institutional membership, gate sandbox SAML 2FA demo strictly behind `NEXT_PUBLIC_ENABLE_MOCK_SAML === "true"` with real SAML status / institutional contact path when unconfigured, and guard unconfigured `NEXT_PUBLIC_GOOGLE_CLIENT_ID`.
3. **P0 — Real Authenticated Password Change**: Implement `POST /api/v1/auth/change-password` (`JwtAuthGuard`, `ChangePasswordDto`, current password verification via `bcrypt.compare`, minimum 8-char uniqueness check, bcrypt cost-12 hash update) and replace the fake reset-email toast in `/settings` with a real inline password update form + honest reset guidance.
4. **P1 — Light & Dark Parity + Motion Architecture**: Wrap `(auth)/layout.tsx` in `<MotionProvider>`, build reusable `CambiumAuthNetwork.tsx` (`m.*` + SVG `stroke-dasharray` sequential reveal settling calmly with pointer cluster highlight and `prefers-reduced-motion` bypass), fix dark mode on `/forgot-password`, `/reset-password`, and `/institution-sso`, and remove `animate-ping`.
5. **P1 — Form Validation & Verification**: Add accessible inline field validation, password strength checklist on `/sign-up`, `lucide-react` `Eye`/`EyeOff` toggles, duplicate-submit locks, Jest + Vitest backend specs, and Playwright E2E coverage across desktop & mobile (`320×568`–`1920×1080`) in both Light and Dark themes.
