---
name: cambium-ux-writing
description: Audits and rewrites UI microcopy, headings, buttons, badges, tooltips, and empty/error states across Cambium Research frontend pages to match Google, GitHub Primer, and Atlassian Content Design standards. Do not use for backend logic, database schemas, or API routes.
---

# Cambium UX Writing & Content Design Audit

Ground every review in `docs/content/content-quality-standard.md` and `AGENTS.md` §8.

## Core Rules
1. **Plain product language:** Replace internal/resume jargon (*MAANG-Grade*, *Compute Matrix*, *Operating Economics*, *Production Tiers*, *Telemetry Fabric*, *Autonomous Kernel*) with direct product terms (*Billing*, *Plans & pricing*, *Usage*, *Search*, *Settings*).
2. **No competitor name-dropping:** Never write *"Notion-grade"*, *"Figma-grade"*, or *"like X"*. Describe what the feature actually does.
3. **Preserve legitimate scholarly & technical terms:** Keep authentic domain vocabulary (`ORCID`, `DOI`, `LaTeX`, `BibTeX`, `APA`, `IEEE`, `CRediT`, `SAML`/`Shibboleth`/`EduGAIN`, `IRB`, `FAIR`, `Quantum ML`, `RAG`, `p-value`).
4. **Action-verb buttons (<4 words):** Use `Upgrade to Pro`, `Contact sales`, `Save changes`, `Create workspace`. Never put prices inside buttons when the price is already displayed right above.
5. **Logical state consistency:** Never show a saved credit card or paid quota on a Free tier, or contradictory status badges.
6. **Uniform units:** Pick one unit per surface (e.g., `AI credits` with one short conversion note: `1 audit ≈ 50 credits`) instead of mixing units without explanation.
7. **Honesty & restraint:** Zero fabricated stats, testimonials, certifications, or repeated filler (*"75% free forever"* repeated across cards).

## Mandatory 2-Step Workflow
1. **Audit first (read-only table):** Output `File | Current Score (/10) | Top 3–5 Real Issues | Proposed Copy-Only Rewrite`.
2. **Apply copy-only edits:** Modify **only** JSX text strings, labels, placeholders, aria-labels where clarifying, and empty/error messages.
   - Do **not** alter CSS/Tailwind classes, layouts, imports, component state, API logic, or SEO `H1`/canonical/metadata unless explicitly requested.
   - Preserve all regression guard invariants (`Suite 20`, `Suite 24`, `Suite 26`, `Suite 33`, `Suite 35`).

## Verification After Edits
```bash
npx --prefix client tsc -p client/tsconfig.json --noEmit
npm run test:jest -- --silent
```
