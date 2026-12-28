# Source Code & Folder Audit

- **Frontend (`client/`)**: Next.js 16.4.6 App Router, React 19, TypeScript, Tailwind CSS. Keep existing structure intact — no cosmetic reorganization.
- **Backend (`server/`)**: NestJS 12.0.1 modular architecture (`28` modules under `server/src/modules/`), TypeORM + PostgreSQL 16 + pgvector, migrations `001`–`021`.
- **Tests (`tests/`)**: `33` root Jest unit suites + `13` Playwright E2E specs (`01`–`13`).
- **Infra Configs Verified Referenced**:
  - `render.yaml` (active API blueprint), `Dockerfile` + `docker-compose.yml` + `nginx/` (container stack)
  - `ecosystem.config.js` (directly invoked by `scripts/systemd/cambium.service`)
  - `Caddyfile` (Strategy C bare-metal/VPS reverse proxy in `docs/operations/deployment-runbook.md`)
  - `netlify.toml` (referenced in `docs/deployment/FRONTEND_DEPLOYMENT_PROOF.md`)
- **Logo Assets Note**: `/public_logo/...` is actively referenced by `HomePageClient.tsx`, `layout.tsx`, `CambiumLogo.tsx`, `theme-provider.tsx`, and `manifest.json`, and served alongside Next.js route `/public_logo/[...slug]/route`. Do not delete `client/public_logo/` or `client/public/public_logo/` without verifying runtime serving parity first.
