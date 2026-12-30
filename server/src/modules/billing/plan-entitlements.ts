import { ConflictException, ForbiddenException } from '@nestjs/common';
import {
  Subscription,
  SubscriptionStatus,
  SubscriptionTier,
} from './entities/subscription.entity';

export interface PlanEntitlements {
  monthlyCredits: number;
  maxActiveDrafts: number | null;
  maxSeats: number | null;
  latexExport: boolean;
  deepRag: boolean;
  teamCollaboration: boolean;
  hashChainedAudit: boolean;
  priceMonthlyUsd: number | null;
  priceAnnualUsd: number | null;
  priceMonthlyInr: number | null;
  priceAnnualInr: number | null;
}

export const TIER_ORDER: readonly SubscriptionTier[] = [
  SubscriptionTier.FREE,
  SubscriptionTier.PRO,
  SubscriptionTier.TEAM,
  SubscriptionTier.ENTERPRISE,
];

/**
 * Single authoritative backend definition of plan entitlements and preview rates.
 * Commercial pricing matches PlansGrid.tsx, billing/page.tsx, and pricing/page.tsx.
 */
export const PLAN_ENTITLEMENTS: Record<SubscriptionTier, PlanEntitlements> = {
  [SubscriptionTier.FREE]: {
    monthlyCredits: 1000,
    maxActiveDrafts: 3,
    maxSeats: 1,
    latexExport: false,
    deepRag: false,
    teamCollaboration: false,
    hashChainedAudit: false,
    priceMonthlyUsd: 0,
    priceAnnualUsd: 0,
    priceMonthlyInr: 0,
    priceAnnualInr: 0,
  },
  [SubscriptionTier.PRO]: {
    monthlyCredits: 10000,
    maxActiveDrafts: null,
    maxSeats: 1,
    latexExport: true,
    deepRag: true,
    teamCollaboration: false,
    hashChainedAudit: false,
    priceMonthlyUsd: 1,
    priceAnnualUsd: 10,
    priceMonthlyInr: 89,
    priceAnnualInr: 899,
  },
  [SubscriptionTier.TEAM]: {
    monthlyCredits: 50000,
    maxActiveDrafts: null,
    maxSeats: 15,
    latexExport: true,
    deepRag: true,
    teamCollaboration: true,
    hashChainedAudit: false,
    priceMonthlyUsd: 5,
    priceAnnualUsd: 50,
    priceMonthlyInr: 449,
    priceAnnualInr: 4490,
  },
  [SubscriptionTier.ENTERPRISE]: {
    monthlyCredits: 500000,
    maxActiveDrafts: null,
    maxSeats: null,
    latexExport: true,
    deepRag: true,
    teamCollaboration: true,
    hashChainedAudit: true,
    priceMonthlyUsd: null,
    priceAnnualUsd: null,
    priceMonthlyInr: null,
    priceAnnualInr: null,
  },
};

export interface EffectiveSubscriptionState {
  tier: SubscriptionTier;
  configuredTier: SubscriptionTier;
  status: SubscriptionStatus;
  isExpired: boolean;
  entitlements: PlanEntitlements;
}

/**
 * Resolves the authoritative effective subscription tier & status.
 * Any missing, canceled, past_due, expired, or elapsed-expiresAt row downgrades to FREE.
 */
export function resolveEffectiveSubscription(
  sub: Pick<Subscription, 'tier' | 'status' | 'expiresAt'> | null | undefined,
  now: Date = new Date(),
): EffectiveSubscriptionState {
  if (!sub) {
    return {
      tier: SubscriptionTier.FREE,
      configuredTier: SubscriptionTier.FREE,
      status: SubscriptionStatus.ACTIVE,
      isExpired: false,
      entitlements: PLAN_ENTITLEMENTS[SubscriptionTier.FREE],
    };
  }

  const configuredTier = TIER_ORDER.includes(sub.tier) ? sub.tier : SubscriptionTier.FREE;
  const expiresAtDate = sub.expiresAt ? new Date(sub.expiresAt) : null;
  const hasElapsedExpiry = Boolean(
    configuredTier !== SubscriptionTier.FREE &&
      expiresAtDate &&
      !Number.isNaN(expiresAtDate.getTime()) &&
      expiresAtDate.getTime() <= now.getTime(),
  );

  if (sub.status === SubscriptionStatus.CANCELED) {
    return {
      tier: SubscriptionTier.FREE,
      configuredTier,
      status: SubscriptionStatus.CANCELED,
      isExpired: hasElapsedExpiry,
      entitlements: PLAN_ENTITLEMENTS[SubscriptionTier.FREE],
    };
  }

  if (sub.status === SubscriptionStatus.PAST_DUE) {
    return {
      tier: SubscriptionTier.FREE,
      configuredTier,
      status: SubscriptionStatus.PAST_DUE,
      isExpired: hasElapsedExpiry,
      entitlements: PLAN_ENTITLEMENTS[SubscriptionTier.FREE],
    };
  }

  if (sub.status === SubscriptionStatus.EXPIRED || hasElapsedExpiry) {
    return {
      tier: SubscriptionTier.FREE,
      configuredTier,
      status: SubscriptionStatus.EXPIRED,
      isExpired: true,
      entitlements: PLAN_ENTITLEMENTS[SubscriptionTier.FREE],
    };
  }

  if (
    sub.status !== SubscriptionStatus.ACTIVE &&
    sub.status !== SubscriptionStatus.TRIALING
  ) {
    return {
      tier: SubscriptionTier.FREE,
      configuredTier,
      status: SubscriptionStatus.EXPIRED,
      isExpired: true,
      entitlements: PLAN_ENTITLEMENTS[SubscriptionTier.FREE],
    };
  }

  return {
    tier: configuredTier,
    configuredTier,
    status: sub.status,
    isExpired: false,
    entitlements: PLAN_ENTITLEMENTS[configuredTier],
  };
}

/**
 * Validates self-service subscription lifecycle transitions.
 */
export function assertValidPlanTransition(
  current: Subscription | null | undefined,
  targetTier: SubscriptionTier,
): void {
  if (targetTier === SubscriptionTier.ENTERPRISE) {
    throw new ForbiddenException(
      'Enterprise plans require institutional provisioning and cannot be self-activated.',
    );
  }
  if (targetTier === SubscriptionTier.FREE) {
    throw new ConflictException(
      'Use POST /billing/cancel to downgrade to the Scholar Free plan.',
    );
  }
  if (current?.status === SubscriptionStatus.PAST_DUE) {
    throw new ConflictException(
      'Cannot activate a paid plan while the subscription is past due. Resolve payment status first.',
    );
  }
}

export function getPlanServerPrice(
  tier: SubscriptionTier,
  cycle: 'monthly' | 'annual',
  currency: 'USD' | 'INR' = 'USD',
): number {
  const ent = PLAN_ENTITLEMENTS[tier];
  if (!ent) return 0;
  if (currency === 'INR') {
    return (cycle === 'annual' ? ent.priceAnnualInr : ent.priceMonthlyInr) ?? 0;
  }
  return (cycle === 'annual' ? ent.priceAnnualUsd : ent.priceMonthlyUsd) ?? 0;
}
