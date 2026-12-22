# Seven-Day Execution Schedule (21–27 December 2026)

| Day | Date | Primary Workstream | Tasks | Exit Gate |
|---|---|---|---|---|
| **Day 1** | Mon 21 Dec | Foundation & Setup | Verify Render live redeploy (`14ec559`), create `engineering/excellence-week-transformation` branch, confirm local PG16 + Playwright readiness, assign single-file locks | Branch clean; baseline & env confirmed |
| **Day 2** | Tue 22 Dec | **WS1 — Security, Identity & Trust** | `EW-101`, `EW-102`, `EW-103`, `EW-104`, `EW-105`, `EW-106`, `EW-107` + adversarial regression specs | Zero open P0/P1 auth/privacy/PII defects; Vitest green |
| **Day 3** | Wed 23 Dec | **WS2 — Backend, DB & Distributed Systems** | `EW-201`, `EW-202` (`015` migration), `EW-203`, `EW-204`, `EW-205`, `EW-206` + concurrency/failure tests on PG16 | Migrations idempotent under lock; outbox/queue recovery tested |
| **Day 4** | Thu 24 Dec | **WS3 — Frontend, Product & Workflows** | `EW-301`, `EW-302`, `EW-303`, `EW-304`, `EW-305`, `EW-306` | `client` lint/build clean; bookmarks/compliance/graph/agent-reader fixed; modals accessible |
| **Day 5** | Fri 25 Dec | **WS4 — AI, Research Intel & Data** | `EW-401`, `EW-402`, `EW-403`, `EW-404`, `EW-405` | Crawlers flag fallbacks + retry; semantic fallback & schema check active; PG eval mode added |
| **Day 6** | Sat 26 Dec | **WS5 — QA, SRE, DevOps & DX** | `EW-501`, `EW-502`, `EW-503`, `EW-504`, `EW-505`, `EW-506` + full Playwright E2E run | CI parity, strict smoke test, OpenAPI check, docs synced, E2E results logged |
| **Day 7** | Sun 27 Dec | **Integration & Independent Review** | Independent adversarial diff review, resolve review findings, finalize `final-engineering-report.md`, open coherent PR (merge only if gates pass) | All release gates verified; PR ready / decision recorded |

## Cost & Resource Classification
- **Free:** GitHub Actions, Vitest, Jest, Playwright Chromium, `eslint`, `tsc`, `verify:docs`, `openapi:export`, local PostgreSQL 16.
- **Free with Limits:** Render Starter/Free (`cambium-api-ufj3`), Vercel Hobby (`cambium-research`), Gemini API free tier (optional live eval), Resend free tier.
- **Self-Hosted:** `docker-compose.yml` PG16+pgvector & Redis 7.
- **Paid / Not Justified (Excluded):** Kafka, Kubernetes, managed APM/Sentry paid tiers, OpenAI/Anthropic multi-vendor paid subscriptions, commercial SAML SaaS.
