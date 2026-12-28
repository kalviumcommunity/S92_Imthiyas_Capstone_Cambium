# Final Repository Structure

```text
├── client/        # Next.js 16.4.6 App Router frontend (unchanged layout)
├── server/        # NestJS 12.0.1 API (28 domain modules, migrations 001-021)
├── tokens/        # W3C DTCG Living Materials tokens
├── tests/         # 33 Jest unit suites + 13 Playwright E2E specs
├── scripts/       # Operational, verification, backup/restore, and docs integrity scripts
├── bruno/         # Declarative API collection (40 files)
├── nginx/         # Optional container reverse proxy config
├── backups/       # Local backup directory (.gitkeep only)
├── docs/
│   ├── README.md          # Master index (updated with programme records & archive)
│   ├── api/openapi.json   # Offline-generated OpenAPI 3.0 spec (363 paths)
│   ├── archive/
│   │   ├── capstone/      # Preserved unreferenced capstone defense/deck/delta files
│   │   └── legacy/        # Preserved superseded checklists & inventories
│   └── ...                # Curated active architecture, product, security, ops & engineering docs
└── README.md      # Concise, truthful P1 repository entry point
```
