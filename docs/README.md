# Cambium Documentation Directory (docs/README.md)
## The Enterprise Research Operating System
**Authoritative Specifications, Architecture Guides, Security Protocols & API Reference**

---

### Metadata
- **Documentation Suite ID**: `DOCS-CAMBIUM-2026-V2`
- **Product Name**: Cambium Research Platform
- **Lead Architect & Author**: Shaik Mohamed Imthiyas T
- **Status**: `ENFORCED MASTER DOCUMENTATION INDEX`
- **Current Version**: `2.0.0`
- **Repository**: `S92_Imthiyas_Capstone_Cambium`

---

## 1. Core System Specifications & Requirements

| Document | Primary Focus | Key Coverage |
| :--- | :--- | :--- |
| **[`templates/PRD.md`](templates/PRD.md)** | Product Requirements | 32 Functional Requirements (`FR-01` to `FR-32`), 8 Non-Functional Requirements, User Personas (PI, Postdoc, Student, Compliance). |
| **[`product/overview.md`](product/overview.md)** | Product Strategy & Scope | Product pillars, requirements traceability, and user persona mappings. |
| **[`product/00-product-and-system-reconnaissance.md`](product/00-product-and-system-reconnaissance.md)** | Product & System Reconnaissance | Full classification of 49 routes, 30 controllers, entities, and authorization gaps. |
| **[`product/01-personas-and-user-needs.md`](product/01-personas-and-user-needs.md)** | Personas & Role Boundaries | 7 product personas mapped to 10 `UserRole` tiers and 6 `CRediTRole` scopes. |
| **[`product/02-end-to-end-user-journeys.md`](product/02-end-to-end-user-journeys.md)** | End-to-End Journeys (A–L) | Preconditions, validation, authZ, persistence, and failure recovery across all flows. |
| **[`product/03-information-architecture.md`](product/03-information-architecture.md)** | Information Architecture | Role-aware navigation groupings, route consolidation, and direct-URL protection. |
| **[`product/04-design-system-and-interaction-standards.md`](product/04-design-system-and-interaction-standards.md)** | Interaction Standards | Living Materials forms, loading/empty/error states, and WCAG 2.2 AA rules. |
| **[`product/05-workflow-catalogue.md`](product/05-workflow-catalogue.md)** | Workflow State Machines | Finite-state lifecycle guards for accounts, workspaces, institutions, and opportunities. |
| **[`security/authorization-architecture.md`](security/authorization-architecture.md)** | Authorization Architecture | Canonical `Permission` catalog, `PolicyGuard`, and session `tokenVersion` checks. |
| **[`security/role-permission-matrix.md`](security/role-permission-matrix.md)** | Role-Permission Matrix | Authoritative action-by-role permissions (`A`, `O`, `W`, `D`, `I`, `—`). |
| **[`security/tenant-isolation-model.md`](security/tenant-isolation-model.md)** | Tenant Isolation Model | Org, department, `institution_memberships`, workspace, and RLS scoping rules. |
| **[`security/enterprise-security-review.md`](security/enterprise-security-review.md)** | Enterprise Security Review | OWASP ASVS/API security findings and remediation traceability. |
| **[`security/access-control-test-plan.md`](security/access-control-test-plan.md)** | Access Control Test Plan | Adversarial multi-actor IDOR, escalation, and stale-token cases (`ACL-01`..`08`). |
| **[`quality/enterprise-acceptance-test-plan.md`](quality/enterprise-acceptance-test-plan.md)** | Enterprise Acceptance Plan | Verification mapping across Jest, Vitest, Playwright, and security checks. |
| **[`engineering/observability-and-audit-events.md`](engineering/observability-and-audit-events.md)** | Observability & Audit Events | SHA-256 audit logging boundaries and PII-safe operational telemetry. |
| **[`engineering/performance-and-reliability.md`](engineering/performance-and-reliability.md)** | Performance & Reliability | Transactional atomicity, graceful Redis/AI degradation, and indexing. |
| **[`engineering/cambium-enterprise-product-transformation-report.md`](engineering/cambium-enterprise-product-transformation-report.md)** | Transformation Sign-Off Report | Evidence-graded final report (`PASS`/`PARTIAL`) across all transformation gates. |
| **[`engineering/post-remediation-assessment/01-POST-REMEDIATION-ENGINEERING-ASSESSMENT.md`](engineering/post-remediation-assessment/01-POST-REMEDIATION-ENGINEERING-ASSESSMENT.md)** | Maturity Reassessment 002 | Post-Slices 1–8 verification matrix, 22-dimension L0–L5 scores, risk register (`RSK-01`–`RSK-25`), and P2/P3 roadmap (`12` docs). |
| **[`overview/system-overview-and-context.md`](overview/system-overview-and-context.md)** | System Context & Verification Matrix | Capabilities matrix (`VERIFIED` / `PARTIALLY VERIFIED` / `PLANNED`), C4 & sequence diagrams. |
| **[`architecture.md`](architecture.md)** | System Architecture | C4 Container diagrams, Next.js 16 App Router frontend, NestJS 12 backend, PostgreSQL 16 + pgvector (`768`-dim), queue architecture. |
| **[`architecture/adr/README.md`](architecture/adr/README.md)** | Architecture Decisions (ADRs) | Canonical Single Source of Truth ADR index (`ADR 0001` to `ADR 0007`). |
| **[`templates/DESIGN_SYSTEM.md`](templates/DESIGN_SYSTEM.md)** | Living Materials Design System | W3C DTCG Living Materials tokens, Parchment canvas, Canopy green, APCA contrast ratings, and component inventory. |
| **[`design/cambium-intro-experience-audit.md`](design/cambium-intro-experience-audit.md)** | Intro Experience Audit | Phase Zero reconnaissance removing fake kernel telemetry, duplicate `h1`, and canvas loop overhead. |
| **[`design/cambium-intro-experience-specification.md`](design/cambium-intro-experience-specification.md)** | Intro Experience Spec | `Living Research Instrument` palette, wordmark hierarchy, and truthful status design. |
| **[`design/cambium-motion-design-system.md`](design/cambium-motion-design-system.md)** | Intro Motion System | Five-stage `1.85s` GPU choreography timings, reduced-motion handling, and zero-loop rules. |
| **[`engineering/intro-to-landing-transition.md`](engineering/intro-to-landing-transition.md)** | Intro-to-Landing Handoff | Single-route `AnimatePresence` exit, `sessionStorage` skip policy, and Hero metric trigger sync. |
| **[`IMPLEMENTATION_PLAN.md`](IMPLEMENTATION_PLAN.md)** | Engineering Milestones | Phase 1 to Phase 6 engineering milestones, verification gates, and feature traceability. |

