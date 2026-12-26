# Complete Route Inventory (50 App Router Pages)

> **Branch:** `engineering/frontend-ux-design-system-excellence` · **Commit:** `7399c0e`  
> **Audit Mode:** Read-only (`@ds-arch-audit` + `@browser-qa-engineer` + `@fe-s1-verifier`)  
> **Verified Totals:** `50` `page.tsx` · `48` `layout.tsx` (`0` `"use client"`) · `33` `loading.tsx` · `4` error/not-found boundaries · `97` component files.

| # | Route | Page Name / Title | Category | Access (`proxy.ts` + `AuthGuard`) | Layout Chain | Key Components | Primary Supported Actions | Audit Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `/` | Cambium Research | public | Public | `root` | `CambiumLogo`, `LandingMegaNav`, `HeroSmartSearch`, `LivingOrganisms`, `ResearchPrincipleSection`, `MotionPrimitives`, `PlatformCollageSection` (dyn), `HexContributionGraph` (dyn) | Smart search, mega-nav exploration, theme toggle, sign-in/up CTA | Inspected (Browser + Source) |
| 2 | `/about` | About | public | Public | `root > about` | `PublicHeader`, `Footer` | Read mission/architecture, navigate public links | Inspected (Browser + Source) |
| 3 | `/pricing` | Pricing | public | Public | `root > pricing` | `PublicHeader`, `Footer` | Compare tiers, toggle billing cycle, start plan | Inspected (Browser + Source) |
| 4 | `/careers` | Careers | public | Public | `root > careers` | `PublicHeader`, `Footer` | Browse open roles, apply CTA | Inspected (Browser + Source) |
| 5 | `/contact` | Contact | public | Public | `root > contact` | `PublicHeader`, `Footer` | Local email draft / `mailto:` / copy draft | Inspected (Browser + Source) |
| 6 | `/institution-sso` | Institutional SSO | public | Public | `root > institution-sso` | `CambiumLogo`, `ThemeToggle` | Select institution, initiate SSO flow | Inspected (Browser + Source) |
| 7 | `/status` | System Status | public | Public | `root > status` | Inline status UI | View HTTP status handlers & endpoint docs | Inspected (Browser + Source) |
| 8 | `/welcome` | Welcome | public | Public | `root > welcome` | `MotionProvider`, `workspace-provisioning-modal`, `CambiumLogo` | Multi-step onboarding & workspace provisioning | Inspected (Browser + Source) |
| 9 | `/bookmarks` | Bookmarks | protected* | Edge `proxy.ts` protected; **outside `(protected)/`** (no `AuthGuard`/sidebar) | `root > bookmarks` | `PublicHeader`, `Footer`, `OpportunityCard`, `useAccessibleModal` | Filter/search/export/clear bookmarks & saved searches | Inspected (Source; `307` unauth) |
| 10 | `/reader` | Manuscript Reader | protected* | Edge `proxy.ts` protected; **outside `(protected)/`** (no `AuthGuard`/sidebar) | `root > reader` | `MotionProvider` (static `PAPER_DATA`) | Zoom, annotate, highlight, AI notes pane | Inspected (Source; `307` unauth) |
| 11 | `/privacy` | Privacy Policy | legal | Public | `root` | `legal/LegalViewer`, `PrivacyContent` | Read legal policy | Inspected (Browser + Source) |
| 12 | `/terms` | Terms of Service | legal | Public | `root` | `legal/LegalViewer`, `TermsContent` | Read legal terms | Inspected (Browser + Source) |
| 13 | `/disclaimer` | Disclaimer | legal | Public | `root` | `legal/LegalViewer`, `DisclaimerContent` | Read legal disclaimer | Inspected (Browser + Source) |
| 14 | `/auth` | Authentication | auth | Public redirect | `root > auth` | Redirect stub | `router.replace('/sign-in')` | Inspected (Browser + Source) |
| 15 | `/sign-in` | Sign In | auth | Public | `root > (auth) > sign-in` | `AuthProviderStack`, `InstitutionalSsoModal`, `OrcidLoginModal` | Email/OAuth/ORCID/SSO login | Inspected (Browser + Source) |
| 16 | `/sign-up` | Sign Up | auth | Public | `root > (auth) > sign-up` | `AuthIcons`, `AuthProviderStack`, `OrcidLoginModal`, `InstitutionalSsoModal` | Account creation, OAuth/ORCID/SSO | Inspected (Browser + Source) |
| 17 | `/forgot-password` | Forgot Password | auth | Public | `root > (auth) > forgot-password` | Inline form | Request reset email | Inspected (Browser + Source) |
| 18 | `/verify-otp` | Verify OTP | auth | Public | `root > (auth) > verify-otp` | Inline form | Enter/verify 6-digit OTP, resend | Inspected (Browser + Source) |
| 19 | `/reset-password` | Reset Password | auth | Public | `root > (auth) > reset-password` | Inline form | Set new password | Inspected (Browser + Source) |
| 20 | `/403` | Access Forbidden | error | Public | `root > 403` | `CambiumLogo` | Return home / sign-in / fake petition (`FE-CAN-07`) | Inspected (Browser + Source) |
| 21 | `/404` | Page Not Found | error | Public | `root > 404` | Re-exports `../not-found` | Return home / browse | Inspected (Browser + Source) |
| 22 | `/429` | Rate Limit Exceeded | error | Public | `root > 429` | `CambiumLogo` | Countdown / fake grant burst (`FE-CAN-07`) | Inspected (Browser + Source) |
| 23 | `/error-500` | System Fault | error | Public | `root > error-500` | Re-exports `../error` w/ dummy error | Retry / reload | Inspected (Browser + Source) |
| 24 | `/maintenance` | Maintenance | error | Public | `root > maintenance` | Inline status card | View maintenance notice | Inspected (Browser + Source) |
| 25 | `/dashboard` | Dashboard | protected | Auth (all roles) | `root > (protected) > dashboard` | Inline dashboard views | Overview feed, quick links, stats | Source; runtime auth `NOT VERIFIED` (`307`) |
| 26 | `/discover` | Discover | protected | Auth (all roles) | `root > (protected) > discover` | `CitationExportModal`, `boolean-query-builder`, `AiAutocompleteInput` | Search papers/scholars, boolean query, cite/save | Source; runtime auth `NOT VERIFIED` (`307`) |
| 27 | `/opportunities` | Opportunities | protected | Auth (all roles) | `root > (protected) > opportunities` | `CitationExportModal`, `GrantEligibilityCheckerModal` | Filter grants/fellowships, eligibility, cite | Source; runtime auth `NOT VERIFIED` (`307`) |
| 28 | `/publications` | Publications | protected | Auth (all roles) | `root > (protected) > publications` | `JournalScopeMatcherModal` | Literature matrix, journal scope match | Source; runtime auth `NOT VERIFIED` (`307`) |
| 29 | `/grants` | Grant Proposals | protected | `SuperAdmin`, `UniversityLeadership`, `R&DDirector`, `FinanceOfficer`, `DepartmentHead`, `PI` | `root > (protected) > grants` | Inline grants portal | Track proposals & post-award milestones | Source; runtime auth `NOT VERIFIED` (`307`) |
| 30 | `/graph` | Knowledge Graph | protected | Auth (all roles) | `root > (protected) > graph` | `RelationalKnowledgeNetwork`, `ResearchLandscapeExplorer` | Interactive semantic constellation | Source; runtime auth `NOT VERIFIED` (`307`) |
| 31 | `/intelligence` | Research Intelligence | protected | Auth (all roles) | `root > (protected) > intelligence` | `ClaimEvidenceGraphStudio` | Claim/evidence reasoning & synthesis | Source; runtime auth `NOT VERIFIED` (`307`) |
| 32 | `/agent-reader` | Agent Reader | protected | Auth (all roles) | `root > (protected) > agent-reader` | `feature-gate-modal` | AI-assisted manuscript reading | Source; runtime auth `NOT VERIFIED` (`307`) |
| 33 | `/workspace` | Workspace | protected | Auth (all roles) | `root > (protected) > workspace` | `ui/citation-modal`, `PresenceBar`, `CambiumLogo`, `useToast` | Docs, projects, proposals, cite | Source; runtime auth `NOT VERIFIED` (`307`) |
| 34 | `/workspace/upload` | Import Literature | protected | Auth (all roles) | `root > (protected) > workspace > upload` | `ui/button` | Upload/ingest PDFs & artifacts | Source; runtime auth `NOT VERIFIED` (`307`) |
| 35 | `/community` | Community | protected | Auth (all roles) | `root > (protected) > community` | `useAccessibleModal`, `StructuredReviewModal` | Posts, discourse, structured peer reviews | Source; runtime auth `NOT VERIFIED` (`307`) |
| 36 | `/messages` | Messages | protected | Auth (all roles) | `root > (protected) > messages` | Inline messaging desk | Direct scholar threads, WS realtime | Source; runtime auth `NOT VERIFIED` (`307`) |
| 37 | `/notifications` | Notifications | protected | Auth (all roles) | `root > (protected) > notifications` | `reactive-null-state`, `useToast` | Filter/read inbox notifications | Source; runtime auth `NOT VERIFIED` (`307`) |
| 38 | `/peer-review` | Peer Review | protected | `SuperAdmin`, `UniversityLeadership`, `R&DDirector`, `DepartmentHead`, `ExternalReviewer`, `PI` | `root > (protected) > peer-review` | Inline peer-review UI | Review queue & CRediT attribution | Source; runtime auth `NOT VERIFIED` (`307`) |
| 39 | `/lab` | Research Lab | protected | Auth (all roles) | `root > (protected) > lab` | Inline lab UI | Lab roster, experiments, compute resources | Source; runtime auth `NOT VERIFIED` (`307`) |
| 40 | `/portfolio` | Scholar Portfolio | protected | Auth (all roles) | `root > (protected) > portfolio` | `EvidenceBasedContributions` | Showcase verified outputs & contributions | Source; runtime auth `NOT VERIFIED` (`307`) |
| 41 | `/profile` | Scholar Profile | protected | Auth (all roles) | `root > (protected) > profile` | `CambiumLogo`, `ui/button`, `ui/input`, `useToast` | Edit profile, ORCID link, dossier | Source; runtime auth `NOT VERIFIED` (`307`) |
| 42 | `/os` | Research OS | protected | Auth (all roles) | `root > (protected) > os` | `HexContributionGraph`, `useToast` | OS command hub & activity graph | Source; runtime auth `NOT VERIFIED` (`307`) |
| 43 | `/data-management` | Data Management | protected | Auth (all roles) | `root > (protected) > data-management` | Inline FAIR data UI | Dataset ingestion & repository bridge | Source; runtime auth `NOT VERIFIED` (`307`) |
| 44 | `/billing` | Billing | protected | Auth (all roles) | `root > (protected) > billing` | `PaymentCheckoutModal` | Tier management, invoices | Source; runtime auth `NOT VERIFIED` (`307`) |
| 45 | `/settings` | Settings | protected | Auth (all roles) | `root > (protected) > settings` | `ui/button`, `ui/input`, `artifact-dropzone` | Account, appearance, security, TOTP, invites | Source; runtime auth `NOT VERIFIED` (`307`) |
| 46 | `/help` | Help Center | protected | Auth (all roles) | `root > (protected) > help` | `ui/button`, `ui/input`, `CambiumLogo` | Search docs, FAQ, support | Source; runtime auth `NOT VERIFIED` (`307`) |
| 47 | `/changelog` | Changelog | protected | Auth (all roles) | `root > (protected) > changelog` | Inline release log | Browse version history | Source; runtime auth `NOT VERIFIED` (`307`) |
| 48 | `/compliance` | Compliance | admin/gov | `SuperAdmin`, `ComplianceOfficer`, `UniversityLeadership`, `R&DDirector`, `DepartmentHead`, `PI` | `root > (protected) > compliance` | Inline IRB UI | Manage IRB & ethical protocols | Source; runtime auth `NOT VERIFIED` (`307`) |
| 49 | `/audit` | Audit Ledger | admin/gov | `SuperAdmin`, `ComplianceOfficer`, `UniversityLeadership` | `root > (protected) > audit` | `VirtualizedAuditLedger` | Inspect/export immutable audit logs | Source; runtime auth `NOT VERIFIED` (`307`) |
| 50 | `/observability` | *(missing `layout.tsx` title)* | admin | `SuperAdmin` only | `root > (protected)` | Inline telemetry tabs | Product/engineering/AI/institution metrics | Source; runtime auth `NOT VERIFIED` (`307`) |
