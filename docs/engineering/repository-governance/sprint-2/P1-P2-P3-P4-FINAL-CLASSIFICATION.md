# P1 / P2 / P3 / P4 Final Classification

- **P1 (Essential Public Surface)**: Root entry points (`README.md`, `SECURITY.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `AGENTS.md`, `.gitignore`, config/CI), canonical docs (`docs/README.md`, `docs/api/openapi.json`, `docs/architecture.md`, `docs/database.md`, `docs/security.md`, `docs/testing/`, `docs/operations/`), and all required source code (`client/`, `server/`, `tests/`, `scripts/`, `tokens/`, `bruno/`, `nginx/`).
- **P2 (Supporting Engineering Docs)**: Active ADRs, specs, threat models, design docs (`docs/design/`), `docs/submissions/`, and programme summaries linked from `docs/README.md`.
- **P3 (Archived Material)**: `docs/archive/legacy/` (`2` files) and `docs/archive/capstone/` (`3` files). Empty `docs/viva/` removed.
- **P4 (Excluded / Unsafe)**: `.env`, `.env.local`, `*.log`, `node_modules/`, `.next/`, root `uploads/`, and raw PNG dumps under `docs/engineering/frontend-excellence/sprint-*/screenshots/*.png` (ignored via `.gitignore`).
