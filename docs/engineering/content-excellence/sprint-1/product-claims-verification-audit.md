# Sprint 1 — Product Claims Verification Audit

> **Baseline Commit:** `0b2e135` · **Status:** `VERIFIED` (Gate 1 signed off `#69`)  
> **Rule:** Every product claim is verified strictly against `server/src/` and `client/` implementation — UI presence never proves backend capability.

## 1. Taxonomy of `Verified` / `verified` in `client/` (`176` line hits)

1. **ORCID / Identity (~32 hits):** Backend `auth.service.ts:647-694` has real ORCID OAuth 2.0, **but** client `orcid-api.ts:117-125,168-198` fabricates `hIndex: 12` and falls back to fake `"Dr. Elena Rodriguez"` (MIT CSAIL, h-index 24); `profile/page.tsx:1303,1315` labels `localStorage` `"permanent verified ledger"`.
2. **Cryptographic / Audit / Air-Gap (~25 hits):** `audit.service.ts` lacks Merkle tree & payload re-hashing; `ProjectDigitalTwinOverview.tsx:128-145` uses `sha256("")`/`sha256("test")`/`sha256("password")` marked `verified: true`; uploads use standard HTTPS disk storage, not air-gapping.
3. **DOI / Scholarly API (~24 hits):** OpenAlex/Europe PMC/Crossref indexing ≠ independent verification; `citation.ts:3` claims `"verified BibTeX"` without invoking `escapeLatex()`. (`CitationExportModal.tsx:190` is an honest model: `"unverified locally"`.)
4. **AI / LLM Output (~12 hits):** Hardcoded `"99.8%"`, `"VERIFIED BY LLM AUTOCOMPLETE"`, `"Temperature: 0.1 · Verified"`, simulated `setTimeout` modal.
5. **COPE / Peer Review (~5 hits):** `contributions.service.ts:107-111` unconditionally stamps `'Cryptographic COPE receipt verified'`.
6. **Compliance / Regulatory (~7 hits):** `compliance/page.tsx:246,472` overstates regulatory certifications. *(Legal docs are framed honestly.)*
7. **Connections / Auth / Billing / Portfolio (~25 hits):** Hardcoded `"94% Verified"` bar (`portfolio:1210`); `billing` lacks tax/PO receipt metadata; `institution-sso` uses mock `verifiedDomains`.
8. **Code comments / CSS tokens (benign):** `globals.css`, `design-tokens.ts`, `OfflineSyncBanner.tsx:13`.

## 2. Claim Verification Matrix

