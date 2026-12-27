# Sprint 1 — AI-Slop, Buzzword & Redundancy Audit

> **Baseline Commit:** `0b2e135` · **Scope:** `239` files in `client/app`, `client/components`, `client/lib/i18n` · **Status:** `VERIFIED` (`#66`, `#69`)

## 1. Quantitative Baseline Metrics

| Signal | Count at `0b2e135` | Top Offenders / Notes |
| :--- | :---: | :--- |
| **AI-slop / marketing phrase hits** (`curated`, `unlock`, `empower`, `orchestration`, `holistic`, `synergy`, `leverage`, `seamlessly`, `state-of-the-art`, `paradigm`) | **31** | `page.tsx`, `help/page.tsx`, `discover/page.tsx`, `feature-gate-modal.tsx`, `os/layout.tsx` |
| **Inflated adjective hits** (`intelligent`/`intelligence`, `robust`, `comprehensive`, `advanced`, `premier`) | **138** | Route descriptions, hero badges, `TestimonialsSection.tsx` |
| **Internal jargon / meta-commentary hits** (`PostgreSQL`, `pgvector`, `Merkle`, `SHA-256`, `optimistic`, `zero latency`, `constellation`, `meristem`, `vascular`, `bioluminescent`, `quantum`, `WebSocket`, `HNSW`) | **317** | `settings/page.tsx`, `audit/page.tsx`, `translations.ts`, `PlatformCollageSection.tsx`, `maintenance/page.tsx`, `status/page.tsx` |
| **Em-dash lines (`—`)** | **129** | `page.tsx` (`23`), `about/page.tsx` (`13`), `settings/page.tsx` (`10`), `status/page.tsx` (`5`), `dashboard`/`compliance`/`intelligence`/`workspace`/`community`/`portfolio` (`4` each) |
| **`"not just X"` contrast tropes** | **3** | All 3 in `client/app/page.tsx:2458,2461,2609` |
| **Previously banned legacy strings** (`academic node`, `neural drift`, `quantum secured`, `cryptographic anchor`, etc.) | **0** | Clean across `client/{app,components,lib}/` and `server/src/` (keep as CI regression guard!) |

## 2. Key Redundancy & Slop Findings

- **`CNT-ED-09` (P2):** All 3 `"not just X"` tropes in `client/app/page.tsx:2458,2461,2609` (*"Follow ideas, not just citations."*, *"— not just who cited whom."*, *"Cambium understands your work — not just your search queries."*).
- **`CNT-ED-10` (P2):** Marketing clichés (`"high-synergy laboratory groups"`, `"holistic academic impact report"`, `"CURATED VECTORS"`) and raw internal URLs leaked in button labels (`(/opportunities)`, `(/intelligence)`, `(/community)`, `(/dashboard)`).
- **`CNT-ED-11` (P2):** Botanical architecture terms (`Vascular Phloem`, `Seed Meristem`, `LIVING MERISTEM`, `Metabolic Sap`, `Vascular Cambium`) used as interactive UI labels rather than concise brand storytelling on `/about`.
- **`CNT-ED-13` (P2):** Sales/buzzword clutter in `feature-gate-modal.tsx:108` (*"bypass university grant procurement friction"*), `welcome/page.tsx:1107` (*"empower"*), `discover/page.tsx:180,193,2130` (*"comprehensive"*, *"state-of-the-art"*, *"unlock"*), and `os/layout.tsx:6` (*"orchestrating"*).
- **`CNT-ED-15` (P3):** Robotic phrasing: `billing/page.tsx:408,829` (*"intelligence tokens expended"*, *"personal partition"*), `TestimonialsSection.tsx:77`, `help/page.tsx:200,321` (*"curated guides"*).
- **Redundant `"successfully"` (`CNT-UXW-08`, P3):** `settings/page.tsx:1055-1056,1508` (*"applied & saved"*), `billing/page.tsx:201`, `reader/page.tsx:295`, `welcome/page.tsx:1198`.
- **Dead duplicate UI code:** `client/components/landing/EcosystemGraph.tsx` (unmounted; fake stats) and `client/app/(protected)/portfolio/page.tsx:456-480` (`_unusedOld()`). Delete in Sprint 3 so stale copy can never resurface.
