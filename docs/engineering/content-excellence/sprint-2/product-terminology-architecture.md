# Product Terminology Architecture

> **Sprint 2 Reference** · **Owner:** `terms-patterns-owner` · **Baseline:** Sprint 1 Gate 1 (`product-terminology-audit.md`, `content-defect-register.md`)  
> **Scope:** Containment hierarchy, Data-Model ↔ API ↔ UI mapping, `client/lib/i18n/translations.ts` pruning plan (`49/71` unused keys), non-English locale policy, and planned Sprint 3 sync with `docs/content/content-quality-standard.md`.

---

## 1. Canonical Containment Hierarchy

Sprint 1 found 6 competing container nouns (`Project`: 385, `Workspace`: 363, `Lab`: 208, `Environment`: 41, `Desk`: 38, `Hub`: 11). Cambium standardizes on a strict 3-level hierarchy:

```mermaid
flowchart LR
  Org["Organization (tenant, ROR, RBAC, SSO, Billing)"] --> Ws["Workspace (shared team files, docs, settings)"]
  Ws --> Proj["Project (discrete study, proposal, manuscript, grant target)"]
  Org -.-> Dept["Department (optional academic subdivision)"]
  Org -.-> InstLabel["Display label: Institution"]
```

| Level | Canonical Noun | Responsibility | Replaces / Retires |
| :---: | :--- | :--- | :--- |
| **1** | **`Organization`** | Tenant root: institutional identity, `rorId`, departments, SSO/SAML, billing scope, organization-level memberships. Use **`Institution`** in scholarly display copy (e.g., `"Filter by institution"`), reserving `Organization` for admin/RBAC/hierarchy copy. | `enclave`, `tenant cell`, `Organisation` (UK) |
| **2** | **`Workspace`** | Shared collaborative environment for research documents, uploaded files, and workspace preferences. | `Desk`, `Hub`, `Environment`, `Secure lab cell`, `Enclave`, `Scholar OS` (as a container) |
| **3** | **`Project`** | Discrete research effort inside a workspace with its own title, visibility, status, target grant, members, activity log, and documents. | `Lab cell`, `Study node`, `Initiative hub` (use `Lab` only for the `/lab` preview route title until retired or connected to backend) |

**Rule:** Never introduce a 4th synonym (`Desk`, `Hub`, `Cell`, `Enclave`, `Vault`) for any container level. Reserve `"privacy-preserving enclaves"` strictly for external CS research topic titles (`CNT-TRM-04`).

---

## 2. Data-Model ↔ API ↔ UI Mapping

Verified against `server/src/` TypeORM entities and `@Controller(...)` prefixes. Keep internal table/column names stable to avoid breaking migrations; normalize labels strictly at the UI/copy boundary (and DTO docs).

