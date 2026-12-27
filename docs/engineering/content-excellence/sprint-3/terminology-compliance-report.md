# Sprint 3 — Terminology Compliance Report

> **Verifier:** `@content-s3-verifier` · **Reference:** `docs/content/content-quality-standard.md` + `sprint-2/cambium-product-glossary.md`

---

## 1. Canonical Terminology Status

| Concept | Approved Term | Sprint 3 Status | Verified Evidence |
| :--- | :--- | :---: | :--- |
| Citation Network | `Citation Graph` / `Knowledge Graph` | **PASS** | `0` hits for `Knowledge Constellation` / `Semantic Constellation` in `client/` & `server/src/`; `client/app/(protected)/error.tsx:36` updated to `"citation graph"`. |
| Reading View | `Document Reader` | **PASS** | `0` hits for `Agent Reader Desk`. |
| AI Panel | `AI Assistant` | **PASS** | `GlobalRagAssistant.tsx` `aria-label`s scrubbed of `RAG`; `command-palette.tsx` uses `"Ask AI Assistant"`. |
| Audit Trail | `Audit Log` / `Hash-Chained Audit Log` | **PASS (UI/API)** | `0` user-facing `Merkle Root` / `Merkle-verified` hits. Legacy field `merkleRoot` (`audit.service.ts`, `api.ts:577`) and union literal `merkle_audit` (`useSubscriptionStore.ts:53,345`) retained strictly as internal names with honest user labels. |
| Upload Integrity | `Checksum recorded (SHA-256)` | **PASS** | `0` hits for `Air-Gap Checksum` / `768-dim` in `workspace/upload/page.tsx`. |
| Direct Messaging | `Authenticated direct messaging` | **PASS** | `0` hits for `end-to-end encrypted` (`messages/layout.tsx:6` verified). |
| Peer Review Record | `Self-reported / peer review record` | **PASS** | `contributions.service.ts:107-111` verified; `0` hits for `Cryptographic COPE receipt`. |
| Ethics & IRB | `Ethics & IRB protocol tracking` | **PASS** | `compliance/page.tsx`, `pricing/page.tsx`, and `client/lib/ai/rag-engine.ts` all return **0 hits** for `SMART IRB` (only `ai-evaluation.harness.spec.ts` test fixture remains, `DEF-14`). |
| US English Spelling | `center`, `visualized`, `behavior`, `program` | **PASS** | `0` user-facing hits for `Help Centre`, `Command Centre`, `visualised`, `behaviour`. Only comment `api.ts:1042` and OpenAPI `@ApiTags` (`institution.controller.ts:22,34`) remain. |
| Exempt Research Term | `"privacy-preserving enclaves"` | **EXEMPT / INTACT** | `client/app/(protected)/grants/page.tsx:68` preserved as CS research topic per Sprint 2 ruling. |

---

## 2. `client/lib/i18n/translations.ts` Parity & Honesty Check

- **Key parity:** Exact `71`-key parity across `en`, `fr`, `de`, `es`, `zh`, `ja` (verified by `tests/unit/26-content-policy-regression.spec.ts` passing `5/5`).
- **Locale label:** `SUPPORTED_LOCALES[0].nativeName` updated to `"English (US)"`.
- **Banned terms:** `0` hits for `Knowledge Constellation`, `DOM Virtualization Active`, `zero latency`, `Merkle`, `SMART IRB` across all 6 locales.
- **Native-review transparency:** `55` `NEEDS_NATIVE_REVIEW` comment markers verified on disk for non-English entries reverted to clean English fallbacks.

---

## 3. Authoritative Standard Sync

`docs/content/content-quality-standard.md` (97 lines) inspected directly:
- Includes 4-tier epistemic honesty rules (`Verified`, `Source-linked / Human-reviewed`, `Self-reported`, `AI-generated / Unverified`).
- Includes US English rule with `"Max Planck Resident Scholar Programme"` exception.
- Includes `"privacy-preserving enclaves"` CS-topic exemption.
- Includes banned overclaims checklist and 12-point feature completion gate.
