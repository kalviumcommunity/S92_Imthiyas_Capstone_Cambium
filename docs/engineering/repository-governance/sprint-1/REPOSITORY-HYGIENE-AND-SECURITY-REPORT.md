# Repository Hygiene & Security Report

- **Sensitive File Scan (`git ls-files`)**: `0` tracked `.env`, `.env.local`, or `.log` files found. Only `server/uploads/artifacts/.gitkeep` matched the pattern.
- **Credential Exposure**: None identified in tracked filename scan (local `.env` remains untracked and ignored). No Git history rewrite required.
- **`.gitignore` Gaps Found**:
  1. Root `uploads/` is **not** ignored (only `server/uploads/artifacts/*` is ignored), causing `uploads/` to appear untracked after running `upload.service.spec.ts`.
  2. Raw local screenshot dumps under `docs/engineering/frontend-excellence/sprint-*/screenshots/*.png` (~58+ untracked PNGs) are not ignored.
- **Largest Tracked Files**: SVG logo assets (`538.5 KB` / `283 KB`), `docs/assets/cambium_hero_preview.png` (`438.1 KB`), `docs/api/openapi.json` (`358.7 KB`), `qa-audit-results.json` (`348.9 KB`), `cambium-botanical-oil-canvas.jpg` (`334.6 KB`), `client/package-lock.json` (`288.6 KB`).
