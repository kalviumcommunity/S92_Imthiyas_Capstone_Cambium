# 09 — Security Incident Response Playbook

**Document ID:** `CAMBIUM-SEC-ASSURANCE-09`  
**Related:** `docs/operations/observability-and-incident-runbooks.md`, `SECURITY.md`

## 1. Severity Classification & Triage Targets

| Severity | Examples | Initial Triage | Containment Action |
| :---: | :--- | :--- | :--- |
| **SEV-1 (Critical)** | Active cross-tenant data leak, credential/JWT secret leak, RCE, audit tampering | Immediate | Rotate compromised keys, revoke sessions (`tokenVersion` bump), isolate affected route/feature flag, preserve logs. |
| **SEV-2 (High)** | Single-account takeover, OAuth/SSO bypass attempt, verified critical CVE in prod dep | Same business day | Revoke affected `user_sessions` + Redis `jti`, patch & verify regression test, inspect `audit_logs`. |
| **SEV-3 (Medium)** | Blocked SSRF probe, repeated rate-limit abuse, advisory dependency alert | Next sprint / 7 days | Tune limit/validation, confirm fail-closed behavior, schedule dependency upgrade. |

## 2. Actionable Scenario Playbooks

### A. Suspected Secret / Credential Compromise (`JWT_SECRET`, `GEMINI_API_KEY`, `RESEND_API_KEY`, `CRON_API_KEY`)
1. Rotate the secret immediately in the provider and Render/Vercel environment settings (keep `JWT_SECRET` rotation coordinated — it invalidates active tokens).
2. For `CRON_API_KEY`: update `CRON_API_KEY_SHA256` and GitHub Actions secret `CAMBIUM_CRON_KEY`.
3. Inspect `audit_logs` and provider usage logs for unauthorized requests during the exposure window.
4. Re-run Gitleaks (`gitleaks detect --source . --redact`) to confirm the secret is not committed.

### B. User Account Compromise
1. Suspend account (`users.status`) or trigger `revokeAllSessions` (`tokenVersion` increment + `user_sessions.revoked_at = NOW()`).
2. Reset password via OTP flow; reset `totp_enabled = FALSE` only after out-of-band identity verification.
3. Review recent `audit_logs`, `organization_invites`, `upload_artifacts`, and `ai_conversations` for the user ID.

### C. Suspected Cross-Tenant Data Exposure
1. Capture exact request ID, route, caller org ID, and target resource ID — **do not alter database rows** before preserving evidence.
2. Disable the affected route/feature via flag or hotfix if actively exploitable.
3. Verify `audit_logs` integrity using `GET /api/v1/audit/verify` (`SuperAdmin`) and preserve a read-only export.
4. Assess affected institutions and coordinate disclosure per institutional/legal policy.

### D. Dependency Vulnerability Response
1. Triage `npm audit --omit=dev` and Dependabot alerts by **actual reachability** in runtime code (not CVSS alone).
2. Reproduce/test fix locally (`npm --prefix server run build` + relevant Vitest suites, `client` lint/build + Jest).
3. Record accepted temporary exceptions with expiry dates in `11-SECURITY-RISK-AND-EXCEPTION-REGISTER.md`.

### E. Evidence Preservation
- Export immutable `audit_logs` range, relevant Render/Vercel structured logs (redacted of secrets/PII), Git commit SHA of running service (`/health/readiness`), and timeline timestamps in UTC.
