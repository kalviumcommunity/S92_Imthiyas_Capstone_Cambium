# Complete Repository Inventory (Sprint 1)

- **Audit Date**: 2026-12-28
- **Methodology**: `git ls-files`, `git status --porcelain`, PowerShell recursive directory counts, and reference tracing.
- **Tracked Files (`git ls-files`)**: `1,183`
- **Untracked Summary**: `docs`: `64` (includes `frontend-excellence/sprint-{1,3}/screenshots/` raw PNGs and pending local build docs), `server`: `8`, `tests`: `4`, `client`: `2`, `uploads`: `1` (test output).

## Root Directories
- **Application**: `client/` (Next.js 16.4.6), `server/` (NestJS 12.0.1), `tokens/` (W3C DTCG design tokens)
- **Quality & Tooling**: `tests/` (`33` Jest suites, `13` Playwright E2E specs), `scripts/` (`13` root `.mjs` operational scripts + subdirs), `bruno/` (`40` files)
- **Infrastructure**: `nginx/`, `.github/`, `backups/` (`.gitkeep` only)
- **Documentation**: `docs/` (`374` files across `25` subdirs + `18` loose root files)
- **Local / Excluded**: `node_modules/`, `.next/`, `.vscode/`, `playwright-report/`, `test-results/`, `uploads/` (missing from `.gitignore`)

## Root Files (`23`)
- **Governance / Entry**: `README.md` (`627` lines), `AGENTS.md`, `SECURITY.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `CHANGELOG.md`
- **Build / Test**: `package.json`, `package-lock.json`, `jest.config.js`, `playwright.config.ts`, `.editorconfig`, `.gitignore`, `.gitleaksignore`, `.dockerignore`
- **Environment**: `.env` (local, untracked), `.env.example`, `.env.production.example`
- **Deploy / Infra**: `render.yaml`, `Dockerfile`, `docker-compose.yml`, `netlify.toml`, `Caddyfile`, `ecosystem.config.js`

## `docs/` Subdirectory Counts (`374` total)
- `engineering/`: `227` (`frontend-excellence`: `91`, `content-excellence`: `29`, `cambium-excellence-week`: `19`, `two-sprint-product-transformation`: `8`, `cambium-platform-transformation`: `6`, `data-trust`: `6`, `implementation-execution`: `6`, `ai-intelligence`: `5`, `analytics-observability`: `5`, `commercial-readiness`: `5`, `developer-platform`: `5`, `product-operations`: `5`, `scalability-resilience`: `5`, `audit`: `4`, `platform-excellence`: `2`, `architecture`: `1`, `implementation`: `1`, `release-closure`: `1`)
- `audit/`: `25` · `security/`: `22` · `product/`: `12` · `architecture/`: `10` · `business/`: `9` · `release-engineering/`: `9`
- `content-audit/`: `5` · `deployment/`: `5` · `operations/`: `4` · `quality/`: `4` · `templates/`: `4`
- `assets/`: `3` · `design/`: `3` · `release/`: `3` · `development/`: `2` · `institutional/`: `2`
- `api/`: `1` (`openapi.json`) · `content/`: `1` · `decisions/`: `1` · `features/`: `1` · `overview/`: `1` · `submissions/`: `1` · `testing/`: `1`
- `viva/`: `0` (empty)
- Loose files at `docs/` root: `18`
