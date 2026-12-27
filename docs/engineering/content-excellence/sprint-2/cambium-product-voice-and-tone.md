# Cambium Product Voice & Tone

> **Status:** Sprint 2 Authoritative Spec · **Baseline:** `0b2e135` · **Applies to:** `client/`, `server/` user-facing strings, email templates, and public docs  
> **Companion specs:** [content-style-guide.md](./content-style-guide.md) · [anti-slop-editorial-framework.md](./anti-slop-editorial-framework.md) · [content-information-architecture.md](./content-information-architecture.md)

## 1. Core Voice (Constant Across Cambium)

Cambium speaks like a well-edited research tool: calm, precise, and honest about what the software actually knows. Our audience reads peer-reviewed literature for a living and notices inflated claims immediately.

| Trait | Means | Never means |
| :--- | :--- | :--- |
| **Calm** | Plain statements, steady cadence, no exclamation marks in routine UI or system notices. | Dry bureaucracy, lifeless robot phrasing, or cold detachment when work is at risk. |
| **Evidence-first** | Show where a claim, link, or score comes from. State uncertainty when data is missing, self-reported, or AI-generated. | Unbacked certainty labels (`"99.8% verified"`, `"Server-verified"`), fake receipts, or invented statistics. |
| **Restrained** | Short sentences that name the concrete capability. Let real workflows prove value. | Marketing superlatives (`"revolutionary"`, `"seamless"`, `"state-of-the-art"`), hero ticker boasts, or `"not just X"` contrasts. |
| **Researcher-respecting** | Address scholars as peers doing serious work. Use ordinary domain terms (`researcher`, `publication`, `citation graph`). | Infrastructure jargon for people (`"Verified Scholar Node"`), patronizing tooltips, or internal stack leaks (`PostgreSQL`, `pgvector`, `DOM virtualization`). |

