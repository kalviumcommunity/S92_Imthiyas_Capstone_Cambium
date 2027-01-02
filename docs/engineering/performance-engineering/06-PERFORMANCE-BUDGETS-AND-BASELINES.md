# 06 — Performance Budgets and Baselines

**Document ID:** `CAMBIUM-PERF-06`

| Metric | BEFORE (Local) | AFTER (Local) | Advisory Budget | Status |
| :--- | :---: | :---: | :---: | :---: |
| **Client Emitted JS Chunks** | `105` | **`108`** *(+3 lazy modal chunks)* | Track split progress | Verified |
| **Total Emitted Client JS Bytes** | `3,606,782 B` | **`3,608,727 B`** *(+1,945 B loader overhead)* | `4,000,000 B` | PASS |
| **Largest Single Chunk** | `234,535 B` | **`234,535 B`** | `300,000 B` | PASS |
| **Next.js Static Routes (`client` build)** | `59/59` | **`59/59`** | `59/59` | PASS |
| **Closed Modals Deferred (`discover`/`community`)** | `0 B` deferred | **`~30.3 KB` TSX deferred** | Split closed modals | Verified |
| **Home Page Eager `fetchScholarlyWorks()`** | Fired on mount | **Deferred via `IntersectionObserver`** | Zero below-fold mount fetch | Verified |
| **Prod LCP / INP / CLS / TTFB** | Pending live deploy | Pending live deploy | Deploy `025`–`029` + P2-005/006 first | Pending |

Advisory check script: `node scripts/perf/check-perf-budgets.mjs` (pass `--strict` in CI to fail on budget overrun).
