# Sprint 2 — Content Claim & Evidence Register

> **Owner:** `@metadata-claims-owner` · **Status:** `SPRINT 2 SPEC` (Docs only — zero source edits)  
> **Baseline:** `0b2e135` · **Rule:** Every surviving factual claim MUST cite implemented code or attributed external data. UI copy never proves backend capability.

---

## 1. Classification Key

- **`IMPLEMENTED`** — Working code exists in `server/src/` or `client/` fulfilling the claim within stated scope.
- **`PARTIAL`** — Real partial flow exists, but scope/fallbacks limit what may be claimed (copy must reflect exact boundary).
- **`EXTERNAL_API`** — Data originates from a named third-party service/catalog (must be attributed externally; Cambium does not verify third-party accuracy).
- **`REQUIRES_LEGAL_REVIEW`** — Regulatory, privacy, statutory, or legal-disclaimer wording requiring counsel/owner sign-off before shipping changes.

---

## 2. Surviving Factual Claims Registry

| Claim Domain | Permitted User-Facing Claim | Exact Code Evidence (`file:line`) | Classification | Mandatory Boundary / Caveat |
| :--- | :--- | :--- | :--- | :--- |
| **Core Platform** | Connected workspace for discovering literature, grants, calls for papers, and research contacts | `client/app/page.tsx:462-464` · `client/app/(protected)/` (26 routes) · `server/src/modules/` | `IMPLEMENTED` | Preserve hero headline `"Your research world, connected."` Do not claim `"57 enterprise routes"` or `"zero silos"`. |
| **Tech Stack (Docs Only)** | Next.js `16.4.6`, React `19`, NestJS `12.0.1`, TypeORM `1.1.1` | `client/package.json` · `server/package.json` | `IMPLEMENTED` | Engineering docs only — **never** display framework/DB versions to end users (`GlobalRagAssistant.tsx:60`, `maintenance/page.tsx:45`). |
| **Scholarly Literature Search** | Searches external scholarly indexes including OpenAlex (~250M+ works externally cataloged), Europe PMC, and Crossref | `client/app/(protected)/discover/page.tsx` · `server/src/modules/opportunities/` · `server/src/modules/publications/` | `EXTERNAL_API` | Always attribute scale to the **external source** (e.g. `"OpenAlex catalogs 250M+ scholarly works"`). Never claim Cambium itself verified 250M+ papers or quote `240M+` on another page. |
| **Real-Time Messaging & Updates** | Real-time direct messages and live workspace notifications via WebSockets / Server-Sent Events | `server/src/modules/chat/chat.gateway.ts` · `server/src/modules/events/events.service.ts` | `IMPLEMENTED` | Messaging is **authenticated**, **NOT** end-to-end encrypted (`chat-message.entity.ts:29-30` stores plaintext `content: string`). Saving a message = `"Sent"` / `"Saved"`, not `"delivered"` unless delivery ack exists. |
| **ORCID Sign-In & Profile Linking** | Sign in or link your profile using ORCID OAuth 2.0 when ORCID API is reachable | `server/src/modules/auth/auth.service.ts:630-694` | `PARTIAL` | Label `"ORCID linked"` **only** when OAuth succeeded. **Remove** `client/lib/orcid-api.ts:117-125,168-198` fabricated `hIndex: 12` / `"Dr. Elena Rodriguez"` fallback; show honest unavailable/error state instead. |
| **Email OTP Password Reset** | 6-digit password reset verification code sent to registered email (10-minute expiry) | `server/src/modules/auth/auth.service.ts:1180-1215` | `IMPLEMENTED` | Dev/pilot fallback logs to console (`outbox_console`); do not describe password reset as `"two-factor session credentials"`. |
| **Workspace Invitations** | Creates 7-day expiring invitation row in `organization_invites` with SHA-256 token hash | `server/src/modules/auth/settings-security.controller.ts:325-359` | `PARTIAL` | Email delivery depends on configured mail provider (`emailDispatched` boolean). UI must reflect whether email was actually sent vs invite link created. |
| **Audit Logging** | Hash-chained SHA-256 audit log recording event metadata with `previousHash` linking | `server/src/modules/audit/audit.service.ts:46-260` | `PARTIAL` | After Sprint 3 server fix (no prod fake fallback, real payload hash check or honest scope label), call it **`Hash-Chained Audit Log`**. **Never** call it a Merkle tree, immutable ledger, or CA-signed compliance certificate. |
| **File Upload Checksum** | Uploaded PDFs/files stored on server with a recorded SHA-256 file checksum | `client/app/(protected)/workspace/upload/page.tsx:228,491` · `server/src/modules/upload/` | `IMPLEMENTED` | Standard HTTPS upload to server storage. Say `"Checksum recorded (SHA-256)"` — **never** `"Air-Gap Checksum Verified"` or `"Air-Gapped Verification Vault"`. |
| **Peer Review & Contributions** | Tracks peer review records and contributor role assignments (e.g. CRediT 14-role taxonomy); hides confidential review links from third-party viewers | `server/src/modules/contributions/contributions.service.ts:95-120` | `PARTIAL` | Masking exists in code, but **no** external COPE/journal registry API exists. Label `"Self-reported / peer review record"` — **never** `"Cryptographic COPE receipt verified"`. |
| **Ethics / IRB Tracking** | Draft, organize, and track ethics/IRB protocol records and revision status inside the workspace | `client/app/(protected)/compliance/page.tsx` | `PARTIAL` | Generic protocol CRUD only. **No** SMART IRB network integration, **no** OHRP/FDA/HIPAA/Common Rule certification. |
| **Citation Formatting** | Generates BibTeX, APA 7th, and IEEE formatted citations client-side from provided metadata | `client/lib/citation.ts` · `client/components/CitationExportModal.tsx:190` | `PARTIAL` | Format helper only — do **not** call output `"verified BibTeX"` (`citation.ts:3`). Follow `CitationExportModal.tsx:190` honest phrasing (`"unverified locally"`). |
| **Billing & Subscriptions** | Preview pricing tiers and dev-only mock checkout; production blocks paid activation until Stripe Checkout webhooks are configured | `server/src/modules/billing/billing.service.ts:30-46,84-96` | `PARTIAL` | Prod throws `503 ServiceUnavailableException`. Label billing/checkout `"Preview — billing not configured in this environment"`. Zero SLA/TAM/tax/PO receipt promises. |
| **AI Assistant & Search** | AI-assisted summarization, drafting, and semantic search over loaded/retrieved text | `client/components/ai/GlobalRagAssistant.tsx` · `server/src/modules/ai/` · `server/src/modules/assistant/` | `PARTIAL` | AI outputs can be inaccurate (`DisclaimerContent.tsx §3`). Label `"AI-generated"` / `"Drafted from provided text"`; never quote `"99.8%"`, `"VERIFIED BY LLM AUTOCOMPLETE"`, or `"deterministic tensor embeddings"`. |
| **Offline Local Cache** | Optimistic UI updates and browser-side caching for temporary connectivity loss | `client/lib/offline-store.ts` · `client/components/OfflineBanner.tsx` | `PARTIAL` | Say `"Saved locally — syncing when back online"`. Never say `"zero latency"` or expose `"IndexedDB"` / `"Outbox"` in user copy. |
| **Public Contact / Support Draft** | Prepares a local email draft (on `/contact`) or attaches files while ticket submission API is unimplemented | `client/app/contact/page.tsx` · `client/app/(protected)/help/page.tsx:143-160` | `PARTIAL` | `/help` must match `/contact` honest local-draft pattern until a backend ticket endpoint exists. |
| **Legal Pages & GDPR Export** | Privacy Policy, Terms of Service, Scholarly Disclaimer; JSON data export helper | `client/components/legal/{PrivacyContent,TermsContent,DisclaimerContent}.tsx` · `client/app/(protected)/settings/page.tsx:741,804,821` · `client/lib/scholar-export.ts:62` | `REQUIRES_LEGAL_REVIEW` | Do **not** assert legal compliance certification (`"GDPR Article 20 compliant"`, `"NIST SP 800-53"`) without counsel approval. `DisclaimerContent.tsx:18,187` requires owner/legal review. |

