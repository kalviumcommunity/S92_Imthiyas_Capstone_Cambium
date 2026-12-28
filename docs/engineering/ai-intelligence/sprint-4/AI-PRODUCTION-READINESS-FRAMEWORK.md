# Sprint 4 — AI Production Readiness & Governance

- **Security:** Untrusted snippets delimited in `<untrusted_source_data>`, tool allowlist enforced (`ALLOWED_ASSISTANT_TOOLS`), raw tool errors sanitized (`PO-BE-01`), `SharingService` ACL enforced inside retrieval (`CAN-02`).
- **Privacy:** Canonical `AiTelemetryEvent` logs token/latency/outcome metadata only (no raw prompts, document text, or secrets).
- **Resilience:** Graceful degradation to deterministic offline retrieval/summary; explicit abstention on empty corpus; **no** silent substitution of fabricated facts.
- **Remaining Deferred:** Provider DPA legal review (`[REQUIRES LEGAL REVIEW]`), semantic entailment verifier, and measured production evaluation baseline.
