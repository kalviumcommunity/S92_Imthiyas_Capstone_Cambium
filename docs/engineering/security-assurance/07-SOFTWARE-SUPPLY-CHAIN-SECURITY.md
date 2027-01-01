# 07 — Software Supply-Chain Security

**Document ID:** `CAMBIUM-SEC-ASSURANCE-07`

## 1. Verified CI & Workflow Controls

| Control | Implementation | Status |
| :--- | :--- | :---: |
| **Minimal workflow permissions** | `permissions: contents: read` at top level across `ci.yml`, `release-verify.yml`, and `archive-expired-grants.yml`. | Verified |
| **Trigger safety** | No `pull_request_target` triggers anywhere. | Verified |
| **SHA-pinned GitHub Actions** | All actions across `ci.yml` and `release-verify.yml` are pinned to 40-char commit SHAs (with `# vX` comments). | Verified |
| **Secret scanning** | Gitleaks OSS CLI `v8.21.2` downloaded with SHA-256 checksum verification scanning full git history (`fetch-depth: 0`) in `ci.yml:249-255`. | Verified |
| **Dependency auditing** | `npm audit --omit=dev` runs across `client`, `server`, and root in `ci.yml:268-275`. | Verified |
| **Cron & shell quoting** | `archive-expired-grants.yml` requires `https://` before sending `X-Cambium-Cron-Key`; `release-verify.yml` updated in P2-005 to use a quoted Bash array (`"${ARGS[@]}"`). | Verified |
| **Docker build checks** | `ci.yml` builds `./server/Dockerfile`, `./client/Dockerfile`, **and now `./nginx/Dockerfile`** (`nginx/.dockerignore` added). | Verified |
| **SBOM feasibility & export** | Added advisory `npm sbom --omit=dev --sbom-format cyclonedx` export + artifact upload (`cambium-cyclonedx-sbom`) in `ci.yml`. | Added (advisory) |
| **Dependabot config** | Added `.github/dependabot.yml` covering root, `/client`, `/server`, and `github-actions` weekly. | Added |
| **Render build safety** | Updated `render.yaml:14,76` to `npm ci --include=dev && npm run build` so `NODE_ENV: production` does not strip build-time `devDependencies` (`tsc`, Tailwind, etc.). | Fixed |

## 2. Open Supply-Chain Follow-Ups

| Item | Evidence | Recommended Action |
| :--- | :--- | :--- |
| **Move `@types/*` & `typescript` to `devDependencies`** | `server/package.json:37-41,59` (`@types/node` `^26.5.0`, `typescript` `^7.0.2`) | Now safe **after** `render.yaml` `--include=dev` lands; execute together with `npm --prefix server install --package-lock-only` in an atomic PR so lockfile stays in sync. |
| **`@scarf/scarf@1.4.0` prod install script** | `server/package-lock.json:1181` (telemetry postinstall) | Audit transitive parent & consider `npm` allowlist/disable or `--ignore-scripts` policy in container runtime. |
| **No Trivy/Grype image CVE scan** | `ci.yml` `container-verification` | Add free OSS Trivy scan once Docker CI runner budget/pinning SHA is approved. |
| **Floating Docker base image tags** | `node:20-alpine`, `nginx:1.27-alpine`, `pgvector/pgvector:pg16`, `redis:7-alpine` | Pin `@sha256:` digests with Dependabot docker updates. |
| **`release-verify.yml` decoupled from `ci.yml`** | `release-verify.yml:19-21` | Gate `v*` tag verification on passing `ci.yml` status check. |
| **`docker-compose.yml` `DB_SSL` mismatch** | `docker-compose.yml:74` (`DB_SSL: "false"`) vs `scripts/lib/db-tls.mjs` | Document local-only override or enable TLS on compose Postgres container. |
| **Root `Dockerfile` omits `scripts/` & `src/database/`** | `Dockerfile:29-31` vs `server/Dockerfile:42-43` | Align root `Dockerfile` with `server/Dockerfile` if root image is used. |
| **Zero `devDependencies` audit** | `ci.yml:269-275` uses `--omit=dev` | Add advisory full-tree `npm audit` report (build/test deps like `vitest`, `jest`, `playwright`, `eslint`). |
