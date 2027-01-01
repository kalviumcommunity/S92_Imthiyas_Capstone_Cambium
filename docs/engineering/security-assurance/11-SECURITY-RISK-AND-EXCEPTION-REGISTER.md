# 11 — Security Risk and Exception Register

**Document ID:** `CAMBIUM-SEC-ASSURANCE-11`  
**Syncs with:** `docs/engineering/post-remediation-assessment/10-UPDATED-ENGINEERING-RISK-REGISTER.md`

| ID | Risk / Exception | Classification | Rationale / Impact | Owner / Next Trigger |
| :--- | :--- | :--- | :--- | :--- |
| **EX-01 (`BL-02`)** | Live Render backend lagging at `0bb97fb18e62` (`appliedMigrations: 24`) | Confirmed operational risk | Production does not yet run Slices 4–8, `025`–`029`, or P2-005 fixes. | Investigate Render auto-deploy & verify `appliedMigrations: 29`. |
| **EX-02 (`RSK-04`)** | Runtime DB-layer RLS inactive (`ENABLE_RLS_INTERCEPTOR=false`) | Accepted temporary residual | Recursion fixed in `029`, but `0` repo callers use `getActiveRlsManager()` and runtime DB role is owner/superuser. | Migrate repos + provision non-superuser DB role + live PG16 2-tenant check. |
| **EX-03 (`RSK-12`)** | SAML 2.0 ACS regex XML-DSig & in-memory replay map | Gated (blocked `401`/`503` in prod) | Safe only while `SAML_VERIFIED_XML_CRYPTO` remains unset in prod. | Replace with `xml-crypto` C14N + Redis replay + DB user upsert on IdP pilot. |
| **EX-04 (`T07`)** | Non-`HttpOnly` `cambium_token` cookie & `localStorage` access token | Accepted temporary residual | Supports Edge `proxy.ts` routing; increases XSS token-theft impact (`script-src` still has `'unsafe-inline'`). | Migrate Edge `proxy.ts` & fetch client to `HttpOnly` cookie session only. |
| **EX-05 (`T09`)** | GitHub & ORCID OAuth missing `state`/PKCE & `redirectUri` allowlist | Confirmed remaining gap | Login CSRF risk on GitHub/ORCID callbacks; implicit email linking lacks 2FA step-up. | Add signed `state` + PKCE + `redirectUri` origin check in auth hardening PR. |
| **EX-06 (`T08`)** | Gemini `systemInstruction` concatenated in `role: 'user'`; embedding consent gate absent | Confirmed remaining gap | Slightly weaker role separation & user-scoped embeddings skip `hasAiProcessingConsent` check. | Pass native `systemInstruction` field & enforce consent on non-system embeddings. |
| **EX-07 (`T05`)** | Missing `PENDING_DELETE` artifact sweeper; ephemeral Render local disk | Confirmed remaining gap | Interrupted deletions can orphan objects; local uploads lost on container replace. | Add sweeper worker + configure S3-compatible creds (`R2`/Supabase Storage) in prod. |
| **EX-08 (`T12`)** | `@scarf/scarf@1.4.0` prod install script; `@types/*`/`typescript` in `server` `dependencies`; no Trivy scan; floating base tags | Deferred remediation | `render.yaml` `--include=dev` now unblocks moving `@types/*`/`typescript` with lockfile sync. | Atomic PR for deps + Trivy scan + `@sha256:` image digests + `release-verify.yml` CI gate. |
| **EX-09 (`T01`)** | `TOTP_ENCRYPTION_KEY` warning fallback to `JWT_SECRET`; no active `EMAIL_VERIFY` flow; identifier-split lockout | Accepted temporary residual | Prevents startup crash before Render env var is confirmed. | Set `TOTP_ENCRYPTION_KEY` in Render → upgrade warning to hard fail; wire email verify. |
