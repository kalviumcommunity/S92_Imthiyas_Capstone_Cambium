# Milestone 03 — Observability, SLIs, SLOs & Query Performance Baseline

**Cost Impact:** `₹0` (in-process NestJS telemetry + RBAC-gated Prometheus text exposition + PostgreSQL 16 `EXPLAIN ANALYZE`)

## Live Observability Endpoints (RBAC-Gated)
| Endpoint | Format | Purpose |
| :--- | :--- | :--- |
| `GET /health` | JSON | Public liveness + DB/Redis connectivity + `gitSha` |
| `GET /api/v1/telemetry/slis` | JSON | Four Golden Signals + `dbUp` + `dbPingLatencyMs` |
| `GET /api/v1/telemetry/prometheus` | `text/plain; version=0.0.4` | Prometheus scrape (`cambium_http_*`, `cambium_db_up`, `cambium_db_ping_latency_ms`, `cambium_uptime_seconds`) |
| `GET /api/v1/telemetry/otlp/v1/traces` | OTLP JSON | Grafana Tempo / Jaeger compatible trace export |

## Initial Practical SLO Targets (Baseline-Calibrated — No Fabricated Uptime Claims)
- **Availability (`/health`):** Track `cambium_db_up == 1` across active traffic windows (note: Render free-tier spin-down causes ~30–45s cold starts after idle periods).
- **Error Rate:** `< 1%` non-expected `5xx` responses across authenticated API routes (`cambium_http_error_rate_percent`).
- **API Latency (Warm):** `p95 < 500 ms` on standard DB-backed GET endpoints; DB ping `cambium_db_ping_latency_ms < 25 ms` on local/regional PG.

## Real Measured PostgreSQL 16 `EXPLAIN ANALYZE` Baseline (`1,010` Opportunities)
| Query | Plan Node | Execution Time | Notes |
| :--- | :--- | :--- | :--- |
| `research_opportunities` FTS (`'quantum'`, limit 20) | `Seq Scan` (119 rows removed) | `9.446 ms` | Fast at `1k` rows; add expression `GIN` index when catalog exceeds `10k` rows |
| `chat_messages` room pagination (limit 50) | `Index Scan (idx_chat_messages_room_created)` | `0.031 ms` | Uses Milestone 02 composite partial index |
| `notifications` unread count | `Seq Scan` (1 row) | `0.039 ms` | Planner chooses seq scan on tiny table |
| `resource_shares` active lookup | `Index Scan (idx_resource_shares_recipient_active)` | `0.015 ms` | Uses Milestone 02 partial index |
