# 06 — AI and Integration Security

**Document ID:** `CAMBIUM-SEC-ASSURANCE-06`

## 1. AI & RAG Security Posture

| Control | Evidence | Status |
| :--- | :--- | :--- |
| **Indirect prompt-injection delimiters** | `ai-prompt-registry.ts`: `escapeSourceDelimiter()` applied to chunks, snippets, **query**, and autocomplete `prefix`/`context`; passive-data security rule added to both RAG and autocomplete system prompts. | Verified (`p2-prog005-assurance.spec.ts`) |
| **Tool allowlist & execution budget** | `ai-tool-registry.ts`: 4 explicit allowlisted tools, `maxToolCallsPerTurn = 4` (denied attempts also consume budget). No LLM function-calling `tools` passed to Gemini. | Verified |
| **Pre-ranking ACL scoping** | `document-retrieval.service.ts:171-323`: `applyAuthorizationScope()` runs before ranking across pgvector, in-memory cosine fallback, and PG FTS lexical fallback; `sharingService` failure fails closed. | Verified |
| **Fail-closed context authZ** | `assistant.service.ts`: `validateAccessAndExternalConsent()` now throws `ServiceUnavailableException` if `workspaceId`/`artifactId` is supplied while `projectsService`/`uploadService` is absent. | Verified (`p2-prog005-assurance.spec.ts`) |
| **PII redaction on external calls** | Shared `redactPiiForExternalLlm()` applied to chat, autocomplete, **and `GeminiEmbeddingService`** prior to `:embedContent`. | Verified |
| **Output verification & sanitization** | `CitationVerifierService` removes unverified `[src:...]` and DOIs; `sanitizeLlmMarkdownOutput()` strips `<script>`, `<iframe>`, `javascript:`/`data:` links, and external markdown image beacons. | Verified |
| **Cost cap & embedding isolation** | Fail-closed `AI_DAILY_COST_CAP_USD`, token/timeout limits, circuit breaker (5 failures / 30s), mig `026` embedding quarantine, `@RateLimit(20, 60)` on `/assistant/{chat,stream}`. | Verified |

**Remaining AI gaps:**
- `GeminiProviderService.generateText()` concatenates `systemInstruction + userPrompt` into a single `role: 'user'` message rather than using Gemini's native `systemInstruction` field.
- `GeminiEmbeddingService` does not yet check `privacyService.hasAiProcessingConsent(actorId)` on user-scoped embedding calls.
- `HybridSearchService` queries `research_opportunities` globally (safe only while opportunities remain public).
- `redactPiiForExternalLlm()` covers emails, Bearer, common API key prefixes, SSNs, and US/NA phones, but not international phones or credit cards.

## 2. Third-Party Integration Security

- **Google OAuth (`auth.service.ts`):** `tokeninfo` `aud`/`azp` check against `GOOGLE_CLIENT_ID` AND **strict `email_verified === true`** (tightened in P2-005). Residual: skip when `GOOGLE_CLIENT_ID` unset.
- **ORCID & GitHub OAuth:** Server-side code exchange + verified email + `clearLoginLockouts()` on GitHub (added in P2-005). **Residual (`T09`):** add `state`/PKCE & `redirectUri` origin allowlist; implicit email linking does not enforce 2FA step-up.
- **SAML 2.0 (`RSK-12`):** Production ACS fails closed (`401` without `SAML_IDP_CERT`, `503` unless `SAML_VERIFIED_XML_CRYPTO === 'true'`). Blocked on real `xml-crypto` C14N, Redis replay store, `InResponseTo` check, and DB user provisioning.
- **Email (`email.service.ts`):** 6s timeout, CR/LF stripping, HTML escaping in templates, prod failure honesty. Residual: raw `html` caller responsibility.
- **Cloudflare Purge (`cloudflare-purge.service.ts`):** 8s timeout; **now fails closed (`false`) in production when unconfigured**. Residual: validate `zoneId` format & batch cap (30 items).
- **Webhooks & Crawlers:** Unified `ssrf-validator.ts` + `redirect: 'error'` on `AlertNotifierService` and `S3CompatibleStorageProvider`; pre-fetch SSRF check in `crawler-http.util.ts`.
