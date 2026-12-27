# Cambium Anti-Slop Editorial Framework

> **Status:** Sprint 2 Authoritative Spec · **Baseline:** `0b2e135` · **Companion:** [content-quality-standard.md](../../../content/content-quality-standard.md)  
> **Baseline debt:** `31` marketing/slop hits · `138` inflated adjectives · `317` internal jargon/meta hits · `129` em-dash lines · `3` `"not just X"` tropes

Every new or edited user-facing string must pass all 8 editorial tests before merge. Examples below are drawn directly from verified Sprint 1 `CNT-CAN-*` defects.

## 1. The 8 Editorial Tests

| # | Test | Question to ask | Fail (actual Cambium defect) | Pass (direction) |
| :--- | :--- | :--- | :--- | :--- |
| **1** | **Specificity** | Does it name the real Cambium action, object, or state instead of vague praise or metaphor? | `"Explore Relational Knowledge Network"` / `"Semantic Constellation Explorer"` (`CNT-CAN-19`, `CNT-CAN-20`) | `"Citation Graph Explorer"` / `"Open citation graph"` |
| **2** | **Evidence** | Can every factual, security, compliance, or numeric claim point to live server code or an attributed external source? | `"end-to-end encrypted scholarly direct messaging"` (`CNT-CAN-02`); `"SOC-2 / HIPAA Safe Harbor"` (`CNT-CAN-03`); `"99.8%"` / `"VERIFIED BY LLM AUTOCOMPLETE"` (`CNT-CAN-05`); `'Cryptographic COPE receipt verified'` (`CNT-CAN-08`); `"Air-Gap Checksum Verified"` (`CNT-CAN-11`) | `"Authenticated direct messaging"`; remove uncertified badges or label `"workflow template"`; `"AI-generated suggestion"`; `"Self-reported / peer review record"`; `"Checksum recorded (SHA-256)"` |
| **3** | **Redundancy** | Does deleting a repeated word, badge, or modifier keep the full meaning? | `"Verify Verification Code"` (`CNT-CAN-23`); `"Password updated successfully."` / `"applied & saved"` (`CNT-CAN-25`); `"primary authoritative authorities"` (`CNT-CAN-26` `[REQUIRES LEGAL REVIEW]`) | `"Verify code"`; `"Password updated."` / `"Theme saved."`; `"original publisher or funder"` (`[REQUIRES LEGAL REVIEW]`) |
| **4** | **User-value** | Does the line help a researcher decide or act, or does it merely brag about engineering internals? | `"Account details synchronized to PostgreSQL."` (`CNT-CAN-14`); `"DOM Virtualization Active"` (`CNT-CAN-19`); `"Optimistic Update Active"` (`CNT-ED-06`); `"57 ENTERPRISE ROUTES · ZERO SILOS"` (`CNT-CAN-13`) | `"Account details saved."`; `"Showing visible entries only"`; `"Saving…"` / `"Saved"`; remove route-count ticker |
| **5** | **Naturalness** | Would a respected colleague say this sentence aloud without sounding like a pitch deck or generated template? | `"Follow ideas, not just citations."` / `"Cambium understands your work — not just your search queries."` (`CNT-CAN-20`); `"high-synergy laboratory groups"`; `"bypass university grant procurement friction"` (`CNT-ED-13`) | `"Follow ideas across fields."`; `"Find papers, grants, and collaborators matched to your topics."`; `"research groups"` |
| **6** | **Differentiation** | Does it describe what *Cambium* actually does rather than generic SaaS slogans any app could paste in? | `"unlock"`, `"empower"`, `"holistic academic impact report"`, `"state-of-the-art"`, `"curated guides"`, `"orchestrating"` (`CNT-ED-13`, `CNT-ED-15`) | `"Import publications from ORCID"`, `"Help guides"`, `"Track grants, deadlines, and drafts in one workspace"` |
| **7** | **Precision** | Does the term match Cambium's exact architecture, role hierarchy, error code, and US English standard? | `"Merkle tree"` / `"Merkle Root Hash"` (`CNT-CAN-01`); `"delivered"` on DB save (`CNT-CAN-22`); `"calender"` (`CNT-CAN-26`); `"Centre"` / `"visualised"` / `"behaviour"` (`CNT-CAN-24`); `HTTP ${res.status}` (`CNT-CAN-22`) | `"Hash-chained audit log"`; `"Saved"` / `"Sent"`; `"calendar"`; `"Center"` / `"visualized"` / `"behavior"`; plain error message with recovery step |
| **8** | **Compression** | Can you say the exact same thing in fewer words with less punctuation and zero decorative wrappers? | `"Cambium caught an unexpected runtime fault during page orchestration."` + `"Reload System Node"` (`CNT-ED-08`); `"Security & Institutional Governance // SOC-2 & HIPAA"` (`CNT-CAN-01`, `CNT-CAN-03`) | `"Something went wrong loading this page. Your saved work is safe."` + `"Reload page"`; `"Audit log"` + `"Activity history and permissions"` |

## 2. CI Grep Blocklist

