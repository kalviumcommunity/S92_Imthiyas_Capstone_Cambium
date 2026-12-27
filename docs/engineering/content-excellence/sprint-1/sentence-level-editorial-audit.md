# Sprint 1 — Sentence-Level Editorial Audit

> **Baseline Commit:** `0b2e135` · **Status:** `VERIFIED` (`#66`, `#68`, `#69`)

| ID | Sev | Location | Existing Sentence | Editorial Issue | Direction |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `CNT-ED-01` | **P0** | `DisclaimerContent.tsx:187` `[REQUIRES LEGAL REVIEW]` | `"[Support or research-data contact email]"` | Unreplaced template placeholder | Insert real monitored address after legal approval |
| `CNT-ED-02` | **P1** | `GlobalRagAssistant.tsx:60` | `"Next.js 15, React 19, NestJS 10, PostgreSQL 16 pgvector..."` | Stale versions + internal stack leak | Replace with researcher-relevant example snippet |
| `CNT-ED-06` | **P2** | `compliance/page.tsx:321`, `lab/page.tsx:439` | `"Optimistic Update Active"` / `"Optimistic (Instant Update)"` | Engineering pattern exposed as badge | `"Saving…"` / `"Saved"` or remove |
| `CNT-ED-07` | **P2** | `settings/page.tsx:343,442,1495,1687` | `"Account details synchronized to PostgreSQL."` / `"Bioluminescent Botanical (Dark)"` | Database engine & theme codename | `"Account details saved."` / `"Dark"` |
| `CNT-ED-08` | **P2** | `global-error.tsx:163,168,178`, `(protected)/error.tsx:36` | `"Cambium caught an unexpected runtime fault during page orchestration."` / `"Reload System Node"` | Robotic jargon + `"constellations"` | `"Something went wrong loading this page. Your saved work is safe."` / `"Reload page"` |
| `CNT-ED-09` | **P2** | `page.tsx:2458,2461,2609` | `"Follow ideas, not just citations."` | Banned `"not just X"` trope | `"Follow ideas across fields."` |
| `CNT-ED-12` | **P2** | `page.tsx:517`, `about/page.tsx:295,301,613` | `"Get started — it's free"` / `"investigate—not ask you to trust blindly."` | Excessive em dashes & binary contrast | `"Create free account"` / split sentences cleanly |
| `CNT-ED-14` | **P4** | `DisclaimerContent.tsx:18` `[REQUIRES LEGAL REVIEW]` | `"Cambium is an intelligent discovery accelerator... primary authoritative authorities."` | Hyperbole + tautology | `"Cambium is a discovery tool. Confirm critical details with the original publisher or funder."` |
| `CNT-UXW-09` | **P3** | `peer-review/page.tsx:184,219`, `workspace/upload/page.tsx:69,137,168` | `"Unable to load assignments (HTTP ${res.status})."` | Raw HTTP code, no recovery step | Map 401/403/413/5xx to plain recovery guidance |
| `CNT-UXW-11` | **P4** | `command-palette.tsx:93` | `"Curated publications, contribution calender, and metrics"` | Spelling typo (`calender`) + buzzword | `"Publications, activity calendar, and metrics"` |
| `CNT-INV-03` | **P3** | `all-exceptions.filter.ts:38` | `"An unexpected internal error occurred. Reference requestId for diagnostics."` | CamelCase code identifier leaked | `"An unexpected error occurred. Share the reference ID if you contact support."` |
| `CNT-SEO-04` | **P2** | `(auth)/verify-otp/layout.tsx:4` | `"Verify Verification Code"` | Stuttered repetition | `"Verify Code"` |

## Grammar, Spelling & Punctuation
- **US English Drift (`CNT-CAN-24`, P3):** `Help Centre` (`LandingMegaNav.tsx:493`), `Command Centre` (`lab/page.tsx:296`), `R&D centres` (`page.tsx:2938`), `visualised` (`graph/layout.tsx:6`), `behaviour` (`dashboard/page.tsx:108`). *(Keep official proper title `"Max Planck Resident Scholar Programme"` at `opportunities/page.tsx:339` if quoting an external program.)*
- **Apostrophe Consistency:** Straight `'` vs curly `’` mixed in `notifications.service.ts:228`.
- **Casing Drift:** `GlobalSidebar.tsx` uses Title Case while `LandingMegaNav.tsx` uses sentence case; align in Sprint 2 style guide.