| Canonical ID | Sev | Claim / Location | Actual Code Reality | Classification | Ruling |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `CNT-CAN-01` | **P0** | `"Merkle Root Hash"` / `"SOC 2 Type II · 45 CFR § 46"` (`audit.service.ts:46,191-225,246-248`, `audit/page.tsx`, `pricing/page.tsx:87`) | Flat SHA-256 over colon-joined hashes; no payload re-hash; falls back to fake MIT/Stanford records in prod returning `INTACT`; hardcoded CA string | `PARTIAL` / `MOCKED` | Fix server + rename to `Hash-Chained Audit Log` |
| `CNT-CAN-02` | **P0** | `"end-to-end encrypted scholarly direct messaging"` (`messages/layout.tsx:6`) | Plaintext `content: string` in `chat-message.entity.ts:28-29`; zero E2EE | `UNSUPPORTED` | Rewrite to `authenticated direct messaging` |
| `CNT-CAN-03` | **P0** | `SOC-2`, `HIPAA Safe Harbor`, `FDA 21 CFR Part 50`, `Common Rule (45 CFR 46)` (`audit`, `compliance`, `pricing`) | Zero backend certification controls (`FERPA` = 0 hits) | `UNSUPPORTED` | Remove badges / reframe as `workflow template` |
| `CNT-CAN-04` | **P0** | `"99.9% Uptime SLA & Dedicated TAM"`, `"Verified electronic receipts..."` (`billing/page.tsx:702,726`) | `billing.service.ts:32-44,90` throws `503` in prod; dev mocks card `••4242` | `MOCKED` / `UNSUPPORTED` | Label preview/unconfigured |
| `CNT-CAN-05` | **P0** | `"99.8%"`, `"VERIFIED BY LLM AUTOCOMPLETE"`, `ai-progress-modal.tsx:31,80` | Hardcoded strings + `setTimeout` progress simulation | `MOCKED` | Remove fake certainty; label preview honestly |
| `CNT-CAN-06` | **P0** | `"Ticket Submitted Successfully"` / `"1 business day"` (`help/page.tsx:143-160,376`) | `issueType` and `description` are never sent to any backend | `MOCKED` | Match `/contact` local-draft pattern |
| `CNT-CAN-08` | **P1** | `"Cryptographic COPE receipt verified"` (`contributions.service.ts:107-111`) | Unconditional literal string; no COPE/journal API | `UNSUPPORTED` | Rewrite to `"Self-reported / peer review record"` |
| `CNT-CAN-09` | **P1** | `"SMART IRB reliance"` (`compliance/page.tsx:64-90,252`, `pricing/page.tsx:77,86`) | Generic CRUD only; hardcoded `MIT COUHES`/`Harvard`/`Stanford` export | `PARTIAL` / `MOCKED` | Rewrite to `"Ethics & IRB protocol tracking"` |
| `CNT-CAN-10` | **P1** | `"GPU"`, `"SLURM"`, `"MIT SuperCloud"`, `"Invited..."` (`lab/page.tsx:51-95,212`) | Zero GPU/SLURM backend; `localStorage` invite only | `MOCKED` / `UNSUPPORTED` | Reframe as workspace/roster preview |
| `CNT-CAN-11` | **P1** | `"Air-Gap Checksum Verified"` / `"Air-Gapped Verification Vault"` (`upload/page.tsx:491`, `agent-reader:230`) | Standard HTTPS upload to server disk (`uploads/artifacts`) | `UNSUPPORTED` | Rewrite to `"Checksum recorded (SHA-256)"` |
| `CNT-CAN-12` | **P1** | `orcid-api.ts:117-125,168-198`, `portfolio/page.tsx:1210` | Fake `hIndex: 12` / `"Dr. Elena Rodriguez"` fallback; hardcoded `"94% Verified"` | `PARTIAL` / `MOCKED` | Honest error/empty states |
| `CNT-CAN-13` | **P1** | `250M+` vs `240M+`, `85,000+`, `4.2M biomedical preprints` (`graph:644`), `57 ENTERPRISE ROUTES` | OpenAlex external corpus is genuinely ~250M+; other counts unbacked | `PARTIAL` / `UNVERIFIED` | Attribute OpenAlex honestly; remove unbacked counters |
| `CNT-CAN-19` | **P2** | `"real-time"` WebSockets (`chat.gateway.ts`, `events.service.ts`) | Live WebSocket/SSE gateways exist | **`IMPLEMENTED`** | **`KEEP`** |
| `CNT-CAN-20` | **P2** | `"with zero latency"` (`translations.ts:74`, `offline-store.ts:5`) | Physically impossible; uses optimistic UI / IndexedDB | `UNSUPPORTED` | Rewrite to `optimistic update` / `local cache` |
| `CNT-CLM-07` | **P1** | `ProjectDigitalTwinOverview.tsx:128-145` | `sha256("")`, `sha256("test")`, `sha256("password")` marked `verified: true` | `MOCKED` | Remove / label sample honestly |
| `CNT-CLM-10` | **P3** | `components/landing/EcosystemGraph.tsx:10-12` | **Dead/unmounted** file containing fake `"$4.2B Indexed"`, `"18M Documents"`, `"250K Verified"` | `MOCKED` (dead code) | Delete dead file |
| `CNT-CLM-06` pt1 | **P3** | `portfolio/page.tsx:476` | **Dead/uncalled** `_unusedOld()` (`"1,482 verified scholarly actions"`) | `MOCKED` (dead code) | Delete dead function |
| `CNT-CLM-20` | **P2** | `"pushed to primary database"` | Confirmed **0 hits** at `0b2e135` | `N/A` (absent) | None needed |

## Legal Review Note
`settings/page.tsx:741,804,821` and `client/lib/scholar-export.ts:62` claim `"GDPR Article 20 compliant"` / `"GDPR Article 17"` / `"NIST SP 800-53"`. All GDPR/regulatory wording across `settings`, `PrivacyContent.tsx`, `TermsContent.tsx`, and `DisclaimerContent.tsx` is flagged **`[REQUIRES LEGAL REVIEW]`**.