| Canonical UI Term | Backend Entity / Table | Primary API Controller Prefix(es) | Known Drift / Guardrail |
| :--- | :--- | :--- | :--- |
| **Organization** / **Institution** | `Organization` (`organizations`), `Department` (`departments`) | `/api/v1/institution` | Keep `Organization` for tenant/admin copy, `Institution` for scholarly affiliation display. |
| **Member** (org / project) | `InstitutionMembership` (`institution_memberships`), `ProjectMember` (`project_members`) | `/api/v1/institution`, `/api/v1/projects` | Distinguish RBAC `Member` from external bibliographic `Collaborator` / `Author`. |
| **Workspace** | `WorkspaceDocument` (`workspace_documents`), `UploadArtifact.workspaceId` | `/api/v1/projects`, `/api/v1/upload` | Note schema asymmetry: `upload_artifacts` stores `workspace_id` while `workspace_documents` stores `project_id`. Do not expose ID column names in UI copy. |
| **Project** | `GroupProject` (`group_projects`), `ProjectActivityLog`, `WorkspaceComment` | `/api/v1/projects` (`projects`, `api/projects`) | Table `group_projects` stays internal; UI always says **`Project`**. |
| **Opportunity** / **Grant** / **CFP** | `ResearchOpportunity` (`research_opportunities`, `OpportunityType` enum: `Grant`, `CFP`, `Journal`, `Paper`), `Tag` | `/api/v1/opportunities` (`api/research-opportunities`, etc.) | Umbrella = `Opportunity`; subtypes = `Grant`, `Call for Papers (CFP)`, `Journal`, `Paper`. |
| **Publication** / **Paper** / **Preprint** | `ResearchOpportunity` (`type = 'Paper'` \| `'Journal'`), `WorkspaceDocument` (`docType = 'MANUSCRIPT'`) | `/api/v1/opportunities`, `/api/v1/ingestion` | Never say `"literature artifact"`. Attribute external counts to OpenAlex. |
| **Dataset** / **Checksum (SHA-256)** | `UploadArtifact` (`upload_artifacts.sha256_hash`) | `/api/v1/upload` | Label digest `"Checksum recorded (SHA-256)"`, never `"Air-Gap Checksum Verified"`. |
| **User** / **Researcher** / **Account** | `User` (`users`, `UserRole`, `UserAccountStatus`), `ResearchInterest` | `/api/v1/users`, `/api/v1/auth` | Use `Researcher` in scholarly UI, `User` in admin/RBAC, `Account` for auth/security. |
| **Audit Log** (`Hash-Chained Audit Log`) | `AuditLog` (`audit_logs`: `previous_hash`, `current_hash`) | `/api/v1/audit` | `AuditVerificationResult.merkleRoot` is legacy internal field name; UI **must never** say `"Merkle"` (`CNT-CAN-01`). |
| **Self-reported Contribution** | `ResearchContribution` (`research_contributions`) | `/api/v1/contributions` | Backend unconditionally stamps COPE receipt text (`CNT-CAN-08`); UI/API must reframe as `"Self-reported"` / `"Peer review record"`. |
| **Ethics & IRB Protocol** | `ComplianceProtocol` (`compliance_protocols`) | `/api/v1/institution` (`execution-compliance.controller.ts`) | Generic CRUD only; UI says `"Ethics & IRB protocol tracking"`, never `"SMART IRB reliance"` or `"HIPAA/SOC-2 verified"` (`CNT-CAN-03,09`). |
| **Direct Message** | `ChatMessage` (`chat_messages`) | `/api/v1/chat` | DB stores plaintext `content: string`; UI says `"Authenticated direct messaging"`, never `"end-to-end encrypted"` (`CNT-CAN-02`). |
| **AI Assistant** | `AiConversation`, `AiMessage`, `DocumentChunk` (`pgvector` 768-dim) | `/api/v1/assistant`, `/api/v1/ai` | Never expose `RAG`, `pgvector`, `HNSW`, or `"1536d"` in user-facing copy or `aria-label`s (`CNT-CAN-14`, `CNT-A11Y-09`). |
| **Billing** (Preview) | `Subscription`, `Invoice` | `billing.controller.ts` | Prod throws `503` when unconfigured; dev mocks `••4242` (`CNT-CAN-04`). Do not display SLA or tax receipt claims. |

---

## 3. Reconciling `client/lib/i18n/translations.ts` (`49/71` Unused Keys)

Static inspection confirmed **71 English keys** across 6 locales (`en`, `fr`, `de`, `es`, `zh`, `ja`), with **only 7 consumer files**: `opportunities/page.tsx`, `layout.tsx`, `GlobalSidebar.tsx`, `LanguageSelector.tsx`, `MobileNavigation.tsx`, `OfflineBanner.tsx`, and `LanguageContext.tsx`.

- **Used keys (`22`):** `nav.*` (all 14), `opp.title`, `opp.subtitle`, `opp.search_placeholder`, `opp.deadline`, `common.offline`, `common.offline_desc`, `common.sync_now`, `common.language`.
- **Unused keys (`49`):** `opp.*` (14), `comp.*` (15), `lab.*` (10), `audit.*` (6), `common.*` (4).

### Key Action Matrix for Sprint 3

| Namespace | Key Count (Used / Unused) | Required Action | Specific Key Rulings |
| :--- | :---: | :--- | :--- |
| **`nav.*`** | 14 / 0 | **`FIX-TEXT`** | Rewrite: `nav.graph` (`"Knowledge Constellation"` → `"Citation Graph"`), `nav.agent_reader` (`"Agent Reader Desk"` → `"Document Reader"`), `nav.lab` (`"Lab & Compute Cluster"` → `"Lab Workspace (Preview)"` or honest label), `nav.os` (`"Scholar OS & Cadence"` → `"Schedule & Planning"`), `nav.audit` (`"SHA-256 Audit Trail"` → `"Audit Log"`), `nav.data_management` (`"FAIR Data Bridge"` → `"Research Data"`). |
| **`opp.*`** | 4 / 14 | **`WIRE` or `PRUNE`** | Keep & wire real strings on `/opportunities`: `opp.type_all`, `opp.type_grant`, `opp.type_cfp`, `opp.type_journal`, `opp.type_paper`, `opp.fit_score` (rename `"Match Relevance"`), `opp.rolling`, `opp.days_left`, `opp.due_today`, `opp.passed`, `opp.bookmark`, `opp.bookmarked`, `opp.export_citation`, `opp.apply_portal` (pair with new-tab SR notice). Fix `opp.subtitle` to drop `"AI-grounded"` if plain search. |
| **`comp.*`** | 0 / 15 | **`PRUNE` (overclaims) / `REWRITE`** | **Prune:** `comp.optimistic_notice` (`"optimistically with zero latency"`), `comp.reliance` (SMART IRB overclaim), `comp.subtitle` (clinical trials / SMART IRB overclaim). Remaining 12 keys: prune in Sprint 3 unless `/compliance` adopts `useLanguage()`, keeping parity across all 6 locales. |
| **`lab.*`** | 0 / 10 | **`PRUNE`** | **Prune all mocked compute claims:** `lab.compute_quota`, `lab.gpu_hours`, `lab.subtitle` (`CNT-CAN-10`: zero GPU/SLURM backend). Prune remaining unused `lab.*` keys unless `/lab` adopts `useLanguage()`. |
| **`audit.*`** | 0 / 6 | **`PRUNE` / `REWRITE`** | **Prune:** `audit.dom_savings` (`"DOM Virtualization Active"`, `CNT-CAN-19`), `audit.virtualized_stream` (`"10,000"` hardcoded). Rewrite `audit.title` / `audit.subtitle` to drop `"Immutable"` and `"Merkle chain"` (`CNT-CAN-01`) only if wired to `/audit`; otherwise prune all 6. |
| **`common.*`** | 4 / 4 | **`FIX-TEXT` + `PRUNE`** | **Fix used keys:** `common.offline_desc` (remove `"IndexedDB"`), `common.sync_now` (remove `"Outbox"` → `"Sync pending changes"`). Keep `common.online`, `common.filter`, `common.close` if wired globally; **prune** `common.virtualized`. |

