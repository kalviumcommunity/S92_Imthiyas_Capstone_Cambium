# Cambium Content Quality Standard
## Editorial Guidelines, UX Microcopy Rules & Anti-AI-Slop Gate

---

### Purpose of this Document
This standard governs all user-facing text, labels, messages, documentation, and microcopy across the Cambium Research platform. Every pull request and feature addition must comply with these guidelines.

For detailed reference specifications, see:
- Product glossary & 4-tier epistemic labels: [`docs/engineering/content-excellence/sprint-2/cambium-product-glossary.md`](../engineering/content-excellence/sprint-2/cambium-product-glossary.md)
- Microcopy, email, error & preview patterns: [`docs/engineering/content-excellence/sprint-2/microcopy-pattern-library.md`](../engineering/content-excellence/sprint-2/microcopy-pattern-library.md)
- Metadata & single-URL indexing policy: [`docs/engineering/content-excellence/sprint-2/metadata-standards.md`](../engineering/content-excellence/sprint-2/metadata-standards.md)

---

## 1. Core Principles

1. **Every word must justify its existence**: If an interface element, badge, or sentence can be removed without losing functionality or clarity, delete it.
2. **Demonstrate credibility; never fabricate it**: Never display invented user statistics, fictional institutional affiliations, fake testimonials, unsupported certifications (SOC 2, ISO 27001, HIPAA, FDA, Common Rule compliance), or unsupported security badges.
3. **Restraint over hyperbole**: Avoid exaggerated marketing vocabulary (*"revolutionary"*, *"seamless"*, *"next-generation"*, *"supercharge"*, *"unleash"*).
4. **Contextual utility**: Loading, empty, and error states must explain the actual system event and provide a clear recovery path. Never comment on animations, UI physics, or fictional AI processes.
5. **Human rhythm**: Avoid repetitive em dashes (*"—"*), artificial contrast tropes (*"not just X, but Y"*), raw route leaks (`(/opportunities)`), terminal `//` separators in headings, and symmetrical three-part lists.
6. **US English consistency**: Use US English spelling across all product UI and metadata (`center`, `visualized`, `behavior`, `program`, `organization`), except when quoting official external proper names (for example, `"Max Planck Resident Scholar Programme"`).

---

## 2. Terminology Dictionary

| Concept | Approved Term | Prohibited / Deprecated Terms |
| :--- | :--- | :--- |
| Scholar / User | **Researcher**, **User** (admin/auth), **Author** (bibliographic) | *Academic node*, *intelligence entity*, *scholar agent* |
| Research Work | **Publication**, **Paper**, **Preprint**, **Dataset** | *Literature artifact*, *neural asset* |
| Funding & Calls | **Opportunity**, **Grant**, **Call for Papers (CFP)** | *Frontier bounty*, *monetization node* |
| Organization / Institution | **Organization** (tenant/RBAC), **Institution** (academic affiliation) | *Enclave* (as container), *tenant cell*, *Organisation* (UK) |
| Workspace | **Workspace**, **Project** *(Note: `"privacy-preserving enclaves"` is permitted solely when referring to the external CS research topic)* | *Desk*, *Hub*, *Secure lab cell*, *Air-gapped vault*, *Enclave* (as container) |
| Citation Network | **Citation Graph**, **Knowledge Graph** | *Semantic constellation*, *vascular meristem* (in UI headers), *neural drift* |
| AI Assistant | **AI Assistant** (panel/chat), **Document Reader** (reading view) | *Research Copilot* (competing name), *RAG Copilot*, *Neural intelligence core*, *autonomous reasoning layer*, *deductive synthesis engine* |
| Direct Messaging | **Authenticated direct messaging** | *End-to-end encrypted* (unless client-side E2EE is actually implemented) |
| Audit Trail | **Audit Log**, **Hash-Chained Audit Log** (flat SHA-256 chain) | *Merkle*, *Merkle-verified*, *Merkle Root*, *immutable ledger*, *cryptographic non-repudiation*, *MIT CSAIL CA* |
| File Upload Integrity | **Checksum recorded (SHA-256)** | *Air-Gap Checksum Verified*, *768-dim pgvector indexed*, *1536d Cosine Vector Retrieval* |
| Peer Review Record | **Self-reported / peer review record** | *Cryptographic COPE receipt verified* |
| Ethics & IRB | **Ethics & IRB protocol tracking** (draft template) | *SMART IRB reliance*, *HIPAA/SOC-2 verified*, *OHRP/FDA approved* |
| System Status | **Operational**, **Connected**, **Standby** | *Cryptographically anchored*, *quantum secured*, *intelligence activated*, *database cluster health* |

