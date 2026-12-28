# Sprint 2 — Business Model & Pricing Hypotheses

- **Production Billing State**: `BillingService.createOrUpdateSubscription()` intentionally fails closed with `503 ServiceUnavailableException` in production whether or not `STRIPE_SECRET_KEY` is present until verified webhook processing is wired.
- **Preview Pricing Divergence**: Client `useSubscriptionStore.ts` holds preview labels (`$1/mo`, `₹89/mo`, `$49/mo per lab`), whereas server `billing.service.ts` lists mock constants (`PRO=$1`, `TEAM=$5`, `ENTERPRISE=$299`). All tiers are **`UNVALIDATED HYPOTHESIS`** and labeled `(preview)` (`CR-TRUST-01`).
- **Next Gate**: Validate willingness-to-pay through interviews before integrating Stripe/Razorpay webhooks, tax, and invoicing.
