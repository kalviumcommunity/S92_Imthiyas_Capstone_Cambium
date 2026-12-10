# Cambium Research — Authentication Accessibility, Responsive & QA Verification

> **Quality Assurance & Compliance Ledger**  
> **Standards**: WCAG 2.2 AA, W3C Living Materials Tokens, Reduced Motion (`prefers-reduced-motion: reduce`).

---

## 1. Accessibility & Validation Checklist

- **Semantic Controls & Labels**: Every email/password field pairs `<label htmlFor="...">` with a matching input ID, `autoComplete` attributes (`email`, `current-password`, `new-password`), `aria-invalid`, and `aria-describedby` linking inline field errors.
- **Live Regions & Screen-Reader Alerts**: Form-level and submission errors render inside `role="alert"` containers; contextual access banners render inside `role="status"` regions.
- **Password Visibility Toggle**: Uses crisp `lucide-react` `Eye` / `EyeOff` icons with dynamic `aria-label` (`"Show password"` / `"Hide password"`) and `aria-pressed`.
- **Dialog Keyboard Handling**: `OrcidLoginModal` and `InstitutionalSsoModal` expose `role="dialog"`, `aria-modal="true"`, labelled headings, close buttons, and `Escape`-key dismissal.
- **Error Recovery**: Failed validation or network errors preserve entered email/input text instead of resetting user progress; submit buttons lock with `disabled={loading}` to prevent duplicate requests.

---

## 2. Theme Contrast & Responsive Viewport Matrix

Tested across **Parchment Light** and **Bioluminescent Botanical Dark** (`dark:` class parity across `/sign-in`, `/sign-up`, `/forgot-password`, `/reset-password`, `/institution-sso`, and `/settings`):

- `320 × 568` (Compact Mobile SE): Single-column stack, compact `>= 44px` header (`CambiumLogo` + `ThemeToggle`), zero horizontal overflow (`scrollWidth <= innerWidth`).
- `375 × 812` & `430 × 932` (Modern Mobile): Comfortable `44px+` touch targets, full provider visibility.
- `768 × 1024` & `1024 × 1366` (Tablet Split): Clean 2-column grid without clipping left narrative/network diagram.
- `1280 × 768`, `1440 × 900`, & `1920 × 1080` (Desktop Split): Balanced split viewport with `CambiumAuthNetwork` settled cleanly.

---

## 3. Automated Test Coverage

- **Backend Vitest (`server/src/modules/auth/auth.service.spec.ts`)**: Verifies `changePassword` hash rotation, invalid current password `UnauthorizedException`, identical password `BadRequestException`, and OAuth-only account error handling alongside `register`, `login` Redis lockout, `refreshSession`, and `orcidLogin`.
- **Frontend Jest (`tests/unit/17-auth-experience.spec.ts`)**: Verifies `validateEmailInput`, `evaluatePasswordCriteria`, `buildAuthSwitchHref` redirect sanitization/preservation, `formatAuthError`, removal of indefinite SVG `<animate>` loops, removal of `animate-ping`, and Dark Mode class parity.
- **Playwright E2E (`tests/e2e/05-accessibility-audit.spec.ts`, `07-pilot-journeys.spec.ts`, `08-responsive-viewports.spec.ts`, `10-auth-experience-and-themes.spec.ts`)**: End-to-end live verification across viewports, themes, reduced motion, validation states, redirect preservation, and Settings password rotation.
