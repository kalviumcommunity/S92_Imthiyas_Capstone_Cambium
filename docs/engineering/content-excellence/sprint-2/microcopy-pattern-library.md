# Cambium Microcopy Pattern Library

> **Sprint 2 Reference** · **Owner:** `terms-patterns-owner` · **Baseline:** Sprint 1 Gate 1 (`content-defect-register.md`, `content-accessibility-audit.md`)  
> **Use:** Copy-pasteable standards for Sprint 3 remediation across `client/` and `server/src/modules/email/`. All user-facing copy uses **US English**, **sentence case** (buttons, headings, menu labels, toasts), and zero AI-slop filler.

---

## 1. Buttons & CTAs

Use **verb + concrete object**. Never put raw route paths (`(/opportunities)`), dead handlers (`opportunities/page.tsx:1239`), or vague verbs without context (`CNT-CAN-20`, `CNT-CAN-21`, `CNT-A11Y-05`).

| Context | Good | Bad | Rule |
| :--- | :--- | :--- | :--- |
| Save action | `Save project settings` / `Save changes` | `Submit` / `Proceed` / `Continue` | Name what is saved or acted on. |
| Navigation CTA | `Browse research opportunities` | `Explore Opportunities (/opportunities)` | Never embed raw route paths in button text. |
| External link | `Open funder portal` + `<span className="sr-only"> (opens in a new tab)</span>` | `Learn More` / `Open` | Pair action text with new-tab announcement (`CNT-A11Y-06`). |
| Chat / message | `Send message` | `Send` | Distinguish from sending invites or feedback. |
| Error recovery | `Retry loading paper` | `Try Again` | Say what will be retried. |
| Destructive | `Delete project` (confirm: `Delete "Climate Assay"`) | `Confirm` / `Yes` | Restate object in destructive confirmation dialogs. |
| Unbuilt control | *Remove button or mark disabled with reason* | `<button>Manage</button>` (no handler) | Never ship dead buttons (`CNT-CAN-21`). |

---

## 2. Forms & Labels

Every input needs a visible `<label htmlFor>` linked to `id` (or an explicit `aria-label` for standalone search bars). Never rely on `placeholder` as the only label (`CNT-A11Y-03`).

| Pattern | Good | Bad |
| :--- | :--- | :--- |
| **Text input** | `<label htmlFor="project-title">Project title</label>` + `placeholder="e.g., Urban Heat Sensor Study"` | `<input placeholder="Project title" />` (placeholder-only) |
| **Standalone search** | `<input type="search" aria-label="Search opportunities by title, funder, or topic" placeholder="Search title, funder, or topic" />` | `<input placeholder="Search..." />` (unlabeled) |
| **Optional field** | `ORCID ID (optional)` | `*` everywhere with no legend |
| **Acronym on first use** | `ORCID (Open Researcher and Contributor ID)` | `ORCID` unexpanded on first visible mention (`CNT-A11Y-11`) |
| **Inline validation** | `role="alert"` linked via `aria-describedby`: `"Enter a valid email address, such as name@university.edu."` | `"Invalid input"` / red border only |

**Good Baseline Reference:** Reuse `client/app/(protected)/contact/page.tsx` (`role="alert"` validation) as the reference pattern (`CNT-A11Y-13`).

---

## 3. Error Messages & HTTP Code Mapping

Never display raw `err.message`, database errors, stack traces, or raw `HTTP ${res.status}` strings (`CNT-CAN-22`, `CNT-A11Y-07`). Wrap inline/banner errors in **`role="alert"`** (assertive) and include: **(1) what failed**, **(2) why (when safe)**, and **(3) the next recovery step**. When an API returns a correlation ID, display it neutrally as `"Reference ID: <id>"` (never camelCase `requestId`, `CNT-CAN-25`).