---

## 2. Security, Compliance & Governance

| Document | Primary Focus | Key Coverage |
| :--- | :--- | :--- |
| **[`security.md`](security.md)** | Security Policy & Model | STRIDE threat matrix, JWT HttpOnly cookie lifecycle, SAML 2.0 institutional SSO, and SHA-256 cryptographic audit ledger. |
| **[`security/threat-model.md`](security/threat-model.md)** | Threat Model & Controls | STRIDE analysis, OWASP ASVS Level 2 compliance, and zero-trust credentials. |
| **[`audit/SECURITY_AND_RBAC_MATRIX.md`](audit/SECURITY_AND_RBAC_MATRIX.md)** | RBAC Access Control | Method-level role permission matrix across all 10 `UserRole` levels. |
| **[`audit/SECURITY_AUDIT.md`](audit/SECURITY_AUDIT.md)** | Penetration Testing & Audit | Security regression checks, SQL parameterization, Helmet/CSP headers, and rate limiting validation. |

---

## 3. Engineering, Operations & Developer Guides

| Document | Primary Focus | Key Coverage |
| :--- | :--- | :--- |
| **[`code-style.md`](code-style.md)** | Code Quality Standards | Strict TypeScript standards, Next.js App Router rules, React 19 conventions, NestJS dependency injection, and Anti-AI-slop rules. |
| **[`engineering/standards.md`](engineering/standards.md)** | Repository Conventions | Conventional Commits, branch naming discipline, DTO validation, and token adherence. |
| **[`engineering/branching-strategy.md`](engineering/branching-strategy.md)** | Branching Strategy | GitHub Flow specification, semantic branch naming (`feat/`, `fix/`, `docs/`), PR lifecycle, and merge standards. |
| **[`database.md`](database.md)** | PostgreSQL & pgvector Schema | Schema & TypeORM entities (`31` registered entities on `main`), `768`-dim HNSW vector index, GIN FTS, and migrations. |
| **[`api-guide.md`](api-guide.md)** | REST API Reference | Active controller endpoints across Auth, Users, Opportunities, Bookmarks, Community, Projects, Upload, Institution, Performance, and Ingestion. |
| **[`testing/test-strategy.md`](testing/test-strategy.md)** | Unified Test Pyramid | Jest unit suites (`npm run test:jest`), NestJS Vitest suites (`npm --prefix server test`), and Playwright E2E specs. |
| **[`engineering/sprint-05-performance-engineering.md`](engineering/sprint-05-performance-engineering.md)** | Performance & Capacity | Cache architecture, keyset pagination, pgvector indexing, and scalability boundaries. |
| **[`audit/PRODUCTION_READINESS_CHECKLIST.md`](audit/PRODUCTION_READINESS_CHECKLIST.md)** | Deployment Readiness Plan | Canonical prioritized milestones, no-go gates, verification evidence, environment checks, and rollout sequence. |
| **[`operations/deployment-runbook.md`](operations/deployment-runbook.md)** | Operational Deployment | Multi-environment deployment runbooks and orchestration blueprints (Render, Vercel, Docker Compose). |
| **[`operations/operational-runbooks-and-troubleshooting.md`](operations/operational-runbooks-and-troubleshooting.md)** | Incident Runbooks (10 Scenarios) | Triage, diagnostics, recovery & verification across deployment, DB pool, OAuth/SAML, Gemini & backup restores. |
| **[`development/local-setup-and-architecture-guide.md`](development/local-setup-and-architecture-guide.md)** | DevEx & Extension Guide | Prerequisites, reproducible local setup, and step-by-step developer guides for frontend, API, DB & jobs. |
| **[`development/agent-and-ai-development-guide.md`](development/agent-and-ai-development-guide.md)** | AI & Agent Guidelines | Spec precedence, AI/RAG safeguards, prompt delimiting, and deterministic fallback contracts. |
| **[`product/researcher-and-admin-user-guide.md`](product/researcher-and-admin-user-guide.md)** | Researcher & Admin User Guide | End-to-end scholar workflows plus honest inventory of administrative capabilities & manual gaps. |
| **[`product/authentication-experience-audit.md`](product/authentication-experience-audit.md)** | Authentication Audit | Phase Zero reconnaissance of `(auth)`, OAuth/ORCID/SAML honesty, dark mode, and recovery gaps. |
| **[`product/authentication-experience-design.md`](product/authentication-experience-design.md)** | Auth Design & Motion Spec | Editorial split-layout, `CambiumAuthNetwork` finite choreography, and Living Materials theme parity. |
| **[`product/authentication-workflow-specification.md`](product/authentication-workflow-specification.md)** | Auth Workflow Spec | Redirect preservation, provider scoping, coordinator recovery, and `POST /api/v1/auth/change-password`. |
| **[`product/authentication-accessibility-and-qa.md`](product/authentication-accessibility-and-qa.md)** | Auth Accessibility & QA | WCAG 2.2 AA checklist, `320×568`–`1920×1080` responsive verification, and test coverage ledger. |
| **[`institutional/institutional-readiness-package.md`](institutional/institutional-readiness-package.md)** | Institutional Readiness Brief | Pilot onboarding, security/privacy boundary disclosures, availability model, and evaluator scenarios. |
| **[`institutional/technical-viva-and-demo-script.md`](institutional/technical-viva-and-demo-script.md)** | Technical Viva & Demo Script | Live feature demo sequence and grounded architectural trade-off Q&A. |
| **[`DISASTER_RECOVERY_PLAYBOOK.md`](DISASTER_RECOVERY_PLAYBOOK.md)** | Reliability & Recovery | Backup/restore scripts (`backup-db.mjs` / `restore-db.mjs`), failover procedures, and data integrity verification. |

