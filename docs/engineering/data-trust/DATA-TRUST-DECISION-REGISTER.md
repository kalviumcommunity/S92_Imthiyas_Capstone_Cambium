# Data Trust Decision Register

| Decision | Choice | Rejected Alternative | Cost |
| :--- | :--- | :--- | :--- |
| **Provenance storage** | Additive PostgreSQL 16 table `provenance_verification_records` (migration `021`) | Neo4j / dedicated graph DB / Kafka event sourcing | `₹0` |
| **Citation verifier contract** | Additive fields (`epistemicTier`, `verificationScope`, `claimSupportChecked: false`) keeping `verified: true` | Breaking removal of `verified` field | `₹0` |
| **Trust labeling** | Canonical 6-enum (`EpistemicTier`) matching Content Excellence 4-tier model | Invented 0–100 numeric trust score | `₹0` |
| **BibTeX escaping** | Apply existing `escapeLatex()` inside `generateBibtex()` | External LaTeX package dependency | `₹0` |
