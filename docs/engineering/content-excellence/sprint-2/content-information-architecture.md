# Cambium Content Information Architecture

> **Status:** Sprint 2 Authoritative Spec · **Baseline:** `0b2e135` · **Solves:** `CNT-IA-01..07`, `CNT-CAN-01,03,14,19,22,25`  
> **Core rule:** Put researcher outcomes on screen, hide verifiable technical proofs inside expandable disclosures, and keep architecture internals in repository docs.

## 1. The Three Disclosure Layers

| Layer | Where it lives | Who needs it | What belongs here | What NEVER belongs here |
| :--- | :--- | :--- | :--- | :--- |
| **On-screen** | Default rendered UI, nav, cards, dialogs, alerts, emails | Every researcher on first scan | Action, status, source attribution, epistemic tier, deadline, recovery step | DB engines (`PostgreSQL`), vector dims (`768-dim`, `1536d`), React patterns (`Optimistic`), transport protocols (`SSE`, `CRDT`, `Socket.IO`), DOM virtualization, uncertified compliance badges |
| **Expandable technical detail** | Collapsed `<details>` drawer, popover, `"View technical details"` panel, info tooltip | Admins, auditors, security reviewers, curious researchers | Hash-chain verification payload/values, SHA-256 file checksum, raw reference ID, exact webhook/API status code, export schema metadata | Fake proofs, mocked hashes (`sha256("")`), marketing prose, stack-version boasting |
| **Docs-only** | `docs/`, API reference, admin runbooks, legal appendices | Developers, institutional IT, evaluators | Next.js/NestJS/TypeORM versions, `3NF`, `HNSW`, `pgvector`, outbox relays, SAML setup walkthroughs, backup/DR procedures, internal route counts | Unverified product claims or customer-facing sales hype |

## 2. Page-Type Content Templates

### 2.1 Public Marketing (`/`, `/about`, `/pricing`, `/contact`, `/status`)
- **Purpose:** Help prospective researchers and institutions understand what Cambium actually does today and start safely.
- **Required on-screen slots:**
  1. Clear headline + 1-sentence value summary (on `/`, **preserve `"Your research world, connected."`** verbatim).
  2. Concise capability blocks describing live features only, with single primary CTA (`"Create free account"`, `"Sign in"`, and no raw `(/route)` text).
  3. Attributed external integrations (`OpenAlex`, `Crossref`, `ORCID`, `Europe PMC`) with reconciled counts only.
  4. Honest plan availability on `/pricing` and preview/unconfigured notices where billing or enterprise features aren't live (`CNT-CAN-04`).
  5. Shared `<Footer />` with single casing standard (`CNT-CAN-24`).
- **Expandable technical detail:** Optional FAQ items explaining data sources, authentication method, or local-draft contact flow.
- **Docs-only:** Full stack architecture, route count (`49` pages, not hero ticker `"57 ENTERPRISE ROUTES"`), embedding models, deployment diagrams, botanical metaphor narrative beyond concise `/about` storytelling.
- **Prohibited:** Unbacked logos/testimonials, fake action buttons (`"Connection Sent ✓"`), SOC-2/HIPAA/SMART IRB/SLA claims without active certification.

### 2.2 Dashboard (`/dashboard`, `/notifications`, `/discover`, `/opportunities`)
- **Purpose:** Triage what changed, what matches the researcher's topics, and what to open next.
- **Required on-screen slots:**
  1. Short route title (`"Research dashboard"`, `"Opportunities"`) + 1-line optional subtitle.
  2. Compact filter/search bar with visible or proper `<label>` (never placeholder-only; `CNT-CAN-21`).
  3. Scannable cards with **title + source/epistemic badge + date/deadline + 1 concrete action**.
  4. Calm connection indicator (`"Live updates on"` / `"Reconnecting"`, never `"Live SSE Active"` / `"SSE Standby"`).
  5. Empty states naming the reason and next step (`"No saved grants match this filter. Clear filters or browse all opportunities."`).
- **Expandable technical detail:** Match criteria breakdown (e.g., matching topic tags or external source query URL), raw sync timestamp.
- **Docs-only:** Crawler schedules, vector indexing details, caching TTLs, query-ranking internals.

### 2.3 Workspace (`/workspace`, `/workspace/upload`, `/lab`, `/reader`, `/agent-reader`, `/messages`)
- **Purpose:** Deep focus for writing, reading, uploading, collaborating, and messaging.
- **Required on-screen slots:**
  1. Document/project title + real save state (`"Saving…"`, `"Saved"`, `"Offline. Saved locally."`).
  2. Primary canvas/editor/reader with quiet toolbars (explicit `aria-label` on icon-only controls; `CNT-CAN-18`).
  3. Honest upload/processing state (`"Uploaded"`, `"Checksum recorded (SHA-256)"`, `"Extracting text…"` instead of `"Air-Gap Checksum Verified"`).
  4. Clear AI disclosure label whenever content is model-generated (`"AI-generated summary"`), linking back to the source passage.
  5. Honest lab/team state distinguishing server-saved members from local previews (`CNT-CAN-10`).
