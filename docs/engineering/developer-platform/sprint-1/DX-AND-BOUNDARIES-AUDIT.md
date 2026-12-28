# Sprint 1 — DX & Architecture Boundaries Audit

- **Actual Stack**: `28` NestJS modules (`server/src/modules/`), `40` files in `bruno/`, `13` root operational `.mjs` verification scripts, offline OpenAPI export (`server/scripts/export-openapi.ts`), port-collision guard (`scripts/check-dev-port.mjs`).
- **Startup Log Honesty (`DP-DX-01`)**: `server/src/main.ts` now derives Swagger UI registration and startup log output from the same `swaggerEnabled` flag (`NODE_ENV !== 'production' || ENABLE_SWAGGER === 'true'`).
- **Boundary Principle**: Keep the modular monolith (`₹0` extra infra); decouple external providers behind internal interfaces only where multiple providers share behavior.
