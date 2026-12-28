# Duplication & Redundancy Report

## Documentation Overlaps
- **Root `docs/*.md` vs subdirectories**: `docs/architecture.md` vs `docs/architecture/`, `docs/security.md` vs `docs/security/`, `docs/testing.md` vs `docs/testing/test-strategy.md`, `docs/deployment.md` vs `docs/operations/deployment-runbook.md`. All referenced root entry points remain in place to prevent breaking `README.md`, `SECURITY.md`, `docs/README.md`, and `verify-docs.mjs`.
- **Superseded Checklist**: `docs/ENTERPRISE_PRODUCTION_CHECKLIST.md` overlaps `docs/audit/PRODUCTION_READINESS_CHECKLIST.md` (unreferenced → archive to `docs/archive/legacy/`).
- **Superseded Inventory**: `docs/LEGACY_DESIGN_INVENTORY.md` (unreferenced → archive to `docs/archive/legacy/`).
- **Empty Directory**: `docs/viva/` (`0` files, `0` references → remove).

## Tracked Asset Duplication (Documented — Deferred for Runtime Check)
- `favicon.svg` (`538.5 KB`) appears in `4` tracked locations (`~2.15 MB` total).
- `favicon-dark.svg` / `cambium-logo-dark.svg` (`283 KB`) appear in `6` tracked locations (`~1.70 MB` total).
- Because `/public_logo/...` is referenced in `HomePageClient.tsx`, `layout.tsx`, `CambiumLogo.tsx`, `theme-provider.tsx`, and `manifest.json` alongside `/public_logo/[...slug]/route`, deduplication is deferred until a dedicated Next.js runtime asset check confirms which copy is canonical.
