import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { randomUUID } from 'crypto';
import { Subscription, SubscriptionTier, SubscriptionStatus } from './entities/subscription.entity';
import { Invoice } from './entities/invoice.entity';
import { CreditTransaction, CreditTransactionReason } from './entities/credit-transaction.entity';
import { AuditLog } from '../../database/entities/audit-log.entity';
import {
  AUDIT_CHAIN_LOCK_ID,
  AUDIT_GENESIS_HASH,
  AUDIT_HASH_VERSION_V2,
  computeAuditHashV2,
} from '../audit/audit-hash.util';
import type { AuthenticatedUser } from '../auth/guards/jwt-auth.guard';
import { UserRole } from '../users/entities/user.entity';
import {
  PLAN_ENTITLEMENTS,
  assertValidPlanTransition,
  getPlanServerPrice,
  resolveEffectiveSubscription,
} from './plan-entitlements';
import type { AdjustCreditsDto } from './dto/subscribe.dto';

export interface CreateSubscriptionDto {
  tier: SubscriptionTier;
  cycle: 'monthly' | 'annual';
  currency?: 'USD' | 'INR';
  paymentMethodId?: string;
}

const DEFAULT_CURRENCY: 'USD' = 'USD';

@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);

  constructor(
    @InjectRepository(Subscription)
    private readonly subRepo: Repository<Subscription>,
    @InjectRepository(Invoice)
    private readonly invoiceRepo: Repository<Invoice>,
    @Optional() private readonly dataSource?: DataSource,
    @Optional()
    @InjectRepository(CreditTransaction)
    private readonly creditTxRepo?: Repository<CreditTransaction>,
  ) {}

  private extractReturningRows(res: any): any[] {
    if (Array.isArray(res) && Array.isArray(res[0])) return res[0];
    return Array.isArray(res) ? res : [];
  }

  private sanitizePaymentChannelLabel(raw?: string): string {
    const val = (raw || '').toLowerCase();
    if (val.includes('upi')) return 'Simulated Preview UPI';
    if (val.includes('grant') || val.includes('po')) return 'Simulated Preview Grant PO';
    return 'Simulated Preview Card';
  }

  /**
   * Appends a hash-chained billing audit record under the shared advisory lock.
   * Never swallows PostgreSQL errors inside an active transaction (prevents silent rollbacks).
   */
  private async appendBillingAudit(
    manager: EntityManager | undefined,
    actorId: string,
    action: 'CREATE' | 'UPDATE',
    entityName: string,
    entityId: string,
    payload: Record<string, any>,
  ): Promise<void> {
    if (!manager || typeof manager.query !== 'function') return;

    const auditRepo = manager.getRepository(AuditLog);
    const invRepo = manager.getRepository(Invoice);
    if (!auditRepo || (auditRepo as unknown) === (invRepo as unknown) || typeof auditRepo.save !== 'function') {
      return;
    }

    await manager.query(`SELECT pg_advisory_xact_lock(${AUDIT_CHAIN_LOCK_ID})`);
    const prevRows = await manager.query(
      `SELECT current_hash FROM public.audit_logs ORDER BY chain_seq DESC LIMIT 1`,
    );
    const previousHash = prevRows?.[0]?.current_hash || AUDIT_GENESIS_HASH;
    const timestamp = new Date();
    const timestampIso = timestamp.toISOString();

    const userOrgRows = await manager.query(
      `SELECT organization_id FROM public.users WHERE id = $1 LIMIT 1`,
      [actorId],
    );
    const organizationId: string | null = userOrgRows?.[0]?.organization_id ?? null;

    const currentHash = computeAuditHashV2({
      previousHash,
      timestampIso,
      action,
      entityName,
      entityId,
      userId: actorId,
      organizationId,
      payload,
    });

    await auditRepo.save(
      auditRepo.create({
        entityName,
        entityId,
        action,
        userId: actorId,
        organizationId,
        hashVersion: AUDIT_HASH_VERSION_V2,
        payload,
        previousHash,
        currentHash,
        createdAt: timestamp,
      }),
    );
  }

  formatSubscriptionSnapshot(sub: Subscription | null | undefined) {
    const effective = resolveEffectiveSubscription(sub);
    const isProd = process.env.NODE_ENV === 'production';
    const creditsBonus =
      sub && typeof sub.creditsBonus === 'number' ? Math.max(0, sub.creditsBonus) : 0;
    const creditsUsed =
      sub && typeof sub.creditsUsed === 'number' ? Math.max(0, sub.creditsUsed) : 0;
    const rawAllowance =
      sub && typeof sub.creditsAllowance === 'number'
        ? Math.max(0, sub.creditsAllowance)
        : effective.entitlements.monthlyCredits;
    const effectiveAllowance =
      effective.tier === SubscriptionTier.FREE
        ? PLAN_ENTITLEMENTS[SubscriptionTier.FREE].monthlyCredits
        : rawAllowance;
    const totalPool = effectiveAllowance + creditsBonus;
    const creditsRemaining = Math.max(0, totalPool - creditsUsed);
    const expiresAtIso = sub?.expiresAt ? new Date(sub.expiresAt).toISOString() : null;

    return {
      id: sub?.id ?? null,
      tier: effective.tier,
      configuredTier: effective.configuredTier,
      cycle: sub?.cycle ?? 'monthly',
      status: effective.status,
      isExpired: effective.isExpired,
      currency: sub?.currency ?? 'USD',
      entitlements: effective.entitlements,
      creditsAllowance: effectiveAllowance,
      creditsBonus,
      creditsUsed,
      creditsRemaining,
      tokensUsed: creditsUsed,
      tokensTotal: totalPool,
      expiresAt: expiresAtIso,
      renewalDate: expiresAtIso
        ? new Date(expiresAtIso).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          })
        : null,
      canceledAt: sub?.canceledAt ? new Date(sub.canceledAt).toISOString() : null,
      cancelAtPeriodEnd: Boolean(sub?.cancelAtPeriodEnd),
      paymentMethod: null,
      paymentProviderConfigured: false,
      checkoutMode: isProd ? 'disabled_in_production' : 'non_prod_preview',
    };
  }

  async createOrUpdateSubscription(userId: string, dto: CreateSubscriptionDto) {
    const isStripeConfigured = Boolean(
      process.env.STRIPE_SECRET_KEY && process.env.STRIPE_SECRET_KEY !== 'mock',
    );
    const isProd = process.env.NODE_ENV === 'production';

    if (isProd && !isStripeConfigured) {
      throw new ServiceUnavailableException(
        'Billing checkout is unavailable in production until a payment provider is configured.',
      );
    }
    if (isProd && isStripeConfigured) {
      throw new ServiceUnavailableException(
        'Verified payment webhook integration is required before activating paid plans in production.',
      );
    }

    const currency: 'USD' | 'INR' = dto.currency === 'INR' ? 'INR' : DEFAULT_CURRENCY;
    const expiresAt = new Date();
    expiresAt.setMonth(expiresAt.getMonth() + (dto.cycle === 'annual' ? 12 : 1));
    const serverPrice = getPlanServerPrice(dto.tier, dto.cycle, currency);
    const allowance = PLAN_ENTITLEMENTS[dto.tier]?.monthlyCredits ?? 1000;
    const channelLabel = this.sanitizePaymentChannelLabel(dto.paymentMethodId);
    const previewSubId = `sub_preview_${randomUUID().slice(0, 12)}`;
    const previewCustId = `cus_preview_${randomUUID().slice(0, 12)}`;

    const runBillingMutation = async (
      sRepo: Repository<Subscription>,
      iRepo: Repository<Invoice>,
      manager?: EntityManager,
    ) => {
      const existing =
        typeof sRepo.createQueryBuilder === 'function'
          ? await sRepo
              .createQueryBuilder('s')
              .setLock('pessimistic_write')
              .where('s.user_id = :userId', { userId })
              .getOne()
          : await sRepo.findOne({ where: { userId } });

      assertValidPlanTransition(existing, dto.tier);

      let sub: Subscription;
      const isCreate = !existing;
      if (existing) {
        existing.tier = dto.tier;
        existing.cycle = dto.cycle;
        existing.currency = currency;
        existing.status = SubscriptionStatus.ACTIVE;
        existing.expiresAt = expiresAt;
        existing.periodStart = new Date();
        existing.canceledAt = null;
        existing.cancelAtPeriodEnd = false;
        existing.creditsAllowance = allowance;
        existing.creditsUsed = 0;
        existing.stripeSubscriptionId = previewSubId;
        sub = await sRepo.save(existing);
      } else {
        sub = sRepo.create({
          userId,
          tier: dto.tier,
          cycle: dto.cycle,
          currency,
          status: SubscriptionStatus.ACTIVE,
          stripeCustomerId: previewCustId,
          stripeSubscriptionId: previewSubId,
          creditsAllowance: allowance,
          creditsUsed: 0,
          creditsBonus: 0,
          periodStart: new Date(),
          canceledAt: null,
          cancelAtPeriodEnd: false,
          expiresAt,
        });
        sub = await sRepo.save(sub);
      }

      const invoice = iRepo.create({
        userId,
        subscriptionId: sub.id,
        invoiceNumber: `CAMB-${randomUUID().replace(/-/g, '').slice(0, 10).toUpperCase()}`,
        amount: serverPrice,
        currency,
        status: 'Preview',
        planName: `Cambium ${dto.tier.toUpperCase()} (${dto.cycle}, preview)`,
        paymentMethod: channelLabel,
      });
      const savedInvoice = await iRepo.save(invoice);

      if (manager && this.creditTxRepo) {
        const txRepo = manager.getRepository(CreditTransaction);
        await txRepo.save(
          txRepo.create({
            userId,
            subscriptionId: sub.id,
            delta: allowance,
            reason: 'PLAN_ALLOCATION',
            actorId: userId,
            note: `Preview plan allocation (${dto.tier}, ${dto.cycle})`,
          }),
        );
      }

      await this.appendBillingAudit(
        manager,
        userId,
        isCreate ? 'CREATE' : 'UPDATE',
        'subscriptions',
        sub.id,
        {
          event: 'BILLING_SUBSCRIPTION_CHANGED',
          tier: sub.tier,
          cycle: sub.cycle,
          currency,
          amount: serverPrice,
          mode: 'non_prod_preview',
          invoiceNumber: savedInvoice.invoiceNumber,
        },
      );

      return { sub, invoice: savedInvoice };
    };

    const { sub, invoice } = this.dataSource
      ? await this.dataSource.transaction((manager) =>
          runBillingMutation(
            manager.getRepository(Subscription),
            manager.getRepository(Invoice),
            manager,
          ),
        )
      : await runBillingMutation(this.subRepo, this.invoiceRepo);

    return {
      success: true,
      subscription: this.formatSubscriptionSnapshot(sub),
      invoice,
      message: `Preview subscription updated to ${dto.tier} (${dto.cycle}).`,
    };
  }

  async getInvoices(userId: string) {
    const invoices = await this.invoiceRepo.find({
      where: { userId },
      order: { createdAt: 'DESC' },
      take: 100,
    });
    return { invoices, total: invoices.length };
  }

  async getInvoiceById(userId: string, invoiceId: string) {
    const invoice = await this.invoiceRepo.findOne({
      where: { id: invoiceId, userId },
    });
    if (!invoice) {
      throw new NotFoundException('Invoice not found.');
    }
    return { success: true, invoice };
  }

  async getSubscription(userId: string) {
    const sub = await this.subRepo.findOne({ where: { userId } });
    return this.formatSubscriptionSnapshot(sub);
  }

  async cancelSubscription(userId: string) {
    const runCancel = async (sRepo: Repository<Subscription>, manager?: EntityManager) => {
      const sub =
        typeof sRepo.createQueryBuilder === 'function'
          ? await sRepo
              .createQueryBuilder('s')
              .setLock('pessimistic_write')
              .where('s.user_id = :userId', { userId })
              .getOne()
          : await sRepo.findOne({ where: { userId } });

      if (!sub || sub.status === SubscriptionStatus.CANCELED) {
        return { sub, changed: false };
      }

      if (sub.status === SubscriptionStatus.PAST_DUE) {
        throw new ConflictException(
          'Cannot cancel a past-due subscription until payment status is resolved.',
        );
      }

      sub.status = SubscriptionStatus.CANCELED;
      sub.canceledAt = new Date();
      sub.cancelAtPeriodEnd = false;
      const saved = await sRepo.save(sub);

      await this.appendBillingAudit(manager, userId, 'UPDATE', 'subscriptions', saved.id, {
        event: 'BILLING_SUBSCRIPTION_CANCELED',
        previousTier: saved.tier,
        effectiveTier: SubscriptionTier.FREE,
      });

      return { sub: saved, changed: true };
    };

    const { sub, changed } = this.dataSource
      ? await this.dataSource.transaction((manager) =>
          runCancel(manager.getRepository(Subscription), manager),
        )
      : await runCancel(this.subRepo);

    return {
      success: true,
      subscription: this.formatSubscriptionSnapshot(sub),
      message: changed
        ? 'Your subscription has been canceled. Your account is now on Scholar Free.'
        : 'Your account is already on Scholar Free.',
    };
  }

  async getCreditTransactions(userId: string) {
    if (!this.creditTxRepo) {
      return { transactions: [], total: 0 };
    }
    const transactions = await this.creditTxRepo.find({
      where: { userId },
      order: { createdAt: 'DESC' },
      take: 50,
    });
    return { transactions, total: transactions.length };
  }

  /**
   * Atomically deducts credits respecting effective subscription status, expiresAt,
   * default Free allowance, and insert-first idempotency (prevents tx abort on retries).
   */
  async consumeCredits(
    userId: string,
    amount: number,
    reason: CreditTransactionReason = 'AI_CONSUMPTION',
    idempotencyKey?: string,
    note?: string,
  ) {
    if (!Number.isInteger(amount) || amount <= 0 || amount > 100000) {
      throw new BadRequestException('Credit consumption amount must be a positive integer (1..100000).');
    }
    if (!this.dataSource) {
      throw new ServiceUnavailableException('Credit ledger database connection unavailable.');
    }

    return this.dataSource.transaction(async (manager) => {
      // Ensure brand-new Free users have an authoritative row to lock and debit
      await manager.query(
        `INSERT INTO public.subscriptions (user_id, tier, cycle, status, credits_allowance, credits_used, credits_bonus)
         VALUES ($1, 'free', 'monthly', 'active', $2, 0, 0)
         ON CONFLICT (user_id) DO NOTHING`,
        [userId, PLAN_ENTITLEMENTS[SubscriptionTier.FREE].monthlyCredits],
      );

      // Lock subscription row first to compute effective allowance safely
      const lockedRows = await manager.query(
        `SELECT id, tier, status, expires_at, credits_allowance, credits_bonus, credits_used
         FROM public.subscriptions
         WHERE user_id = $1
         LIMIT 1
         FOR UPDATE`,
        [userId],
      );
      const subRow = lockedRows?.[0];
      if (!subRow) {
        throw new ForbiddenException('Subscription account unavailable.');
      }

      // Claim idempotency key FIRST so concurrent retries never throw 23505 or abort tx
      if (idempotencyKey) {
        const claimRaw = await manager.query(
          `INSERT INTO public.credit_transactions (user_id, subscription_id, delta, reason, idempotency_key, actor_id, note)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           ON CONFLICT (user_id, idempotency_key) WHERE idempotency_key IS NOT NULL
           DO NOTHING
           RETURNING id`,
          [userId, subRow.id, -amount, reason, idempotencyKey, userId, note || null],
        );
        const claimed = this.extractReturningRows(claimRaw);
        if (!claimed[0]) {
          const current = await manager.getRepository(Subscription).findOne({ where: { userId } });
          return {
            applied: false,
            duplicate: true,
            subscription: this.formatSubscriptionSnapshot(current),
          };
        }
      }

      const effective = resolveEffectiveSubscription({
        tier: subRow.tier as SubscriptionTier,
        status: subRow.status as SubscriptionStatus,
        expiresAt: subRow.expires_at ? new Date(subRow.expires_at) : undefined,
      });
      const effectiveAllowance =
        effective.tier === SubscriptionTier.FREE
          ? PLAN_ENTITLEMENTS[SubscriptionTier.FREE].monthlyCredits
          : Math.max(0, Number(subRow.credits_allowance));
      const bonus = Math.max(0, Number(subRow.credits_bonus));
      const used = Math.max(0, Number(subRow.credits_used));

      if (effectiveAllowance + bonus - used < amount) {
        // Throws inside transaction -> rolls back claimed credit_transactions row cleanly
        throw new ForbiddenException('Insufficient AI credits remaining.');
      }

      const updateRaw = await manager.query(
        `UPDATE public.subscriptions
         SET credits_used = credits_used + $2,
             updated_at = NOW()
         WHERE id = $1
         RETURNING id, credits_allowance, credits_bonus, credits_used`,
        [subRow.id, amount],
      );
      const updatedRows = this.extractReturningRows(updateRaw);
      if (!updatedRows[0]) {
        throw new ConflictException('Unable to debit credits due to concurrent state change.');
      }

      if (!idempotencyKey) {
        await manager.query(
          `INSERT INTO public.credit_transactions (user_id, subscription_id, delta, reason, idempotency_key, actor_id, note)
           VALUES ($1, $2, $3, $4, NULL, $5, $6)`,
          [userId, subRow.id, -amount, reason, userId, note || null],
        );
      }

      const nextUsed = Number(updatedRows[0].credits_used);
      return {
        applied: true,
        duplicate: false,
        creditsUsed: nextUsed,
        creditsRemaining: Math.max(0, effectiveAllowance + bonus - nextUsed),
      };
    });
  }

  /**
   * SuperAdmin-only atomic credit balance adjustment using insert-first idempotency
   * (prevents 23505 tx aborts) and advisory-locked audit logging.
   */
  async adjustCredits(admin: AuthenticatedUser, dto: AdjustCreditsDto) {
    if (!admin?.id || admin.role !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenException('Only platform administrators may adjust credit balances.');
    }
    if (!Number.isInteger(dto.delta) || dto.delta === 0 || Math.abs(dto.delta) > 1000000) {
      throw new BadRequestException('delta must be a non-zero integer within [-1000000, 1000000].');
    }
    if (!this.dataSource) {
      throw new ServiceUnavailableException('Credit ledger database connection unavailable.');
    }

    return this.dataSource.transaction(async (manager) => {
      const subRows = await manager.query(
        `SELECT id, credits_allowance, credits_bonus, credits_used
         FROM public.subscriptions
         WHERE user_id = $1
         LIMIT 1
         FOR UPDATE`,
        [dto.userId],
      );
      const subRow = subRows?.[0];
      if (!subRow) {
        throw new ConflictException('Credit adjustment failed: target subscription missing.');
      }

      // Claim idempotency key FIRST so retries never trigger 23505 or double-apply bonus
      const claimRaw = await manager.query(
        `INSERT INTO public.credit_transactions (user_id, subscription_id, delta, reason, idempotency_key, actor_id, note)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (user_id, idempotency_key) WHERE idempotency_key IS NOT NULL
         DO NOTHING
         RETURNING id`,
        [dto.userId, subRow.id, dto.delta, dto.reason, dto.idempotencyKey, admin.id, dto.note || null],
      );
      const claimed = this.extractReturningRows(claimRaw);
      if (!claimed[0]) {
        return { success: true, applied: false, duplicate: true };
      }

      const raw = await manager.query(
        `UPDATE public.subscriptions
         SET credits_bonus = credits_bonus + $2,
             updated_at = NOW()
         WHERE id = $1
           AND (credits_bonus + $2) >= 0
           AND (credits_allowance + credits_bonus + $2 - credits_used) >= 0
         RETURNING id, credits_allowance, credits_bonus, credits_used`,
        [subRow.id, dto.delta],
      );
      const updatedRows = this.extractReturningRows(raw);
      if (!updatedRows[0]) {
        // Throws inside transaction -> rolls back the claimed credit_transactions row atomically
        throw new ConflictException(
          'Credit adjustment failed: adjustment would result in a negative balance.',
        );
      }

      await this.appendBillingAudit(manager, admin.id, 'UPDATE', 'subscriptions', updatedRows[0].id, {
        event: 'BILLING_CREDITS_ADJUSTED',
        targetUserId: dto.userId,
        delta: dto.delta,
        reason: dto.reason,
        idempotencyKey: dto.idempotencyKey,
      });

      const row = updatedRows[0];
      return {
        success: true,
        applied: true,
        duplicate: false,
        creditsAllowance: Number(row.credits_allowance),
        creditsBonus: Number(row.credits_bonus),
        creditsUsed: Number(row.credits_used),
        creditsRemaining: Math.max(
          0,
          Number(row.credits_allowance) + Number(row.credits_bonus) - Number(row.credits_used),
        ),
      };
    });
  }
}
