import { Injectable, Logger, Optional, ServiceUnavailableException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { randomUUID } from 'crypto';
import { Subscription, SubscriptionTier, SubscriptionStatus } from './entities/subscription.entity';
import { Invoice } from './entities/invoice.entity';

export interface CreateSubscriptionDto {
  tier: SubscriptionTier;
  cycle: 'monthly' | 'annual';
  paymentMethodId?: string;
}

@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);

  constructor(
    @InjectRepository(Subscription)
    private readonly subRepo: Repository<Subscription>,
    @InjectRepository(Invoice)
    private readonly invoiceRepo: Repository<Invoice>,
    @Optional() private readonly dataSource?: DataSource,
  ) {}

  async createOrUpdateSubscription(userId: string, dto: CreateSubscriptionDto) {
    const expiresAt = new Date();
    expiresAt.setMonth(expiresAt.getMonth() + (dto.cycle === 'annual' ? 12 : 1));

    const isStripeConfigured = Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_SECRET_KEY !== 'mock');
    const isProd = process.env.NODE_ENV === 'production';

    if (isProd && !isStripeConfigured) {
      throw new ServiceUnavailableException(
        'Billing checkout is unavailable in production until Stripe payment processing is configured.',
      );
    }
    if (isProd && isStripeConfigured) {
      throw new ServiceUnavailableException(
        'Verified Stripe Checkout webhook integration is required before activating paid plans in production.',
      );
    }

    const stripeSubId = `sub_test_mock_${randomUUID().slice(0, 12)}`;
    const stripeCustId = `cus_test_mock_${randomUUID().slice(0, 12)}`;

    if (isStripeConfigured) {
      this.logger.log(`[Stripe Test Mode] Initializing subscription for user ${userId} to ${dto.tier}`);
    }

    const tierPrices: Record<SubscriptionTier, number> = {
      [SubscriptionTier.FREE]: 0,
      [SubscriptionTier.PRO]: dto.cycle === 'annual' ? 10 : 1,
      [SubscriptionTier.TEAM]: dto.cycle === 'annual' ? 50 : 5,
      [SubscriptionTier.ENTERPRISE]: 299,
    };

    const runBillingMutation = async (
      sRepo: Repository<Subscription>,
      iRepo: Repository<Invoice>,
    ) => {
      let sub = await sRepo.findOne({ where: { userId } });

      if (sub) {
        sub.tier = dto.tier;
        sub.cycle = dto.cycle;
        sub.status = SubscriptionStatus.ACTIVE;
        sub.expiresAt = expiresAt;
        sub.stripeSubscriptionId = stripeSubId;
        sub = await sRepo.save(sub);
      } else {
        sub = sRepo.create({
          userId,
          tier: dto.tier,
          cycle: dto.cycle,
          status: SubscriptionStatus.ACTIVE,
          stripeCustomerId: stripeCustId,
          stripeSubscriptionId: stripeSubId,
          expiresAt,
        });
        sub = await sRepo.save(sub);
      }

      const invoice = iRepo.create({
        userId,
        invoiceNumber: `CAMB-${randomUUID().replace(/-/g, '').slice(0, 10).toUpperCase()}`,
        amount: tierPrices[dto.tier] || 0,
        currency: 'USD',
        status: 'Paid',
        planName: `Cambium ${dto.tier.toUpperCase()} (${dto.cycle})`,
        paymentMethod: isStripeConfigured ? 'Stripe Checkout (Card)' : 'Simulated Test Card (••4242)',
      });
      await iRepo.save(invoice);

      return { sub, invoice };
    };

    const { sub, invoice } = this.dataSource
      ? await this.dataSource.transaction((manager) =>
          runBillingMutation(
            manager.getRepository(Subscription),
            manager.getRepository(Invoice),
          ),
        )
      : await runBillingMutation(this.subRepo, this.invoiceRepo);

    return {
      success: true,
      subscription: sub,
      invoice,
      message: `Successfully subscribed to ${dto.tier} tier (${dto.cycle})`,
    };
  }

  async getInvoices(userId: string) {
    const invoices = await this.invoiceRepo.find({
      where: { userId },
      order: { createdAt: 'DESC' },
    });
    return { invoices, total: invoices.length };
  }

  async getSubscription(userId: string) {
    const sub = await this.subRepo.findOne({ where: { userId } });
    return sub || { tier: SubscriptionTier.FREE, status: SubscriptionStatus.ACTIVE };
  }

  async cancelSubscription(userId: string) {
    const sub = await this.subRepo.findOne({ where: { userId } });
    if (sub) {
      sub.status = SubscriptionStatus.CANCELED;
      await this.subRepo.save(sub);
    }
    return { success: true, message: 'Subscription successfully scheduled for cancellation' };
  }
}