Run against **user-facing source** (`client/app`, `client/components`, `client/lib`, and `server/src` message strings, excluding `docs/`, tests, comments, and `node_modules`). Split checks into **hard fail** (exit 1) and **editorial review** (warning requiring human justification).

### 2.1 Hard-Fail Blocklist (Must return `0` unexempted hits)

```bash
# Run from repo root (POSIX / GitHub Actions). Adjust path exclusions as needed.
# 1. Previously banned & prohibited terminology (zero tolerance)
rg -n -i --glob '!*.test.*' --glob '!*.spec.*' --glob '!node_modules/**' \
  '(academic node|scholar agent|intelligence entity|literature artifact|neural asset|frontier bounty|monetization node|neural drift|quantum secured|cryptographic anchor|cryptographic momentum ledger|immutable merkle|merkle root|merkle tree|merkle-verified|semantic constellation|knowledge constellation|vascular phloem|seed meristem|living meristem|metabolic sap|verified scholar node)' \
  client/app client/components client/lib server/src

# 2. Unbacked security, compliance, and certainty overclaims (CNT-CAN-01..11)
rg -n -i --glob '!*.test.*' --glob '!*.spec.*' \
  '(end-to-end encrypted|air-gap checksum|cryptographic cope receipt|verified by llm autocomplete|99\.8%|99\.9% uptime sla|soc-2|soc 2 type ii|hipaa safe harbor|fda 21 cfr|common rule \(45 cfr|smart irb reliance|sub-20ms llm|zero latency)' \
  client/app client/components client/lib server/src

# 3. Raw template placeholders, typos, contrast tropes, and raw route CTAs
rg -n -i --glob '!*.test.*' --glob '!*.spec.*' \
  '(\[support or research-data contact email\]|not just [a-z]|calender|\(/opportunities\)|\(/intelligence\)|\(/community\)|\(/dashboard\)|// soc-2|verify verification code|authoritative authorities)' \
  client/app client/components client/lib server/src

# 4. Leaked internal stack / engineering labels in UI copy
rg -n --glob '!*.test.*' --glob '!*.spec.*' \
  '(synchronized to PostgreSQL|saved to PostgreSQL|recorded invitation\(s\) in PostgreSQL|DOM Virtualization Active|Optimistic Update Active|Optimistic \(Instant Update\)|SSE Standby|Live SSE Active|768-dim pgvector|1536d Cosine|Next\.js 15|NestJS 10|Reference requestId for diagnostics|57 ENTERPRISE ROUTES)' \
  client/app client/components client/lib server/src
```

> **Note:** Check regex patterns against actual code comments/internal identifiers during CI wiring in Sprint 3 so internal DB code (e.g., actual `pgvector` SQL files or `chat.gateway.ts` comments) is scoped out while string literals in UI components, layouts, i18n, and backend exception/email strings are caught.

### 2.2 Warning / Editorial Review List (Flag in PR review)

```bash
# Marketing buzzwords, robotic filler, UK spelling drift, and punctuation checks
rg -n -i --glob '!*.test.*' --glob '!*.spec.*' \
  '\b(revolutionary|supercharge|unleash|game-changing|seamless(ly)?|state-of-the-art|synergy|holistic|paradigm|empower|unlock|orchestrat(e|ing|ion)|curated|leverage|successfully|centre|centres|behaviour|visualised|programme)\b' \
  client/app client/components client/lib/i18n

# Em-dash audit (review density; goal: sharp reduction from 129-line baseline)
rg -c '—' client/app client/components client/lib/i18n
```

### 2.3 Explicit Exemptions (Do NOT Flag as Defects)

| Term / pattern | Location | Reason exempted |
| :--- | :--- | :--- |
| `"privacy-preserving enclaves"` | `arxiv.crawler.ts:26`, `grants/page.tsx:68` | Valid computer-science research topic (TEE / confidential computing). Still prohibited for describing Cambium workspaces. |
| `"Max Planck Resident Scholar Programme"` | `opportunities/page.tsx:339` | Official European proper title of an external program. |
| `"real-time"` (for WebSocket chat/events) | `chat.gateway.ts`, `events.service.ts` | Backed by live WebSocket implementation (verified `KEEP` in `content-defect-register.md`). |
| `"~250M+ OpenAlex works"` (attributed) | Single source constant | External OpenAlex corpus attribution when standardized across routes (`CNT-CAN-13`). |
| Legal policy files (`/privacy`, `/terms`, `/disclaimer`) | `DisclaimerContent.tsx` and legal routes | Fixes require explicit `[REQUIRES LEGAL REVIEW]` sign-off before changing published legal meaning. |

## 3. PR Gate Summary

Before merging any Sprint 3+ PR that touches user-facing text:
1. Hard-fail blocklist returns **0** unexempted matches.
2. Warning list hits are either removed or documented in the PR description.
3. Em-dash count on modified files does not increase.
4. Any new trust badge maps to one of the 4 epistemic tiers in [cambium-product-voice-and-tone.md](./cambium-product-voice-and-tone.md).
