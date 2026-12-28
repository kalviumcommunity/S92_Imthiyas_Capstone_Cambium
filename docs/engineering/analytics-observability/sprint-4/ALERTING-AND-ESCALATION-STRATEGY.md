# Sprint 4 — Alerting & Escalation Strategy

`AlertEvaluatorService` evaluates runtime health deterministically with runbook references:

| Alert ID | Severity Threshold | Runbook |
| :--- | :--- | :--- |
| `ERROR_RATE_HIGH` | WARN `> 3%` (n≥10), CRIT `> 10%` (n≥20) | `RB-OBS-01` |
| `LATENCY_P95_ELEVATED` | WARN `> 750ms`, CRIT `> 2000ms` | `RB-OBS-02` |
| `DB_SATURATION_OR_LOCKS` | WARN `≥ 3` slow queries, CRIT pool `≥ 85%` or locks `≥ 5` | `RB-OBS-03` |
| `QUEUE_BACKLOG_STALE` | WARN age `> 300s` or dead `≥ 1`, CRIT age `> 1800s` or dead `≥ 5` | `RB-OBS-04` |
| `CIRCUIT_BREAKER_OPEN` | WARN when any external breaker is `OPEN` | `RB-OBS-05` |
| `AI_FAILURE_SPIKE` | WARN when fallback/failure `> 25%` (n≥5) | `RB-OBS-06` |
