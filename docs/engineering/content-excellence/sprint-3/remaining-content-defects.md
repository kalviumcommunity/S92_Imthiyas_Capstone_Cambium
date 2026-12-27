# Sprint 3 — Remaining & Deferred Content Defects

> **Verifier:** `@content-s3-verifier` · **Status:** Accurate as of Gate 3 Sign-Off (`#93`)
> **Gate 3 Blockers Remaining:** **0** (`G3-BLK-01`, `G3-BLK-02`, and `G3-BLK-03` plus `DEF-06` and `DEF-07` are all closed.)

---

## Genuinely Deferred / Follow-Up Items (Non-Blocking)

| ID | Location | Issue / Why Deferred | Owner |
| :--- | :--- | :--- | :--- |
| **DEF-01** | `client/components/legal/DisclaimerContent.tsx:188` *(cited as `:187` in Sprint 1–2)* | Placeholder `"[Support or research-data contact email]"` intentionally untouched pending owner/legal-supplied monitored address (`[REQUIRES LEGAL REVIEW]`). | Legal / Owner |
| **DEF-02** | `client/components/legal/DisclaimerContent.tsx:18` | `"primary authoritative authorities"` tautology intentionally untouched (`[REQUIRES LEGAL REVIEW]`). | Legal / Owner |
| **DEF-03** | `client/app/(protected)/settings/page.tsx`, `client/lib/scholar-export.ts` | GDPR Article 17 / 20 wording requires formal legal review before changing compliance commitments (`[REQUIRES LEGAL REVIEW]`). | Legal / Owner |
| **DEF-04** | `client/lib/i18n/translations.ts` | **55** `NEEDS_NATIVE_REVIEW` markers across `fr`/`de`/`es`/`zh`/`ja` (honest English fallbacks rather than unreviewed translations). | Native linguists |
| **DEF-05** | `client/app/layout.tsx:131` | JSON-LD `sameAs` URL (`https://github.com/shaikimthiyas/cambium-research`) live HTTP `200` public resolution **NOT VERIFIED**. | Owner / Ops |
| **DEF-08** | `client/app/welcome/page.tsx:1596` | **CLOSED** — removed `"Verified Institution"` fallback (`user.institution \|\| undefined`). | Done |
| **DEF-09** | `server/src/modules/institution/institution.controller.ts:22,34` | **CLOSED** — updated OpenAPI `@ApiTags`/`@ApiOperation` to US English `"Command Center"`. | Done |
| **DEF-10** | `server/src/database/seed.ts:36`, `audit.service.ts:56`, `saml.dto.ts:11`, `saml.controller.ts:137,152`, `saml.service.ts:404`, and `12` UI demo/sample refs | `"Dr. Elena Rodriguez"` sample persona persists across dev/seed/DTO fixtures and non-ORCID mock cards (19 hits in QA grep). | Product / Seed cleanup |
| **DEF-11** | `server/src/modules/audit/audit.service.ts` (`merkleRoot` field), `client/lib/store/useSubscriptionStore.ts:53,345` (`merkle_audit` key) | Internal code identifiers kept intentionally for backward API/store compatibility. (`api.ts:1042` & `institution.service.ts:119` comments updated to `"Command Center"`.) | Engineering |
| **DEF-12** | Backend exception sweep | Exhaustive manual audit of all ~346 NestJS exception throw sites beyond Sprint 2 scope (**NOT VERIFIED**). | Backend |
| **DEF-13** | Authenticated AT pass | Live authenticated NVDA / VoiceOver / JAWS traversal across all 26 protected routes (**NOT VERIFIED**). | Accessibility QA |
| **DEF-14** | `server/src/modules/ai/evaluation/ai-evaluation.harness.spec.ts:88,93` | Evaluation test fixture contains `"SMART IRB"` prompt text (non-user-facing). | AI Eval |
| **DEF-15** | `client/app/(protected)/lab/page.tsx:47,63,77,91,501` | Internal property name `slurmPartition` (displayed values already cleaned to `"Sample compute pool A/B/C"`). | Optional refactor |
