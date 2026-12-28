# Code & Folder Changes

- **Zero application source files moved or deleted** during Sprint 2 — all module boundaries, imports, migrations (`001`–`021`), tests (`33` Jest + `13` E2E), and active deploy configs (`render.yaml`, `Dockerfile`, `docker-compose.yml`, `netlify.toml`, `Caddyfile`, `ecosystem.config.js`) preserved intact.
- **Root hygiene edit**: `.gitignore` updated to ignore root `uploads/` and `docs/engineering/frontend-excellence/sprint-*/screenshots/*.png`.
- **Docs folder cleanup**: `5` unreferenced loose files archived with `git mv` into `docs/archive/{legacy,capstone}/`; empty `docs/viva/` removed.
- **Prior uncommitted local fixes still present on branch**: `AN-OBS-01` (Suite 30), `SR-CACHE-01` / `SR-CB-01` (Suite 31), `DP-API-01` / `DP-DX-01` + `openapi.json` (Suite 32), `CR-LEGAL-01` / `CR-TRUST-01` (Suite 33).