---

## 4. Content Quality & Editorial Standards

| Document | Primary Focus | Key Coverage |
| :--- | :--- | :--- |
| **[`content/content-quality-standard.md`](content/content-quality-standard.md)** | Content Quality Standard | Prohibition of generic marketing hype, decorative buzzword badges, unsupported statistics, and fabricated quotes. |
| **[`CONTRIBUTIONS_POLICY.md`](CONTRIBUTIONS_POLICY.md)** | Contribution & Attribution | CRediT contributor taxonomy mapping, pull request guidelines, and authorship verification protocols. |

---

## 5. Engineering Programme Records & Archive

| Folder | Purpose |
| :--- | :--- |
| **[`engineering/data-trust/README.md`](engineering/data-trust/README.md)** | Data lifecycle, BibTeX escaping, epistemic tier & migration `021` provenance record. |
| **[`engineering/ai-intelligence/README.md`](engineering/ai-intelligence/README.md)** | AI capability audit, embedding-model segregation (`AI-RET-01`), and eval dataset guards. |
| **[`engineering/analytics-observability/README.md`](engineering/analytics-observability/README.md)** | Measurement strategy, PII-scrubbing sanitizer (`AN-OBS-01`), and alert thresholds. |
| **[`engineering/scalability-resilience/README.md`](engineering/scalability-resilience/README.md)** | Multi-tier cache status (`SR-CACHE-01`), circuit-breaker cooldown (`SR-CB-01`), and scaling triggers. |
| **[`engineering/developer-platform/README.md`](engineering/developer-platform/README.md)** | OpenAPI completeness (`DP-API-01`), Swagger log honesty (`DP-DX-01`), and connector blueprint. |
| **[`engineering/commercial-readiness/README.md`](engineering/commercial-readiness/README.md)** | Commercial reality baseline, disclaimer cleanup (`CR-LEGAL-01`), and preview tier honesty (`CR-TRUST-01`). |
| **[`archive/`](archive/)** | Archived superseded checklists/inventories (`legacy/`) and capstone presentation materials (`capstone/`). |

---

## 6. Verification Commands Quick Reference

```bash
# Frontend build & type check
npm --prefix client run build

# Backend compilation & type check
npm --prefix server run build

# Backend Vitest unit test suites
npm test

# Root Jest contract test suites
npm run test:jest

# Execute Playwright E2E smoke tests
npm run test:e2e
```
