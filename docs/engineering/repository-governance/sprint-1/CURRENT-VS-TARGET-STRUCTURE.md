# Current vs Target Repository Structure

## Root Directory (Unchanged — Already Clean)
Keep all required source (`client/`, `server/`, `tokens/`), tests (`tests/`), tooling (`scripts/`, `bruno/`), infra (`nginx/`, `.github/`, `render.yaml`, `Dockerfile`, `docker-compose.yml`, `netlify.toml`, `Caddyfile`, `ecosystem.config.js`), and governance entry points (`README.md`, `AGENTS.md`, `SECURITY.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `CHANGELOG.md`).

## `docs/` Hierarchy
- **Before**: `18` loose files at `docs/` root + empty `docs/viva/` + verbose/stale root `README.md` (`627` lines).
- **After (Sprint 2)**:
  - `docs/README.md` — concise master index separating P1 core docs, P2 engineering references, and P3 archive.
  - `docs/archive/legacy/` — holds `LEGACY_DESIGN_INVENTORY.md`, `ENTERPRISE_PRODUCTION_CHECKLIST.md`.
  - `docs/archive/capstone/` — holds `ACADEMIC_DEFENSE_GUIDE.md`, `FINAL_EVALUATOR_PITCH_DECK.md`, `Cambium_PRD_Delta_Updates.docx`.
  - Empty `docs/viva/` removed.
  - Zero empty filler directories added.
  - All test-referenced paths (`docs/api/openapi.json`, `docs/design/*`, `docs/engineering/intro-to-landing-transition.md`, `verify-docs.mjs` targets) preserved intact.
