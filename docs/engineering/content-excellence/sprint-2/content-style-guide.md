# Cambium Content Style Guide

> **Status:** Sprint 2 Authoritative Spec · **Baseline:** `0b2e135` · **Applies to:** All UI strings, metadata, emails, error messages, and documentation  
> **Reference foundations:** Adapted from principles in Google Developer Documentation Style Guide (task clarity, active voice), GitHub Primer Content (product honesty, action-oriented UI), Atlassian Design System (concision, tone shifting), and GOV.UK Style Guide (plain language, front-loaded meaning). Adapted for Cambium's calm, evidence-first academic voice without copying any external brand voice.

## 1. Language & Spelling Standard (US English)

Standardize all Cambium-authored copy on **US English** (`CNT-CAN-24`, `CNT-TRM-07`).

| Use (US English) | Do not use (UK drift) | Observed Sprint 1 drift |
| :--- | :--- | :--- |
| `Center`, `centers` | `Centre`, `centres` | `LandingMegaNav.tsx:493`, `lab/page.tsx:296`, `page.tsx:2938` |
| `behavior` | `behaviour` | `dashboard/page.tsx:108` |
| `visualized`, `organization`, `analyze` | `visualised`, `organisation`, `analyse` | `graph/layout.tsx:6` |
| `program` | `programme` | General copy |
| `calendar` | `calender` | `command-palette.tsx:93` (`CNT-CAN-26`) |
| `catalog`, `color`, `labeled`, `canceled` | `catalogue`, `colour`, `labelled`, `cancelled` | Mixed across UI |

- **Proper-title exception:** Preserve official external spelling when quoting an external organization or grant title verbatim (e.g., `"Max Planck Resident Scholar Programme"` at `opportunities/page.tsx:339`).

## 2. Capitalization

| Surface | Rule | Example |
| :--- | :--- | :--- |
| UI chrome, nav links, tabs, buttons, form labels, badges, alerts, tooltips, section headings | **Sentence case** (including paired descriptive headings like `Audit log and permissions`) | `Save changes`, `Citation graph`, `Help center`, `Team & roles`, `Audit log and permissions`, `Check log` |
| Proper product, brand, and named module titles | **Title Case** (use only when referencing the formal product/module name standalone) | `Cambium`, `OpenAlex`, `Crossref`, `Research Workspace`, `Audit Log` (standalone formal module name) |
| Eyebrow / micro-labels | **Avoid forced ALL-CAPS** for long phrases; keep short (`1–3` words) if styled uppercase via CSS rather than typed uppercase in source strings. | Source string `"Paper discovery"` rendered with CSS `uppercase` if needed |
| Email & page `<title>` | Match `client/app/layout.tsx:58` template (`%s · Cambium Research`) with sentence-case route title; never stutter (`"Verify code"`, not `"Verify Verification Code"`; `CNT-SEO-04`). | `Sign in · Cambium Research` |

- Align `GlobalSidebar.tsx` and `LandingMegaNav.tsx` on **sentence case** for navigation links and shared footer links (`CNT-CAN-24`).

## 3. Voice, Verbs & Concision

- **Active voice:** Say who performs the action (`"Sign in to save this grant"`, not `"Grant saving requires authentication"`). Use passive voice only when the actor is unknown or irrelevant (`"Checksum recorded"`).
- **Direct verbs on buttons:** Pair verb + object (`"Delete draft"`, `"Export citations"`, `"Copy link"`, `"Reload page"`). Avoid bare `"OK"`, `"Submit"`, `"Manage"` (if dead or vague), or `"Click here"`.
- **Drop filler:** Cut `"successfully"`, `"please note that"`, `"in order to"`, `"applied & saved"`, `"various"`, `"simply"`, and `"just"`.
- **No raw routes in CTAs:** Never append `(/opportunities)` or `(/dashboard)` inside button labels (`CNT-CAN-20`).
- **Accessible link & icon parity:** Visible button text must appear inside `aria-label` (WCAG 2.5.3 Label in Name, `CNT-CAN-18`). Icon-only buttons require concise action labels (`"Close menu"`, `"Remove collaborator"`). Mark external `target="_blank"` links with `(opens in new tab)` visibly or for screen readers (`CNT-CAN-21`).

## 4. Punctuation & Typography

| Element | Rule | Example |
| :--- | :--- | :--- |
| **Em dash (`—`)** | **Restrained.** Prefer a period, comma, colon, or parentheses. Max **1** em dash per short section; zero em dashes in UI buttons, badges, toasts, and error headers. (Sprint 1 baseline: `129` lines.) | **Use:** `"Saved locally. Connect your email client to send."`<br>**Avoid:** `"Cambium understands your work — not just your queries."` |
| **Apostrophes & quotes** | **Straight ASCII** `'` and `"` inside UI strings and source copy to prevent mixed-encoding drift (e.g., `notifications.service.ts:228`). | `"You're offline. Changes will sync when reconnected."` |
| **Slashes (`//`)** | **No terminal-style `//` separators** in headings or metadata (`CNT-UXW-12`). Use `·` (interpunct), `:`, or separate lines. | **Use:** `"Audit log"` with subtitle `"Activity history and permissions"`<br>**Avoid:** `"Security & Institutional Governance // SOC-2 & HIPAA"` |
| **Ellipsis (`…`)** | Use single character `…` (no trailing space) only for in-progress states (`"Saving…"`) or truncated text. | `"Loading papers…"` |
| **Periods** | End full sentences and standalone error messages with a period. Omit periods on buttons, labels, nav items, single-phrase badges, and headings. | Toast: `"Password updated."` · Button: `"Update password"` |
| **Exclamation marks (`!`)** | Avoid in UI chrome, alerts, errors, and billing notices. Reserve for rare, genuine user milestones if used at all. | `"Added 50 AI credits."` (not `"Successfully added +50 compute tokens!"`) |
| **Ampersands (`&`)** | Use `and` in prose sentences. `&` is acceptable in tight nav labels, tab names, or formal pairings (`Team & roles`, `Terms & privacy`). | Prose: `"grants and fellowships"` |