| HTTP Code | User-Facing Headline | Plain Message + Recovery Step | Good vs Bad |
| :---: | :--- | :--- | :--- |
| **`400`** | `Couldn't save your request` | `Some fields are missing or formatted incorrectly. Check the highlighted fields and try again.` | **Bad:** `Bad Request: DTO validation failed (email must be an email)` |
| **`401`** | `Your session has expired` | `Sign in again to continue. Unsaved text on this page stays visible until you refresh.` | **Bad:** `HTTP 401 Unauthorized` |
| **`403`** | `You don't have permission for this action` | `Your current role can view this item but cannot edit it. Ask an organization admin for access if needed.` | **Bad:** `ForbiddenError: RBAC guard rejected` |
| **`404`** | `We couldn't find that item` | `It may have been moved, archived, or deleted. Return to the previous list to find another record.` | **Bad:** `HTTP 404 Not Found: uuid c4a1...` |
| **`409`** | `This record was updated elsewhere` | `A newer version exists. Reload the page to review the latest changes before saving again.` | **Bad:** `Conflict: version column mismatch` |
| **`413`** | `File is too large to upload` | `Choose a file smaller than the allowed limit and try uploading again.` | **Bad:** `HTTP 413 Payload Too Large` |
| **`429`** | `Too many requests right now` | `Wait a moment before trying again so we can process your previous requests.` | **Bad:** `RateLimitExceededException` |
| **`500`** | `Something went wrong on our side` | `Your request wasn't completed. Try again in a moment, or contact support with Reference ID: <id>.` | **Bad:** `Internal Server Error: relation "users" does not exist` |
| **`503`** | `Service temporarily unavailable` | `This feature isn't available right now (it may be undergoing maintenance or not configured in this environment). Try again later.` | **Bad:** `HTTP 503 Service Unavailable — Stripe key missing` |

**Standard React Pattern:**
```tsx
<div role="alert" className="...">
  <p className="font-medium">Couldn't upload your file</p>
  <p>The file exceeds the size limit. Choose a smaller PDF and try uploading again.</p>
</div>
```

---

## 4. Empty States

Every empty state answers **two things**: **(1) the current situation** and **(2) one concrete next action**. Zero marketing filler, zero animation meta-commentary, zero invented stats (`CNT-CAN-20`).

| Type | Good | Bad |
| :--- | :--- | :--- |
| **First run (no data)** | **No projects yet.** Create a project to group documents, members, and target grants in one place. `[Create project]` | `Your research journey starts here! Unlock seamless collaboration.` |
| **Zero search results** | **No opportunities match "quantum biology".** Remove a filter or try a broader keyword. `[Clear filters]` | `Oops! Our AI engine couldn't find any vectors matching your query.` |
| **Empty bookmark / inbox** | **No saved opportunities.** Bookmark a grant or Call for Papers (CFP) to track its deadline here. `[Browse opportunities]` | `Nothing to see here yet — stay tuned!` |
| **Unavailable preview** | **Billing isn't configured in this environment.** Subscription changes are disabled until billing is connected. | `Upgrade today for 99.9% SLA and Dedicated TAM!` |

---

## 5. Success Toasts & Confirmations

Use **past-tense outcome + optional link/undo**. Drop filler `"successfully"`, internal infrastructure terms (`"PostgreSQL"`, `"primary database"`, `CNT-CAN-14`), and overstated delivery claims (`"delivered"` on DB save alone, `CNT-CAN-22`). Reuse `toast.tsx:78-80` (`role` / `aria-live` / `aria-atomic`, `CNT-A11Y-13`).

| Action | Good | Bad |
| :--- | :--- | :--- |
| Save settings | `Workspace settings saved` | `Workspace settings saved successfully to PostgreSQL!` |
| Bookmark | `Opportunity saved to bookmarks` | `Bookmarked successfully!` |
| Copy citation | `APA citation copied` | `Citation copied to clipboard successfully.` |
| Message send | `Message sent` (or `Message queued — waiting to sync` when offline) | `Message delivered` (unless recipient receipt actually confirmed) |
| Invite send | `Invitation email queued for name@university.edu` | `Member invited!` (if email send is mocked or failed) |
| Local-only draft | `Draft saved in this browser only — not sent` | `Ticket Submitted Successfully! Expect a reply in 1 business day.` (`CNT-CAN-06`) |

---

## 6. Offline & Sync Status

Describe what the **user's device and connection** are doing in plain language. Never expose `"IndexedDB"`, `"Outbox"`, `"API"`, or `"SSE Standby"` (`CNT-CAN-22`, `CNT-CAN-25`, `CNT-A11Y-08`).

