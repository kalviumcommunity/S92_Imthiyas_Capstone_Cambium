# Sprint 2 — API Platform & OpenAPI Contract Standards

- **Single Source of Truth**: `docs/api/openapi.json` (OpenAPI `3.0.0`, version `2.0`, `363` paths, `35` tags) generated offline via `npm --prefix server run openapi:export` with `DataSource.prototype.initialize` stubbed.
- **Metadata Completeness (`DP-API-01`)**: All `9` previously undocumented billing operations (`/billing/{invoices,subscription,cancel}` across 3 route prefixes) now declare `@ApiOperation` summaries (`0` untagged, `0` missing summaries).
- **SDK Decision**: Defer multi-language SDKs, custom CLI, and developer portal SaaS until external partner demand exists and internal/partner/public routes are formally partitioned.
