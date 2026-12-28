# Sprint 2 — Product Funnel Analytics

- **Core Funnel Stages**: `user.signup.completed` → `opportunity.search.completed` → `opportunity.saved` → `workspace.created` / `collaboration.invitation.accepted`.
- **Deduplication**: Backend events enforce `idempotencyKey` lookup and PostgreSQL `23505` conflict handling; funnels count distinct `HUMAN` actors.
- **Institutional Isolation**: `GET /api/v1/analytics/dashboards/institution` restricts callers to `user.organizationId` unless `SUPER_ADMIN`, with `k >= 3` anonymity threshold documented on the endpoint contract.