## 5. Numbers, Dates, Times & Units

- **Numerals:** Use numerals for counts, metrics, steps, limits, and durations (`3 authors`, `10 results`, `2 MB max`, `1 business day`). Spell out only `zero`/`one` in narrative prose when natural, or use numerals when paired with units/UI badges.
- **Scale & attribution:** Never round unverified counts or drop the source. Write `"~250M+ OpenAlex works"` (attributed) or omit the number. Reconcile conflicting values (`240M+` vs `250M+`, `CNT-CAN-13`) to a single constant backed by one source.
- **Thousands & decimals:** Use commas (`12,400 papers`). Do not invent decimal precision (`"99.8%"` banned when hardcoded; prefer whole percentages only when computed from real data).
- **Dates & times:** Prefer unambiguous international-friendly display formats: `Dec 26, 2026` or `2026-12-26` (ISO 8601 inside logs/exports). Avoid ambiguous numeric dates like `03/04/2026`. Always include timezone (`UTC` or user local zone) for deadlines and scheduled maintenance.
- **Units & file sizes:** Add one non-breaking space or standard space between number and unit (`10 MB`, `30 s`, `7 days`). Use binary/decimal labels consistently (`MB` for uploads).

## 6. Contractions

Use common, neutral contractions (`can't`, `don't`, `isn't`, `won't`, `we're`, `you're`) in everyday UI, empty states, onboarding, and error recovery to keep prose calm and human. Avoid informal slang contractions (`gonna`, `wanna`, `ain't`) and avoid contractions in formal **Legal** (`[REQUIRES LEGAL REVIEW]`), **Security policy**, and **Audit record** phrasing where literal precision matters.

## 7. Acronym Expansion (First Visible Use)

Spell out each acronym on its first visible use on a page, screen, or email, with the acronym in parentheses. After that, the short form is fine. Do not leak internal acronyms (`RAG`, `SSE`, `CRDT`, `HNSW`, `3NF`) into user-facing labels or `aria-label`s (`CNT-CAN-23`, `CNT-CAN-25`).

| Acronym | Required first-use expansion | Context note |
| :--- | :--- | :--- |
| **`FAIR`** | Findable, Accessible, Interoperable, and Reusable (FAIR) | Metadata / data-sharing standards |
| **`CRediT`** | Contributor Roles Taxonomy (CRediT) | Author contribution records |
| **`COPE`** | Committee on Publication Ethics (COPE) | Describe as workflow/template, never as an external verified receipt (`CNT-CAN-08`) |
| **`SAML`** | Security Assertion Markup Language (SAML) | Enterprise identity settings only |
| **`IRB`** | Institutional Review Board (IRB) | Frame as tracking/workflow, never as SMART IRB reliance (`CNT-CAN-09`) |
| **`RBAC`** | Role-based access control (RBAC) | Prefer plain `"Team & roles"` in primary UI chrome (`CNT-IA-02`) |
| **`CFP`** | Call for Papers (CFP) | Opportunity subtype alongside grants |
| **`ORCID`** | Open Researcher and Contributor ID (ORCID) | Identity integration (clearly mark fallback/unavailable states) |
| **`DOI`** | Digital Object Identifier (DOI) | Publication metadata identifier |
| **`SSO`** | Single sign-on (SSO) | Authentication settings only |

## 8. Plain-Language Global Writing

Cambium serves international scholars and ships 6 locales (`en`, `fr`, `de`, `es`, `zh`, `ja`). Write source English so it reads clearly for non-native speakers and translates cleanly:

- **One idea per sentence.** Keep UI body sentences under ~20 words when practical.
- **No idioms or cultural metaphors.** Avoid `"move the needle"`, `"unlock"`, `"ballpark"`, or `"low-hanging fruit"`.
- **Keep noun stacks short.** Write `"Paper upload limit"` rather than `"Enterprise literature ingestion quota threshold"`.
- **Keep i18n strings whole.** Never concatenate partial translated fragments with variables (`"Found " + count + " " + noun`); use complete parameterized templates (`"{count} publications found"`).
- **Zero fake translations.** When adding or changing copy in `client/lib/i18n/translations.ts`, update only verified strings or fall back explicitly to English pending human translation; remove unused keys (`49/71` unused keys noted in `CNT-CAN-19`).
