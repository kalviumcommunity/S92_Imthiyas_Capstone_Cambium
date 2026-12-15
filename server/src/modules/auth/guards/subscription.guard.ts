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
  SubscriptionStatus,
  SubscriptionTier,
} from '../../billing/entities/subscription.entity';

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
    const requiredTier = this.reflector.get<string>(SUBSCRIPTION_KEY, context.getHandler());
    if (!requiredTier) return true;

    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user) return false;

    const claimTier: string | undefined = (user as any).subscriptionTier;
    if (claimTier || !this.subscriptionRepo || !user.id) {
      return this.assertTierAccess(claimTier || SubscriptionTier.FREE, requiredTier);
    }

    return this.subscriptionRepo
      .findOne({ where: { userId: user.id } })
      .then((sub) => {
        const activeTier =
          sub &&
          (sub.status === SubscriptionStatus.ACTIVE || sub.status === SubscriptionStatus.TRIALING)
            ? sub.tier
            : SubscriptionTier.FREE;
        return this.assertTierAccess(activeTier, requiredTier);
      });
  }

  private assertTierAccess(userTier: string, requiredTier: string): boolean {
    const tierOrder = ['free', 'pro', 'team', 'enterprise'];
    const hasAccess =
      tierOrder.indexOf(userTier.toLowerCase()) >= tierOrder.indexOf(requiredTier.toLowerCase());

    if (!hasAccess) {
      throw new ForbiddenException(`This feature requires ${requiredTier} subscription`);
    }
    return true;
  }
}
