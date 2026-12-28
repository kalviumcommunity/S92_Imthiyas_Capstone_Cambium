# Consolidation & Cleanup Plan

| Action | Target Path | Reason |
| :--- | :--- | :--- |
| **Rewrite (P1)** | `README.md` | Replace `627`-line hype/stale README with crisp, accurate ~140-line entry point aligned to `content-quality-standard.md` |
| **Update (P1)** | `docs/README.md` | Reflect archived items and add links to recent engineering programme indexes |
| **Update (P4)** | `.gitignore` | Ignore root `uploads/` and raw `docs/engineering/frontend-excellence/sprint-*/screenshots/*.png` dumps |
| **Archive (`git mv`)** | `docs/LEGACY_DESIGN_INVENTORY.md` → `docs/archive/legacy/` | Unreferenced superseded inventory |
| **Archive (`git mv`)** | `docs/ENTERPRISE_PRODUCTION_CHECKLIST.md` → `docs/archive/legacy/` | Unreferenced; superseded by `docs/audit/PRODUCTION_READINESS_CHECKLIST.md` |
| **Archive (`git mv`)** | `docs/ACADEMIC_DEFENSE_GUIDE.md` → `docs/archive/capstone/` | Unreferenced capstone defense guide (preserved, not deleted) |
| **Archive (`git mv`)** | `docs/FINAL_EVALUATOR_PITCH_DECK.md` → `docs/archive/capstone/` | Unreferenced pitch deck notes (preserved, not deleted) |
| **Archive (`git mv`)** | `docs/Cambium_PRD_Delta_Updates.docx` → `docs/archive/capstone/` | Unreferenced binary delta doc (preserved, not deleted) |
| **Remove** | `docs/viva/` | Empty directory (`0` files, `0` references) |
| **Retain** | `netlify.toml`, `Caddyfile`, `ecosystem.config.js` | Confirmed referenced in docs/systemd |
| **Defer** | `client/public_logo/` & `client/public/public_logo/` | Active runtime `/public_logo/...` route; needs runtime check before dedupe |
