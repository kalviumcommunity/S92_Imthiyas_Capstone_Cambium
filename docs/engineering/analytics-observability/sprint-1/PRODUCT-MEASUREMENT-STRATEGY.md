# Sprint 1 — Product Measurement Strategy

- **Canonical Store**: `AnalyticsEvent` (`server/src/modules/analytics/entities/analytics-event.entity.ts`).
- **Actor Classification**: `HUMAN` / `SYSTEM` / `TEST` (`@cambium.test`, `@example.com`, `e2e-*`, `qa-*`, `CAMBIUM_TEST_ACTOR=true`). Only `HUMAN` actors enter product funnels and cohorts.
- **Consent Gate**: Client events require both `x-cambium-analytics-consent: granted` header and database `optionalAnalyticsConsent === true`.
- **Anti-Spoofing**: `BACKEND_AUTHORITATIVE_EVENTS` rejects client-submitted domain events with `ForbiddenException`.
- **PII Hardening (`AN-OBS-01`)**: `sanitizeProperties()` strips sensitive keys after removing `_` and `-`, drops arrays/nested objects, and caps strings at 120 chars via `StructuredLoggerService.scrubString()`.
