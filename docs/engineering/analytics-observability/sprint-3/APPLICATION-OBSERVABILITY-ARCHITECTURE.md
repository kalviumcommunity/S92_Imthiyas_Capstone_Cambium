# Sprint 3 — Application Observability Architecture

- **AI Observability**: `AiObservabilityService` logs tokens (estimated `chars / 4`), estimated USD cost (`$0.00` for offline/fallback calls), latency, retrieval duration, chunk count, citation count, and outcome to `AiTelemetryEvent` (canonical store).
- **Frontend Web Vitals**: `client/components/WebVitalsReporter.tsx` classifies `LCP`, `INP`, `CLS`, and `TTFB` locally on `window.__CAMBIUM_WEB_VITALS__` without paid third-party telemetry.
- **Client Errors**: `POST /api/v1/observability/client-errors` accepts sanitized error boundary payloads with zero PII or tokens persisted.
