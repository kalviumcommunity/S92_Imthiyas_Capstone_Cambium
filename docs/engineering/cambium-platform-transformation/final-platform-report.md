# Cambium Research — Final Platform Transformation Report (M01–M03)

**Branch:** `origin/main`  
**Programme Commits:** `4af0152` (Milestone 01) · `222c59f` (Milestone 02) · Milestone 03 (HEAD)  
**Cost Constraint:** **`₹0` additional expenditure** (Next.js 16.4.6 + NestJS 12.0.1 + PostgreSQL 16/pgvector + GitHub Actions free tier + optional Redis/Resend/Gemini)

## 10-Gate Platform Scorecard
| Gate | Status | Evidence |
| :--- | :--- | :--- |
| **1. Architecture Correctness** | `PASS` | Modular monolith with `28` NestJS modules, `50` Next.js routes, `19` additive SQL migrations, `361` OpenAPI paths |
| **2. Security** | `PASS` | `0` high/critical prod npm vulnerabilities (`server`/`client`/root), TOTP 2FA enforcement, `sid` session revocation, invite SHA-256 redemption, `assertResourceAccess`, RLS on all new tables |
| **3. Data Integrity** | `PASS` | Live PG16 parity verified across `001`–`019` (`pg-runtime.pg.spec.ts`), `14/14` core tables checksum-verified in `verify-backup-restore-drill.mjs` |
| **4. Functionality** | `PASS` | Auth (2FA + invites + sessions), Opportunities, Bookmarks, Direct Messaging (PG), Blind Peer Review & CRediT (PG), Settings 2FA/sessions/invites all backed by real APIs |
| **5. Collaboration** | `PASS` | Unified `SharingModule` (expiring SHA-256 links + revocation), `SearchModule` (ACL-first cross-platform), DM notifications, blinded reviewer assignments |
| **6. Reliability** | `PASS` | `IdempotencyInterceptor` `ERR_HTTP_HEADERS_SENT` fixed (`switchMap`), PG fallbacks for idempotency/rate-limits/jobs, live `dbUp`/`dbPingLatencyMs` SLIs & Prometheus metrics |
| **7. Quality** | `PASS` | `76+` Vitest files (`384+` tests), `25/25` Jest suites (`153/153` tests), `52/52` Playwright E2E verified in CI production parity (`next start` + `E2E_STRICT_API=1`) |
| **8. Performance** | `PASS` | Real `EXPLAIN ANALYZE` baseline recorded (`0.015 ms` shares index, `0.031 ms` chat room index, `9.446 ms` FTS on `1,010` opportunities) |
| **9. Deployment** | `PARTIALLY VERIFIED` | Vercel `200 OK`, M01 CI `5/6` green (Playwright in progress at check time), Render free-tier cold start noted |
| **10. Release & Governance** | `PASS` | `verify-docs.mjs` `41` files `0` errors, PR/Issue templates present, milestone reports & rollback playbook documented |

## Explicitly Deferred / Residual Risks (`₹0` Honest Scope)
- **`EW-104` (`xml-crypto`):** Deferred until real university SSO IdP certificates are provisioned.
- **`EW-506` (`@vitest/coverage-v8`):** Deferred to avoid adding an uninstalled devDependency.
- **Stripe Live Billing:** Fails closed with `503` in production until real Stripe secret/webhook keys are configured.
- **Expression `GIN` Index on `research_opportunities`:** Recommended once catalog grows beyond `10,000` rows.
- **Mirror Repo (`personal/main`):** Holds separate PR #62 merge commit (`4af2f25`); sync via GitHub "Sync fork" when desired.