---

## 3. Explicitly Prohibited Overclaims (Zero Tolerance in Sprint 3)

| Prohibited Claim / Pattern | Why Prohibited | Affected Baseline Location(s) |
| :--- | :--- | :--- |
| **End-to-end encryption (`E2EE`, `end-to-end encrypted`)** | Chat messages stored as plaintext `content: string` in DB | `messages/layout.tsx:6`, `chat-message.entity.ts:29-30` |
| **Merkle tree / Merkle root / CA-signed immutable ledger** | Flat SHA-256 over colon-joined hashes; no tree proof; no CA | `audit.service.ts:220-250`, `audit/page.tsx:300`, `pricing/page.tsx:87`, `translations.ts:89-90` |
| **Air-gap / air-gapped vault** | Standard HTTPS upload to server filesystem (`uploads/artifacts`) | `workspace/upload/page.tsx:491`, `agent-reader/page.tsx:230` |
| **Regulatory certifications (`SOC-2`, `SOC 2 Type II`, `ISO 27001`, `HIPAA Safe Harbor`, `FDA 21 CFR Part 50`, `Common Rule 45 CFR 46`, `FERPA`)** | Zero third-party audit/cert or backend enforcement (`FERPA` = 0 hits) | `audit/page.tsx:230`, `audit.service.ts:235,248`, `compliance/page.tsx:246,282`, `pricing/page.tsx:90` |
| **SLA, TAM, tax/PO receipts (`99.9% Uptime SLA`, `Dedicated TAM`, `Verified electronic receipts`)** | Production throws `503`; dev mocks `••4242` | `billing/page.tsx:702,726`, `billing.service.ts:33-42,91` |
| **COPE cryptographic receipt API (`Cryptographic COPE receipt verified`)** | Hardcoded literal string; no COPE/journal integration | `contributions.service.ts:107-111`, `PlatformCollageSection.tsx:95` |
| **SMART IRB reliance network / hospital nodes** | Generic CRUD only; hardcoded `MIT COUHES`/`Harvard`/`Stanford` export | `compliance/page.tsx:64-90,252`, `pricing/page.tsx:77,86` |
| **Dedicated GPU / SLURM / MIT SuperCloud clusters** | Zero GPU/SLURM backend code; `localStorage` lab roster | `lab/page.tsx:51-95,212,416`, `pricing/page.tsx:77` |
| **Unbacked scale & certainty stats (`85,000+`, `4.2M biomedical preprints`, `99.8%`, `94% Verified`, `57 ENTERPRISE ROUTES`, `$4.2B`, `18M`, `250K`, `1,482 verified`)** | Hardcoded constants with zero telemetry/DB backing | `page.tsx:555,621`, `graph/page.tsx:644`, `agent-reader/page.tsx:83`, `portfolio/page.tsx:476,1210`, `EcosystemGraph.tsx:10-12` |
| **False AI / metadata claims (`VERIFIED BY LLM AUTOCOMPLETE`, `Sub-20ms LLM Autocomplete`, `1536d`, `deterministic tensor embeddings`, `CrossRef DOI resolution verified` in `setTimeout`)** | Hardcoded or simulated progress UI (`setTimeout`) | `AiAutocompleteCopilotStudio.tsx:138`, `ai-progress-modal.tsx:31,80`, `opengraph-image.tsx:117-118` |
| **False auth/storage claims (`Google Scholar` SSO, `two-factor session credentials`, `permanent verified ledger` in browser memory, `zero latency`)** | Contradicts real OAuth/localStorage/async implementation | `sign-in/layout.tsx:6`, `forgot-password/layout.tsx:6`, `profile/page.tsx:1303,1315`, `translations.ts:74`, `offline-store.ts:5` |
| **Fake `sha256("")`/`"test"`/`"password"` marked `verified: true`** | Well-known empty/test hashes presented as verified datasets | `ProjectDigitalTwinOverview.tsx:128-145`, `audit.service.ts:46` |

---

## 4. Verifier Rulings & Nuances

1. **CS Research Topic Exception (`"privacy-preserving enclaves"`):** Valid technical computer-science terminology (TEE / confidential computing) when describing academic papers, grant topics, or arXiv queries (`arxiv.crawler.ts:26`, `grants/page.tsx:68`). **Do NOT** use `"enclave"` to describe Cambium workspaces or storage.
2. **Dead Code Removal (Sprint 3):**
   - Delete `client/components/landing/EcosystemGraph.tsx` (unmounted; holds `$4.2B Indexed`, `18M Documents`, `250K Verified`).
   - Delete `_unusedOld()` in `client/app/(protected)/portfolio/page.tsx:456` (uncalled; holds `1,482 verified scholarly actions`).
3. **External Proper Title Preservation:** `"Max Planck Resident Scholar Programme"` (`opportunities/page.tsx:339`) — keep verbatim when quoting the official external program name.
4. **Confirmed Clean Absence:** `"pushed to primary database"` has `0` hits at `0b2e135` — no action required.