- **Expandable technical detail:** Full SHA-256 checksum string, OCR page warnings, source passage snippet, upload MIME/size details, message transport/session info.
- **Docs-only:** CRDT/Socket.IO locking protocol, disk storage paths, OCR pipeline stages, embedding dimensions, GPU/SLURM roadmaps (omit unbuilt compute claims).

### 2.4 Research Record (`/portfolio`, `/graph`, `/publications`, `/peer-review`, `/compliance`, `/contributions`)
- **Purpose:** Present attributable scholarly records, citation relationships, ethics tracking, and contribution histories with clear provenance.
- **Required on-screen slots:**
  1. Record title, authors, publication/protocol date, and external identifier (`DOI`, `ORCID`, expanded on first use).
  2. Single accurate epistemic tier badge (**Tier 1:** `Verified`; **Tier 2:** `Source-linked` / `Human-reviewed`; **Tier 3:** `Self-reported`; **Tier 4:** `AI-generated` / `Unverified`).
  3. Honest empty/fallback state when external ORCID/DOI lookup fails (never `"Dr. Elena Rodriguez"` or hardcoded `"94% Verified"`; `CNT-CAN-12`).
  4. Concise workflow status for ethics/review (`"Ethics & IRB protocol tracking"`, `"Self-reported / peer review record"`).
- **Expandable technical detail:** Raw JSON/BibTeX metadata, citation export format, retrieval timestamp, full external source URL (with new-tab notice).
- **Docs-only:** Graph rendering architecture, database normalization (`3NF`), CRediT/COPE/IRB taxonomy reference tables, institutional reliance agreements.

### 2.5 Settings / Admin (`/settings`, `/billing`, `/audit`, `/help`)
- **Purpose:** Manage account access, team roles, billing state, audit logs, and support with zero ambiguity.
- **Required on-screen slots:**
  1. Short section header (`"Account"`, `"Team & roles"`, `"Billing"`, `"Audit log"`, `"Help center"`).
  2. Plain confirmation after real persistence (`"Account details saved."`, `"Theme saved."`; never `"to PostgreSQL"` or `"Bioluminescent Botanical"`).
  3. Clear environment state on unconfigured features (`"Billing preview. Payments are not configured."` on `/billing`, local-draft notice on `/help` matching `/contact`; `CNT-CAN-04,06`).
  4. On `/audit`, concise header (`"Audit log"`) + 1-line summary (`"Chronological record of account and workspace actions."`) + `"Check log"` button reporting real hash-chain verification result.
  5. Safe destructive confirmations naming the exact target resource.
- **Expandable technical detail:** Hash-chain entry hashes (`prevHash` / `hash`), raw event JSON payload, HTTP error code + support reference ID, SAML/SSO metadata XML.
- **Docs-only:** RBAC matrix specifications, SHA-256 verification script instructions, PostgreSQL backup/cron runbooks, SLA/procurement terms (once actually offered and approved).

### 2.6 Legal (`/privacy`, `/terms`, `/disclaimer`) `[REQUIRES LEGAL REVIEW]`
- **Purpose:** State binding policies, data-handling practices, disclaimers, and monitored contact addresses clearly.
- **Required on-screen slots:**
  1. Effective date and last-updated date (`Month D, YYYY`).
  2. Plain-language table of contents and short, unambiguous clauses (no hyperbolic intro copy, no tautologies like `"authoritative authorities"`).
  3. Real, monitored contact address once approved by owner/legal (never publish `"[Support or research-data contact email]"`; `CNT-CAN-07`).
  4. Cross-links among `/privacy`, `/terms`, and `/disclaimer`.
- **Expandable technical detail:** Optional version changelog or GDPR/data-subject request summary table *(only when approved by legal)*.
- **Docs-only:** Internal legal review notes, draft redlines, unapproved compliance mappings.
- **Mandatory gate:** Zero edits to legal substance, rights statements, GDPR articles, or regulatory wording without explicit `[REQUIRES LEGAL REVIEW]` sign-off.

## 3. Quick Placement Decision Test

1. **Does every user need this to complete or trust the current step?** → **On-screen** (1 line or short label).
2. **Does only a reviewer, admin, or troubleshooter need it?** → **Expandable technical detail** (collapsed by default).
3. **Does only an engineer, evaluator, or IT architect need it?** → **Docs-only** (remove from UI).
4. **Is the claim not actually implemented or certified in code?** → **Delete it everywhere** (never bury an overclaim in a tooltip or drawer).
