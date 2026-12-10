# Cambium Research — Observability & Audit Events Specification

> **Stage 4.7 Deliverable (`docs/engineering/observability-and-audit-events.md`)**

## 1. Security Audit Event Ledger (`audit_logs`)
- **Logged Events**: Authentication failures & lockouts, credential updates (`changePassword` tokenVersion increment), workspace membership invitations/revocations, department creation, funding state transitions, expense approvals/rejections, and compliance protocol reviews.
- **Safety Invariant**: Audit payloads record `actorId`, `action`, `entityType`, `entityId`, `organizationId`, and `outcome` — strictly excluding plaintext passwords, JWTs, API keys, and raw confidential manuscript text.
- **Chain Integrity**: Sequential SHA-256 chain entries verified in `AuditService` and covered by `tests/unit/06-cryptographic-audit-ledger.spec.ts`.

## 2. Operational Observability & Redacted Diagnostics
- `TelemetryInterceptor` + `AllExceptionsFilter` track request correlation IDs (`X-Request-Id`), HTTP status distributions (`400`/`401`/`403`/`404`/`409`/`429`/`500`), and latency without exposing stack traces to client responses.
- `/observability` UI and `AnalyticsController` platform telemetry endpoints remain gated strictly to `SuperAdmin` (`platform.observe`).
