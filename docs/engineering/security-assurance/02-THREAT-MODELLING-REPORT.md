# 02 — Threat Modelling Report

**Document ID:** `CAMBIUM-SEC-ASSURANCE-02`  
**Methodology:** Pragmatic STRIDE applied to Cambium's actual runtime boundaries (no mechanical checklists).  
**Detailed Register:** [`sprint-1/03-THREAT-MODELLING-REGISTER.md`](./sprint-1/03-THREAT-MODELLING-REGISTER.md)

## 1. Threat Actors Considered

- **Unauthenticated Internet Actor:** Probes `/auth/*`, public pages, SSRF/webhook inputs, or SAML ACS.
- **Authenticated Standard Scholar / Free User:** Attempts horizontal BOLA, billing manipulation, prompt injection, or upload abuse.
- **External Reviewer / Collaborator:** Attempts access to unassigned proposals, expired/revoked workspaces, or foreign institutions.
- **Institutional Administrator:** Attempts privilege escalation beyond `INVITE_ROLE_CEILING` or cross-org reads.
- **Compromised Dependency / CI Actor:** Targets npm lifecycle scripts, GitHub Actions, or container images.

## 2. Executive Risk Distribution Across 12 Domains

| Status | Count | Threat IDs |
| :--- | :---: | :--- |
| **Verified (app layer)** | 3 | `T02` (Privilege Escalation), `T04` (Research Access / BOLA), `T06` (API Abuse / Mass Assignment) |
| **Mitigated (Partial — residual documented)** | 8 | `T01`, `T03` (`RSK-04`), `T05`, `T07`, `T08`, `T10`, `T11`, `T12` |
| **Mitigated (Partial) / Prod-Gated** | 1 | `T09` (SSRF unified; SAML gated `401`/`503`; OAuth `state`/PKCE residual) |

## 3. Top 5 Residual Attack Paths to Track

1. **Application bug bypasses missing DB-layer RLS (`T03` / `RSK-04`)** — highest defense-in-depth priority once live PG16 verification is available.
2. **Stale production deployment (`BL-02`)** — Slices 4–8 + `BL-05`/`BL-09` + `029` + P2-005 fixes do not protect live users until deployed to Render.
3. **XSS reading non-`HttpOnly` `cambium_token` / `localStorage` access token (`T07`)** — mitigated by React escaping, DOM-only receipt renderer, and no `'unsafe-eval'`, but `'unsafe-inline'` in prod `script-src` remains a defense-in-depth gap.
4. **OAuth Login CSRF on GitHub/ORCID (`T09`)** — missing `state`/PKCE and `redirectUri` origin allowlist.
5. **External LLM prompt-injection / embedding consent gap (`T08`)** — PII is now redacted before `:embedContent`, and delimiters/output sanitization are in place, but Gemini `systemInstruction` is still concatenated inside `role: 'user'` and user-scoped embedding calls do not check `hasAiProcessingConsent`.
