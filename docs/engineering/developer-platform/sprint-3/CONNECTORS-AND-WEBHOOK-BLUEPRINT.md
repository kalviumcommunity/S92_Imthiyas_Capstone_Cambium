# Sprint 3 — Connectors & Webhook Blueprint

- **Extension Model**: Prefer modular built-ins (Approach A) and typed internal connector contracts (Approach B) for scholarly ingestion, email, storage, AI providers, and SAML/ORCID.
- **Conditional Webhooks (Approach C)**: When external consumers require callbacks, reuse the existing `outbox_event` table and `OutboxRelayService` with HMAC-SHA256 signatures and retry/dead-letter bounds rather than introducing Kafka or RabbitMQ.
- **Explicit Deferral (Approach D)**: No plugin marketplace or arbitrary third-party code execution runtime.