| State | Good | Bad |
| :--- | :--- | :--- |
| **Connected** | `Connected — changes save automatically` | `Synchronized with Cambium Cloud (SSE active)` |
| **Offline** | `You're offline. Changes you make are saved on this device and will sync when you reconnect.` | `Offline Mode Active (Field Research). Local IndexedDB active.` |
| **Reconnecting** | `Reconnecting… you can keep reading while we retry.` | `SSE Standby — retrying API socket` |
| **Syncing** | `Syncing 3 pending changes…` | `Flushing Outbox queue to backend API` |
| **Sync button** | `Sync pending changes` | `Sync Pending Outbox` |
| **Sync failed** | `Couldn't sync 2 changes. Check your connection and try again.` | `Outbox flush failed: HTTP 502` |

---

## 7. Demo, Preview & Local-State Disclaimers

Whenever a flow runs in browser memory, `localStorage`, or without a live backend integration, **say so visibly next to the action** before and after the user clicks. Never mimic a live backend confirmation.

| Surface | Defect ID | Required Honest Copy / Pattern | Bad (Prohibited) |
| :--- | :---: | :--- | :--- |
| **`/help` support form** | `CNT-CAN-06` | Match `/contact` local-draft pattern: `"Preview form: drafts stay in this browser and are not sent to a support inbox."` Button: `Save draft locally`. | `"Ticket Submitted Successfully"` / `"We'll reply within 1 business day"` |
| **`/billing` checkout & receipts** | `CNT-CAN-04` | Banner when unconfigured/mocked: `"Billing preview — payments, tax invoices, and plan upgrades are disabled in this environment."` Remove SLA/TAM promises. | `"99.9% Uptime SLA & Dedicated TAM"` / mock `••4242` shown as live card |
| **`/lab` roster & compute** | `CNT-CAN-10` | Banner: `"Preview workspace — project roster changes are saved only in this browser. Cluster compute quotas are illustrative sample data."` Hide fake GPU/SLURM metrics as live usage. | `"Invited [name]"` toast from `localStorage` / static `LAB_MEMBERS.length` |
| **Landing page interactive toggles** | `CNT-CAN-17` | Label mock demos with a subtle `Interactive preview` caption; button toggle text: `"Saved (demo only)"` / `"Preview state toggled"`. | `'Requested ✓'` / `'Connection Sent ✓'` / `'Notification Sent'` |
| **AI progress simulation modal** | `CNT-CAN-05` | Remove `setTimeout` steps claiming CrossRef/tensor checks. If retained as a demo, caption `"Demo simulation — no external verification ran."` | `"99.8% verified by LLM"` / `"CrossRef check passed"` |

---

## 8. Accessible Names & Screen-Reader Copy

Targets `CNT-A11Y-01` through `CNT-A11Y-12` (WCAG 2.5.3 Label in Name, 4.1.2 Name/Role/Value, 1.3.1/3.3.2 Form Labels).

| Rule | Good | Bad |
| :--- | :--- | :--- |
| **WCAG 2.5.3 Label in Name** | Visible `"Set up"` → `aria-label="Set up ORCID connection"` (verb form; starts with visible text verbatim, matching `CNT-CAN-18`) | Visible `"Setup"` → `aria-label="Configure researcher identity"` (`CNT-A11Y-01`) |
| **Icon-only buttons** | `<button aria-label="Close command palette"><X /></button>` / `<button aria-label="Delete project Climate Assay"><Trash2 /></button>` | `<button><X /></button>` or `title="Delete"` only (`CNT-A11Y-02`) |
| **Duplicate card actions** | `aria-label={`Bookmark ${opp.title}`}` (matches `discover` & `bookmarks` pattern) | 20 identical `Bookmark` / `View Details` buttons (`CNT-A11Y-04`) |
| **New-tab links (`target="_blank"`)** | `<a href={url} target="_blank" rel="noopener noreferrer">Open funder portal<span className="sr-only"> (opens in a new tab)</span></a>` | Silent `target="_blank"` (`CNT-A11Y-06`) |
| **No internal `aria-label` jargon** | `aria-label="Open AI Assistant"` / `aria-label="Change color theme"` | `aria-label="Toggle RAG Assistant"` / `aria-label="Universal Theme Gearbox"` (`CNT-A11Y-09`) |
| **Images & brand mark** | Next to visible wordmark: `alt=""` (`aria-hidden="true"`). Portrait: `alt="Portrait of Shaik Mohamed Imthiyas T"` | `alt="Mark"` / `alt="Imthiyas"` / `alt="logo image"` (`CNT-A11Y-10`) |
| **`loading.tsx` status text** | `Loading research opportunities…` / `Loading audit log…` | Generic `"Loading..."` across 27 `loading.tsx` files (`CNT-A11Y-05`) |

