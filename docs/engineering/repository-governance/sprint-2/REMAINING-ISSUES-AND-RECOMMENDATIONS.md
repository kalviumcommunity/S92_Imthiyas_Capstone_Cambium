# Remaining Issues & Recommendations

1. **Duplicate Logo SVGs (`~3.85 MB`)**: `client/public_logo/` and `client/public/public_logo/` both contain large SVGs (`538.5 KB` / `283 KB`). Deduplicate only after verifying `/public_logo/[...slug]/route` runtime serving in a live Next.js build.
2. **Staged Local Changes Awaiting Approval**: Current branch `engineering/cambium-analytics-observability` holds `5` ready-to-commit workstreams (`analytics-observability`, `scalability-resilience`, `developer-platform`, `commercial-readiness`, `repository-governance`). Recommend committing them in clean grouped commits once approved.
3. **Full Verification Before Production Push**: Run `npm --prefix client run build`, full `npm --prefix server test`, and `npm run test:e2e` before merging to `main` and deploying.
4. **Long-Term Governance Rule**: Keep `README.md` free of latency/scale/marketing claims not backed by measured evidence, and archive superseded plans into `docs/archive/` rather than leaving them at `docs/` root.
