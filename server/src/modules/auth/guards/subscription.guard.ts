import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  SetMetadata,
  Optional,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  Subscription,
  SubscriptionTier,
} from '../../billing/entities/subscription.entity';
import {
  TIER_ORDER,
  resolveEffectiveSubscription,
} from '../../billing/plan-entitlements';

export const SUBSCRIPTION_KEY = 'subscription_tier';
export const RequiresSubscription = (tier: string) =>
  SetMetadata(SUBSCRIPTION_KEY, tier);

@Injectable()
export class SubscriptionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Optional()
    @InjectRepository(Subscription)
    private readonly subscriptionRepo?: Repository<Subscription>,
  ) {}

  canActivate(context: ExecutionContext): boolean | Promise<boolean> {
    const requiredTier =
      typeof this.reflector.getAllAndOverride === 'function'
        ? this.reflector.getAllAndOverride<string>(SUBSCRIPTION_KEY, [
            context.getHandler(),
            context.getClass(),
          ])
        : this.reflector.get<string>(SUBSCRIPTION_KEY, context.getHandler());
    if (!requiredTier) return true;

    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user?.id && !(user as any)?.subscriptionTier) return false;

    // Always prefer authoritative persisted subscription state over any JWT claim when repository is present.
    if (this.subscriptionRepo && user.id) {
      return this.subscriptionRepo
        .findOne({ where: { userId: user.id } })
        .then((sub) => {
          const effective = resolveEffectiveSubscription(sub);
          return this.assertTierAccess(effective.tier, requiredTier);
        });
    }

    if (process.env.NODE_ENV === 'production') {
      throw new ForbiddenException('Subscription verification repository unavailable.');
    }

    // Fallback strictly for standalone unit tests constructed without a Subscription repository.
    const claimTier: string = (user as any).subscriptionTier || SubscriptionTier.FREE;
    return this.assertTierAccess(claimTier, requiredTier);
  }

  private assertTierAccess(userTier: string, requiredTier: string): boolean {
    if (typeof userTier !== 'string' || typeof requiredTier !== 'string') {
      throw new ForbiddenException('Invalid subscription entitlement state.');
    }
    const userIdx = TIER_ORDER.indexOf(userTier.toLowerCase() as SubscriptionTier);
    const reqIdx = TIER_ORDER.indexOf(requiredTier.toLowerCase() as SubscriptionTier);
    const hasAccess = userIdx >= 0 && reqIdx >= 0 && userIdx >= reqIdx;

    if (!hasAccess) {
      throw new ForbiddenException(`This feature requires ${requiredTier} subscription`);
    }
    return true;
  }
}