---

## 9. Email Templates

All backend HTML emails (`server/src/modules/email/email.service.ts`, `auth.service.ts`, `settings-security.controller.ts`, `deadline-digest.worker.ts`) should share **one Living Materials wrapper** with matching plain-text fallback (`stripHtml()`).

### Shared Wrapper Rules
- **Header:** `CAMBIUM` wordmark + plain category pill (e.g., `DEADLINE DIGEST`, `ACCOUNT SECURITY`, `PROJECT INVITATION`). No decorative technical badges.
- **Salutation:** Use stored `fullName` (`Hello ${name},`) — **do not** assume or prepend `"Dr."` (`email.service.ts:138,176`) unless a title field actually exists.
- **Body:** One primary action button (verb + object, absolute URL from `FRONTEND_URL`). Short plain-language explanation of **why** the user received the email.
- **Expiry block (mandatory for OTP, password reset, and invitations):** `"This code expires in ${minutes} minutes. If you didn't request this, you can safely ignore this email."`
- **Footer (replaces false claim at `email.service.ts:147`):**
  ```text
  Cambium Research Platform · You received this email because [reason: account security / bookmarked deadline alerts / project invitation].
  Manage notification preferences: ${FRONTEND_URL}/settings
  ```
- **Prohibited in email copy:** `"Cryptographically Audited Scholar Communications"`, `"hybrid vector matcher"`, `"Delivered to Simulated Outbox"` (logs only, never user email), or subject typos like `"Verify Verification Code"` (`CNT-CAN-23` → `"Your Cambium verification code"`).

### Template Checklist

| Email Type | Subject Pattern | Required Elements |
| :--- | :--- | :--- |
| **Verification OTP** | `Your Cambium verification code` | 6-digit code in monospace block, explicit expiry window, "didn't request" notice |
| **Password Reset** | `Reset your Cambium password` | Single reset button (`Reset password`), expiry window, security ignore note |
| **Project Invitation** | `Invitation to join "${projectTitle}" on Cambium` | Inviter name, role, expiry window, `View invitation` CTA (replaces bare invite HTML, `CNT-CAN-23`) |
| **Weekly Deadline Digest** | `Cambium digest: ${count} saved opportunities closing soon` | Title, funder, type, date/`Rolling`, `Open saved opportunities` CTA |
| **Opportunity Match Alert** | `New opportunity match: ${opp.title}` | Honest basis (`Matches your saved topics and keywords`), funder, `View opportunity` CTA |

---

## 10. Quick Editorial Lint Checklist (Sprint 3 PR Gate)

- [ ] **No AI-slop tropes:** zero `"not just X, but Y"` contrasts (`CNT-CAN-20`), zero buzzwords (`seamless`, `revolutionary`, `supercharge`, `unleash`, `next-generation`), minimal em dashes (prefer commas, periods, or colons).
- [ ] **US English only:** `Center`, `behavior`, `visualized`, `organization`, `calendar` (never `calender`, `CNT-CAN-26`).
- [ ] **Acronyms expanded on first visible mention per page:** `CFP`, `ORCID`, `DOI`, `IRB`, `FAIR`, `CRediT`, `COPE`, `SSO`, `SAML`, `RBAC` (and never show `RAG` in UI chrome).
- [ ] **Epistemic honesty:** every `"Verified"` badge names the real check that ran; otherwise use `Source-linked`, `Human-reviewed`, `Self-reported`, `AI-generated`, or `Unverified`.
- [ ] **Legal boundary:** never edit `/privacy`, `/terms`, `/disclaimer`, or `DisclaimerContent.tsx` placeholder (`CNT-CAN-07`) without legal/owner sign-off.
