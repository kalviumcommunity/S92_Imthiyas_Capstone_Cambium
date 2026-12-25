# Sprint 1 — Test & Verification Evidence Log

> **Branch:** `engineering/two-sprint-product-transformation` · **Commit:** `f245237`
> **Date:** 2026-12-25 · **Read-Only Guarantee:** `git status --short` returned empty (clean) before report generation. Port `3000` (unrelated local app) was never touched. No secrets, `.env` values, tokens, or passwords inspected or printed.

---

## 1. Executed Read-Only Checks

| Check | Command / Target | Result | Notes |
| :--- | :--- | :--- | :--- |
| Git working tree cleanliness | `git status --short` | `PASS` | Clean (no modified/untracked files outside Sprint 1 report output) |
| Documentation integrity | `node scripts/docs/verify-docs.mjs` | `PASS` | 41 files checked, `0` errors (re-run after writing these 7 reports) |
| Root Jest test suite | `npm run test:jest -- --silent` | `PASS` | `25/25` suites, `153/153` tests passed in `6.23s` |
| Security unit spec | `ws1-security-trust.spec.ts` | `PASS` | `6/6` tests passed (run by `@identity-authz-sec`) |
| GitHub Actions check-runs API | `f245237` run `51627706096` (`ci.yml`) | `FAIL` (1 of 6) | `5` jobs `success`; `Playwright E2E & Accessibility Suite` (`159580514317`) **`failure`** (9m41s: `16:48:34Z–16:58:15Z`, exit code 1); `Docker Multi-Stage Build Quality Gate` `skipped`. Artifact `playwright-report` (`17785489675`, 62 MB) exists. |
| GitHub Actions `release-verify.yml` | Runs on `f245237` (`51627703573`), `ada2da8`, `222c59f`, `4af0152` | `FAIL` | All failed; raw logs require GitHub auth |
| Prior `ci.yml` E2E history | `350e571`, `c782b5c`, `6c98719`, `3642651` | `FAIL` | Consistent E2E job failure across recent commits |
| Live unauthenticated HTTP + Playwright (`1440×900` & `390×844`) | `https://cambium-research.vercel.app` | `PARTIAL` | 17 public routes `200 OK` (zero console/page errors, zero overflow); 28 protected routes `307` → `/sign-in`; **`/institution` = `HTTP 404`**; `/contact` `inputsNoLabel: 6`, `hasMain: false`; `/about` `hasMain: false`; `/` `inputsNoLabel: 1`, `imgsNoAlt: 4`. |
| Landing static asset HEAD check | 6 key images/SVGs on Vercel | `PASS` | `200 OK` for dandelion puffball, Profile.png, monarch butterfly, river delta webp, light/dark SVG logos; `brokenAfterIdle: []`, `unlabeledBtns: []`. |

---

## 2. Explicit `NOT VERIFIED` Exclusions

| Area | Status | Reason |
| :--- | :--- | :--- |
| Exact failing line in CI `Playwright E2E` (`51627706096`) & `release-verify.yml` (`51627703573`) | `NOT VERIFIED` | GitHub Actions raw logs and `playwright-report` artifact `17785489675` require authenticated GitHub access. |
| Authenticated Playwright browser checks on `/dashboard`–`/portfolio` | `NOT VERIFIED` | No production/test credentials used during read-only Sprint 1 audit; port `3000` belongs to another local app. |
| Full `npm --prefix server run test` (70 Vitest files) | `NOT VERIFIED` | Not executed in Sprint 1 read-only audit pass; scheduled for Sprint 2 gate. |
| Local PG16/PG17 catalog parity vs migrations `001`–`019` | `NOT VERIFIED` | No `.env` read, no DB mutations, and no production DB queried. |
| Local backup/restore script execution | `NOT VERIFIED` | Read-only source inspection only (`CAN-14`); CI round-trip test scheduled in Sprint 2 Wave 4. |
| Live OTP / invite email delivery & SAML SSO handshake | `NOT VERIFIED` | No external emails or IdP mutations performed during read-only audit. |
| Real-human usability, NVDA/VoiceOver AT audit, authenticated dark-mode contrast | `NOT VERIFIED` | Cannot be verified by automated agents or unauthenticated checks alone. |

---

## 3. Swarm Audit Trail (Conversation Board)

- `#6` `@product-ux-browser` brief → `#12` findings (`S1-UX-01` – `S1-UX-19`)
- `#7` `@identity-authz-sec` brief → `#11` findings (`S1-SEC-01` – `S1-SEC-12`, role map, RBAC matrix, RLS drift audit)
- `#8` `@backend-db-collab` brief → `#13` findings (`S1-BE-01` – `S1-BE-15`, E2E flow matrix, disconnected endpoints, migration drift)
- `#9` `@reliability-qa` brief → `#14` findings (`S1-QA-01` – `S1-QA-12`, CI diagnosis, backup/infra audit, coverage gaps)
- `#10` `@verifier` brief → `#15` **`SPRINT 1 INDEPENDENT VERIFICATION SIGN-OFF`** (`CAN-01` – `CAN-16`, rejected/downgraded log, Sprint 2 priority order)
