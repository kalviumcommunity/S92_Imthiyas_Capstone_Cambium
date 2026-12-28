# Documentation Completeness & Accuracy Audit

## Key Findings
1. **Root `README.md` (`627` lines) contained stale/unsupported claims** violating `docs/content/content-quality-standard.md` and `AGENTS.md` §8:
   - References removed `"Kernel 2.4"` label and `"Sub-20ms"` / `"Sub-50ms"` LLM autocomplete latency claims.
   - Lists `https://cambium-api-ufj3.onrender.com/api/docs` as `🟢 Documented` even though Swagger UI is disabled in production (`DP-DX-01`).
   - Uses unsupported figures (`"over 35% of their working hours"`, `"120M+ preprints"`, `"3/3 Quality Gates Passing"`).
   - Lists stale `"23-Route Enterprise Directory"` and `"Gemini 1.5 Flash"` / `"COPE-compliant"` / `"Cryptographic Audit Ledger"` wording.
2. **Hard-Coded Test / Tooling Paths (Do Not Move Without Updating Callers)**:
   - `docs/api/openapi.json` → `Suite 32`, `server/scripts/export-openapi.ts`, CI drift gate.
   - `docs/design/cambium-intro-experience-{audit,specification}.md`, `docs/design/cambium-motion-design-system.md`, `docs/engineering/intro-to-landing-transition.md` → `Suite 18`.
   - `DOC_TARGETS` & `DOC_DIRS` in `scripts/docs/verify-docs.mjs` → `Suite 15`.
3. **Unreferenced Root Loose Files**:
   - `docs/LEGACY_DESIGN_INVENTORY.md` (superseded design inventory).
   - `docs/ACADEMIC_DEFENSE_GUIDE.md`, `docs/FINAL_EVALUATOR_PITCH_DECK.md`, `docs/Cambium_PRD_Delta_Updates.docx` (capstone submission materials; archive safely rather than delete).
   - `docs/ENTERPRISE_PRODUCTION_CHECKLIST.md` (superseded by `docs/audit/PRODUCTION_READINESS_CHECKLIST.md`).