---

## 3. 4-Tier Epistemic Honesty Rules

Every factual badge, metric, status, or generated output must accurately reflect its verification tier:

1. **Verified**: Confirmed directly by live cryptographic verification, server auth, or an authoritative database state owned by Cambium.
2. **Source-linked / Human-reviewed**: Directly linked to an external primary source (such as a DOI, OpenAlex record, or funder URL) or reviewed by a named human contributor.
3. **Self-reported**: Entered by the user or seeded as a local/sample record without external third-party confirmation (for example, manual contribution records and unverified peer-review notes).
4. **AI-generated / Unverified**: Drafted or inferred by a language model, or simulated in a preview UI. Always instruct users to confirm critical details against the original source.

Never label tiers 2, 3, or 4 as **Verified**. Never display hardcoded sample counts or fallback datasets as live production records.

---

## 4. Prohibited Overclaims Checklist

The following claims are strictly banned unless backed by real, live, auditable implementation and owner/legal approval:
- End-to-end encryption (`E2EE`) on server-stored plaintext messages.
- External compliance certifications (`SOC 2 Type II`, `ISO/IEC 27001`, `HIPAA`, `FDA 21 CFR Part 50`, `NIST SP 800-53`, `OWASP ASVS`) and fake certificate authorities.
- `Merkle` tree / `Merkle Root` claims for a flat SHA-256 hash chain.
- `"Air-gapped"` storage, `"99.8% certainty"`, `"99.9% Uptime SLA"`, `"Sub-20ms LLM Autocomplete"`, `"1536d Cosine Vector Retrieval"`, or `"DOM Virtualization Active"` in user-facing copy.
- Unattributed scale claims (`"250M+ verified"`, `"85,000+ active opportunities"`, `"420+ live grants"`, `"57 enterprise routes"`). Attribute OpenAlex externally when referencing catalog size.
- `"Google Scholar"` SSO (Cambium supports email/password, Google OAuth, and ORCID OAuth).
- Simulated actions framed as completed backend actions (for example, `"Delivered"` without delivery ack, `"Invited to Roster"` when saved only to `localStorage`).
- Exposing internal stack details (`pgvector`, `HNSW`, `IndexedDB`, `Outbox`, `RAG`, `RBAC`, `requestId` camelCase, raw `err.message`) in user-facing text or `aria-label` attributes.

---

## 5. Permitted Exemptions

The following strings are explicitly exempt from automated terminology blocks because they represent legitimate external scholarly topics or official proper titles:
- **`"privacy-preserving enclaves"`** — valid computer science research topic term.
- **`"Max Planck Resident Scholar Programme"`** — official external program title (UK spelling preserved).

---

## 6. The 12-Point Feature Completion Gate

Before any component, layout, email, or API message is merged, its copy must pass all 12 checks:

1. **Purpose**: Does this text serve a genuine user need?
2. **Clarity**: Can the intended researcher understand it immediately?
3. **Specificity**: Does it describe Cambium's actual software capabilities?
4. **Accuracy**: Is every technical claim backed by code and labeled at the correct epistemic tier?
5. **Credibility**: Are all statistics and numbers verifiable or attributed externally?
6. **Naturalness**: Does it read like professional, human-crafted prose?
7. **Concision**: Have filler words, buzzwords, and unnecessary em dashes been removed?
8. **Consistency**: Does it adhere to the Terminology Dictionary and canonical containment hierarchy (`Organization` > `Workspace` > `Project`)?
9. **Accessibility**: Are form labels, route-specific loading `aria-label`s, icon button names, and new-tab notices descriptive (WCAG 2.2 AA / 2.5.3 Label in Name)?
10. **Actionability**: Do buttons and error states describe concrete actions and recovery paths?
11. **US English Spelling**: Does all platform copy use US English spelling (except official external proper names)?
12. **Acronym First-Use Expansion**: Are domain acronyms (`CFP`, `ORCID`, `DOI`, `IRB`, `FAIR`, `CRediT`, `COPE`, `SSO`, `SAML`, `RBAC`) expanded on first visible use per page?
