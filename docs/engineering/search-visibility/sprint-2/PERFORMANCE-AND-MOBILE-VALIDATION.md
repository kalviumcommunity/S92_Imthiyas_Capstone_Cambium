# Performance & Mobile Validation

- **Status**: Local automated checks passed (`tsc`, Jest, `verify-docs.mjs`, secret scan). No Lighthouse/CrUX field scores fabricated.
- **Tracked Follow-Up**: Live homepage HTML measured `542,186` bytes (`HomePageClient.tsx` monolith); monitor real-user LCP/INP/CLS in GSC Core Web Vitals once traffic accumulates and continue incremental RSC splitting.
