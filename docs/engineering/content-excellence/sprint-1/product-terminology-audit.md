# Sprint 1 — Product Terminology Audit

> **Baseline Commit:** `0b2e135` · **Existing Standard:** `docs/content/content-quality-standard.md` · **Status:** `VERIFIED` (`#65`, `#69`)

## 1. Cross-App Term Frequency Matrix (`client/{app,components,lib}/`)

| Domain | Observed Term Counts (case-insensitive line hits) | Drift Assessment |
| :--- | :--- | :--- |
| **Container** | `Project` (385) · `Workspace` (363) · `Lab` (208) · `Environment` (41) · `Desk` (38) · `Hub` (11) | **High drift:** 6 overlapping nouns; needs strict `Organization > Workspace > Project` hierarchy |
| **Graph** | `Knowledge Graph` (17) · `Citation Graph` (15) · `Knowledge Constellation` (4) · `Semantic Constellation` (1) | **Policy violation:** prohibited `constellation` terms active |
| **People** | `Scholar` (706) · `Author` (533) · `User` (274) · `Researcher` (206) · `Academic` (154) | **High drift:** needs role-based mapping (`Researcher` UI, `Author` bib, `User` account) |
| **Organization** | `Institution` (487) · `University` (78) · `Organization` (59) · `Organisation` (0) | Consistent US spelling; keep `Institution` canonical |
| **Content** | `Paper` (625) · `Publication` (233) · `Document` (222) · `Artifact` (211) · `Preprint` (122) · `Resource` (89) | Remove `"literature artifacts"` (`CNT-TRM-03`) |
| **Funding & Calls** | `Grant` (465) · `Opportunity` (254) · `Funding` (166) · `CFP` (30) · `Call for Papers` (14) | Standardize: `Opportunity` (umbrella), `Grant` / `CFP` (subtypes) |
| **Teams** | `Request` (170) · `Member` (149) · `Collaborator` (64) · `Invitation` (19) · `Team member` (0) | Distinguish `Member` (RBAC role) vs `Collaborator` (external co-author) |
| **Audit** | `SHA-256` (39) · `Audit Log` (17) · `Audit Trail` (12) · `Activity Record` (3) | Standardize on `Audit Log` / `Hash-Chained Audit Log` (never `Merkle`) |
| **AI Features** | `Neural` (41) · `AI Assistant` (11) · `Agent Reader` (4) · `Research Copilot` (1) | 3 competing names for assistant/reader flows; drop `RAG` in UI chrome |
| **Epistemic / Trust** | `Citation` (450) · `Source` (301) · `Verification` (89) · `Evidence` (59) · `Provenance` (37) · `Validation` (35) · `Retrieval` (26) · `AI-generated` (10) · `Confidence` (8) · `Unverified` (5) · **`Human-reviewed` (0)** | **Severe asymmetry:** certainty claims vastly outnumber honesty/uncertainty labels |

## 2. Verified Terminology Conflicts

| ID | Sev | Location | Existing Term | Conflict / Verifier Ruling | Approved Replacement |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `CNT-TRM-01` | **P2** | `translations.ts:26`, `graph/page.tsx:1125`, `dashboard/page.tsx:520`, `error.tsx:36`, `manifest.json:50` | `"Knowledge Constellation"` | Prohibited by `content-quality-standard.md §2` | `Knowledge Graph` / `Citation Graph` |
| `CNT-TRM-02` | **P1** | `graph/page.tsx:638` | `"Semantic Constellation Explorer"` | Prohibited term in page header | `Citation Graph Explorer` |
| `CNT-TRM-03` | **P2** | `workspace/upload/layout.tsx:6` | `"literature artifacts"` | Prohibited term | `publications` / `papers` |
| `CNT-TRM-04` | **P4** | `grants/page.tsx:68`, `arxiv.crawler.ts:26` | `"Privacy-Preserving Enclaves"` | **Downgraded by verifier:** valid CS research topic (TEE/confidential computing), not container slop | Keep for CS topic; never use for Cambium workspaces |
| `CNT-TRM-05` | **P1** | `translations.ts:33,90+`, `pricing/page.tsx:87`, `PaymentCheckoutModal.tsx:91`, `rag-engine.ts:184` | `"Merkle-verified audit ledger"` / `"Merkle tree"` | No Merkle tree exists in backend (`CNT-CAN-01`) | `Hash-Chained Audit Log` / `Audit Log` |
| `CNT-TRM-06` | **P2** | `translations.ts:27`, `workspace/page.tsx:2458`, `page.tsx:2475` | `"Agent Reader Desk"` vs `"Research Copilot"` vs `"AI Agent Reader"` | Competing feature names | `AI Assistant` / `Document Reader` |
| `CNT-TRM-07` | **P3** | `lab/page.tsx:296`, `LandingMegaNav.tsx:493`, `dashboard/page.tsx:108`, `graph/layout.tsx:6`, `page.tsx:2938` | `Centre`, `centres`, `behaviour`, `visualised` | UK spelling drift | US English (`Center`, `behavior`, `visualized`) |
| `CNT-TRM-09` | **P2** | `client/app/page.tsx:1165` | `"Verified Scholar Node"` | Infrastructure jargon applied to people | `Verified Researcher` (only when OAuth-verified) |
| `CNT-TRM-10` | **P1** | Global (`Verification`: 89 vs `Unverified`: 5 vs `Human-reviewed`: 0) | Epistemic asymmetry | Missing clear uncertainty vocabulary | 4-tier epistemic tags (defined in Sprint 2) |