### Preserved Brand Anchor
- **Homepage headline (locked):** `"Your research world, connected."` (`client/app/page.tsx:462-464`). Do not alter this headline in Sprint 3 or follow-up edits. All supporting copy beneath and around it must match the four voice traits above.
- **Botanical metaphor boundary:** Botanical language (such as Cambium's name) belongs on `/about` brand storytelling only. Never use internal metaphors (`"Vascular Phloem"`, `"Seed Meristem"`, `"Living Meristem"`, `"Knowledge Constellation"`) as navigation labels, controls, or system statuses (`CNT-CAN-19`, `CNT-ED-11`).

## 2. Epistemic Honesty Rule

Sprint 1 found severe trust asymmetry (`Verification`: 89 hits vs `Unverified`: 5 vs `Human-reviewed`: 0; `CNT-TRM-10`). Every label that implies trust must reflect the actual check performed in code:

| Tier | Label | When to use | Prohibited substitute |
| :--- | :--- | :--- | :--- |
| **1. Checked** | `Verified` | Only when a cryptographic signature, OAuth handshake, or authoritative registry check actually executed and passed. | `"Air-Gap Checksum Verified"`, `"Cryptographic COPE receipt verified"` |
| **2. Attributed / Reviewed** | `Source-linked` / `Human-reviewed` | An external DOI, ORCID, OpenAlex, Crossref, or Europe PMC link exists (`Source-linked`), or a human reviewer/editor completed a review (`Human-reviewed`), without claiming automated cryptographic validation. | `"Server-verified"`, `"Authoritative proof"`, `"SOC-2 / HIPAA verified"` |
| **3. Self-submitted** | `Self-reported` | User-submitted ethics, contribution, or institutional records not independently verified by an external authority. | `"SMART IRB reliance confirmed"`, `"Cryptographic COPE receipt verified"` |
| **4. Assisted / Open** | `AI-generated` / `Unverified` | Model outputs, OCR drafts, suggestions, or fallback/missing metadata. | `"VERIFIED BY LLM"`, `"99.8%"` hardcoded confidence |

## 3. Situation-Dependent Tone Matrix

Voice stays constant. Tone shifts with the user's stakes, cognitive load, and risk of mistake.

| Context | Tone | Goal | Do | Do not | Cambium example |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Landing** | Confident, clear, grounded | Explain real capabilities without hype; preserve `"Your research world, connected."` | Attribute external data (`OpenAlex`, `Crossref`, `ORCID`); describe actual flows. | Fake action confirmations (`"Connection Sent ✓"` on local state), route-count boasting (`"57 ENTERPRISE ROUTES"`), `"not just X"` lines. | **Good:** `"Discover papers, grants, and collaborators across OpenAlex and Crossref."`<br>**Bad:** `"Follow ideas, not just citations."` |
| **Workspace** | Focused, concise, utilitarian | Keep researchers in their manuscript, dataset, or review without distraction. | Front-load status and next action; hide implementation mechanics. | Badges like `"Optimistic Update Active"` or `"DOM Virtualization Active"`; stack names in toasts. | **Good:** `"Saved."` / `"Saving changes…"`<br>**Bad:** `"Account details synchronized to PostgreSQL."` |
| **Onboarding** | Guiding, direct, realistic | Get a new researcher to one meaningful outcome quickly. | State what each optional step unlocks and let users skip safely. | Empty hype (`"empower your journey"`, `"unlock superpowers"`), fabricated sample profiles (`"Dr. Elena Rodriguez"`). | **Good:** `"Connect ORCID to import your publications, or skip and add them later."`<br>**Bad:** `"Unlock intelligent research orchestration."` |
| **Destructive action** | Serious, specific, unmistakable | Prevent accidental loss of manuscripts, grants, roles, or records. | Name the exact object and whether it is reversible; pair with a specific verb button. | Vague `"Are you sure?"`, generic `"OK"` / `"Confirm"`, or humor. | **Good:** `"Delete draft 'Climate Grant 2027'? This removes the draft and its comments permanently."` · Button: `"Delete draft"`<br>**Bad:** `"Proceed with removal?"` |
| **Error / failure** | Honest, calm, actionable | Explain what failed and give the clearest recovery step. | Translate HTTP codes into plain causes (`401` sign in again, `403` permission needed, `413` file too large); include a support reference ID when available. | Raw `err.message`, `HTTP 500`, camelCase identifiers (`requestId`), or robotic `"runtime fault during page orchestration"`. | **Good:** `"Couldn't save your evaluation. Your session expired. Sign in again to retry."`<br>**Bad:** `"Failed to save evaluation (HTTP 401)."` |
| **Success** | Quiet, brief, factual | Confirm the real state change completed without stealing attention. | Confirm only what the server actually persisted or delivered; drop `"successfully"`. | Fake confirmations (`"Ticket Submitted Successfully"` when discarded, `"delivered"` on DB save only), exclamation marks. | **Good:** `"Password updated."` / `"Draft saved locally. Send it from your email client."`<br>**Bad:** `"Successfully added +50 compute tokens!"` |
| **Security / permissions** | Precise, literal, transparent | Help admins and scholars understand actual access and integrity controls. | Describe exact mechanisms (`hash-chained audit log`, `authenticated direct messaging`, `checksum recorded (SHA-256)`). | Overclaims (`"end-to-end encrypted"`, `"Merkle tree"`, `"air-gap"`, uncertified `"SOC-2 / HIPAA"` badges). | **Good:** `"Messages are protected in transit and accessible to signed-in participants."`<br>**Bad:** `"End-to-end encrypted scholarly direct messaging."` |
| **AI / evidence** | Transparent, humble, verifiable | Make AI assistance inspectable and secondary to primary sources. | Label outputs as AI-generated; link citations back to source passages; flag when retrieval finds nothing. | Pretending AI simulates CrossRef/tensor verification, inventing scores (`"99.8%"`), or claiming zero latency. | **Good:** `"AI-generated summary. Check cited passages in the source PDF before quoting."`<br>**Bad:** `"VERIFIED BY LLM AUTOCOMPLETE (99.8%)."` |
| **Legal** `[REQUIRES LEGAL REVIEW]` | Plain, precise, unambiguous | State rights, limitations, and contacts clearly without tautology or placeholders. | Use short direct sentences; link primary policies; flag every edit for legal sign-off. | Live template placeholders (`"[Support or research-data contact email]"`), hyperbolic fluff (`"intelligent discovery accelerator"`), or unapproved rewrites. | **Good (draft, `[REQUIRES LEGAL REVIEW]`):** `"Confirm funding deadlines and policy terms with the original publisher or funder."`<br>**Bad:** `"primary authoritative authorities"` |

## 4. Tone Checks Before Shipping
1. If a badge claims something is *verified*, *encrypted*, *air-gapped*, *certified*, or *delivered*, can you point to the server code enforcing it right now?
2. Would a PI, lab manager, or journal editor find the sentence credible on first read?
3. If the action is simulated or unconfigured (e.g., billing preview, local email draft), does the copy state that plainly before the user clicks?
4. Does error copy tell the user *what happened* and *what to do next* without exposing internal code identifiers?