### Pruning & Governance Rules
1. **Single source of truth:** Never add a key to `translations.ts` without a live consumer in the same PR.
2. **Atomic key parity:** When removing or renaming a key in `en`, apply the exact key deletion/rename across **all 6 locales** (`en`, `fr`, `de`, `es`, `zh`, `ja`) in the same commit so no dead keys linger.
3. **Zero internal jargon in keys:** New keys must describe user tasks (`common.sync_now` = `"Sync pending changes"`), never storage engines or DOM optimizations.

---

## 4. Policy for Non-English Locales (`fr`, `de`, `es`, `zh`, `ja`)

> **Verification Boundary (`NOT VERIFIED`):** No native-speaker review has been performed on `fr`, `de`, `es`, `zh`, or `ja` copy in Sprint 1 or Sprint 2.

1. **`en` is the canonical source:** Finalize US English copy and terminology first.
2. **Never invent unreviewed domain translations:** Sprint 3 coding agents may **NOT** synthesize new French, German, Spanish, Chinese, or Japanese prose for regulatory, legal, epistemic, or scholarly concepts without native/human review.
3. **Remove objectively false/deprecated jargon across all locales:** When fixing banned/false terms in `en` (`Merkle`, `Knowledge Constellation`, `IndexedDB`, `Outbox`, `zero latency`, `DOM Virtualization`, `SMART IRB`, `GPU quota`), Sprint 3 **must** remove the matching false claim or technical jargon from `fr`/`de`/`es`/`zh`/`ja` — either replacing with a clearly verified neutral equivalent (e.g., falling back to the updated `en` string) or flagging the entry with a `// NEEDS_NATIVE_REVIEW` comment. Falling back honestly to clean `en` is strictly preferable to publishing a false `"Merkle chain"` or `"optimistically with zero latency"` claim in another language.
4. **Update `SUPPORTED_LOCALES[0]` label:** `translations.ts:13` currently says `"English (US/UK)"`; change to `"English (US)"` in Sprint 3 to align with US English policy (`CNT-TRM-07`).

---

## 5. Planned Sprint 3 Sync: `docs/content/content-quality-standard.md`

Sprint 2 does not edit `docs/content/content-quality-standard.md` directly. In Sprint 3, synchronize that file with the following concrete deltas:

1. **Narrow AI Assistant naming:** Update §2 row `"AI Assistant"` to list **`AI Assistant`** as canonical (and `Document Reader` for reading pane), removing `"Research Copilot"` as a competing name (`CNT-TRM-06`).
2. **Fix Audit Trail row:** Standardize on **`Audit Log`** / **`Hash-Chained Audit Log`** and explicitly prohibit `"Merkle"` / `"Merkle-verified"` unless a real Merkle tree implementation ships (`CNT-CAN-01`, `CNT-TRM-05`).
3. **Add `"privacy-preserving enclaves"` exception:** Clarify §2 row `"Workspace"` so academic CS research topics remain valid (`CNT-TRM-04`).
4. **Add 4-Tier Epistemic Honesty summary:** Link directly to `cambium-product-glossary.md` (`Verified`, `Source-linked` / `Human-reviewed`, `Self-reported`, `AI-generated` / `Unverified`).
5. **Add US English & Acronym First-Use rules:** Add checks #11 (US English spelling, except official proper names) and #12 (first-use expansion for `CFP`, `ORCID`, `DOI`, `IRB`, `FAIR`, `CRediT`, `COPE`, `SSO`, `SAML`, `RBAC`) to the editorial gate.
6. **Add Email, Error, and Preview Disclaimer links:** Point PR authors to `microcopy-pattern-library.md` for standard patterns.
