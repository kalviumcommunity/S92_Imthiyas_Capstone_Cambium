import 'reflect-metadata';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { Reflector } from '@nestjs/core';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ROLES_KEY } from '../auth/decorators/roles.decorator';
import { SubscriptionGuard } from '../auth/guards/subscription.guard';
import { UserRole } from '../users/entities/user.entity';
import { BillingController } from './billing.controller';
import { BillingService } from './billing.service';
import { AdjustCreditsDto } from './dto/subscribe.dto';
import { SubscriptionStatus, SubscriptionTier } from './entities/subscription.entity';
import { resolveEffectiveSubscription } from './plan-entitlements';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const ADMIN_ID = '99999999-9999-4999-8999-999999999999';
const INV_B = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

describe('Security Remediation 003 (Slice 3) — Billing Integrity & Subscription Authority', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  describe('SubscriptionGuard & effective entitlement resolution', () => {
    it('prefers authoritative DB state over a stale JWT subscriptionTier claim', async () => {
      const reflector = { get: vi.fn().mockReturnValue('pro') } as unknown as Reflector;
      const subRepo = {
        findOne: vi.fn().mockResolvedValue({
          userId: USER_A,
          tier: SubscriptionTier.FREE,
          status: SubscriptionStatus.ACTIVE,
        }),
      } as any;

      const guard = new SubscriptionGuard(reflector, subRepo);
      const ctx: any = {
        getHandler: () => ({}),
        switchToHttp: () => ({
          getRequest: () => ({
            user: { id: USER_A, role: UserRole.PI, subscriptionTier: 'enterprise' },
          }),
        }),
      };

      await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
      expect(subRepo.findOne).toHaveBeenCalledWith({ where: { userId: USER_A } });
    });

    it('revokes paid access when ACTIVE or TRIALING subscription expiresAt has elapsed', async () => {
      const reflector = { get: vi.fn().mockReturnValue('pro') } as unknown as Reflector;
      const expiredDate = new Date(Date.now() - 60_000);
      const subRepo = {
        findOne: vi.fn().mockResolvedValue({
          userId: USER_A,
          tier: SubscriptionTier.PRO,
          status: SubscriptionStatus.ACTIVE,
          expiresAt: expiredDate,
        }),
      } as any;

      const guard = new SubscriptionGuard(reflector, subRepo);
      const ctx: any = {
        getHandler: () => ({}),
        switchToHttp: () => ({
          getRequest: () => ({ user: { id: USER_A, role: UserRole.PI } }),
        }),
      };

      await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);

      const eff = resolveEffectiveSubscription({
        tier: SubscriptionTier.PRO,
        status: SubscriptionStatus.TRIALING,
        expiresAt: expiredDate,
      });
      expect(eff.tier).toBe(SubscriptionTier.FREE);
      expect(eff.status).toBe(SubscriptionStatus.EXPIRED);
      expect(eff.isExpired).toBe(true);
    });
  });

  describe('Subscription lifecycle, production fail-closed & invoice ownership', () => {
    it('fails closed in production even if STRIPE_SECRET_KEY is configured', async () => {
      process.env.NODE_ENV = 'production';
      process.env.STRIPE_SECRET_KEY = 'sk_live_placeholder_not_integrated';
      const svc = new BillingService({} as any, {} as any);

      await expect(
        svc.createOrUpdateSubscription(USER_A, {
          tier: SubscriptionTier.PRO,
          cycle: 'monthly',
        }),
      ).rejects.toThrow(ServiceUnavailableException);
    });

    it('blocks self-service ENTERPRISE activation, FREE target via /subscribe, and PAST_DUE reactivation', async () => {
      process.env.NODE_ENV = 'test';
      const makeSvc = (existing: any) => {
        const subRepo = {
          findOne: vi.fn().mockResolvedValue(existing),
          create: vi.fn((x: any) => ({ id: 'sub-1', ...x })),
          save: vi.fn(async (s: any) => s),
        };
        const invRepo = {
          create: vi.fn((x: any) => ({ id: 'inv-1', ...x })),
          save: vi.fn(async (i: any) => i),
        };
        return new BillingService(subRepo as any, invRepo as any);
      };

      await expect(
        makeSvc(null).createOrUpdateSubscription(USER_A, {
          tier: SubscriptionTier.ENTERPRISE,
          cycle: 'annual',
        }),
      ).rejects.toThrow(ForbiddenException);

      await expect(
        makeSvc(null).createOrUpdateSubscription(USER_A, {
          tier: SubscriptionTier.FREE,
          cycle: 'monthly',
        }),
      ).rejects.toThrow(ConflictException);

      await expect(
        makeSvc({ id: 'sub-pd', userId: USER_A, tier: SubscriptionTier.PRO, status: SubscriptionStatus.PAST_DUE })
          .createOrUpdateSubscription(USER_A, {
            tier: SubscriptionTier.PRO,
            cycle: 'monthly',
          }),
      ).rejects.toThrow(ConflictException);
    });

    it('cancels subscription idempotently and returns effective FREE snapshot without raw card data', async () => {
      const storedSub: any = {
        id: 'sub-1',
        userId: USER_A,
        tier: SubscriptionTier.PRO,
        cycle: 'monthly',
        status: SubscriptionStatus.ACTIVE,
        creditsAllowance: 10000,
        creditsBonus: 0,
        creditsUsed: 250,
      };
      const subRepo = {
        findOne: vi.fn().mockResolvedValue(storedSub),
        save: vi.fn(async (s: any) => s),
      };
      const svc = new BillingService(subRepo as any, {} as any);

      const first = await svc.cancelSubscription(USER_A);
      expect(first.success).toBe(true);
      expect(first.subscription.tier).toBe(SubscriptionTier.FREE);
      expect(first.subscription.status).toBe(SubscriptionStatus.CANCELED);
      expect(first.subscription.paymentMethod).toBeNull();

      // Second call is idempotent
      const second = await svc.cancelSubscription(USER_A);
      expect(second.success).toBe(true);
      expect(subRepo.save).toHaveBeenCalledTimes(1);
    });

    it('strictly scopes getInvoiceById to authenticated owner', async () => {
      const invRepo = {
        findOne: vi.fn(async ({ where }: any) =>
          where.id === INV_B && where.userId === USER_B ? { id: INV_B, userId: USER_B } : null,
        ),
      };
      const svc = new BillingService({} as any, invRepo as any);
      await expect(svc.getInvoiceById(USER_A, INV_B)).rejects.toThrow(NotFoundException);
      await expect(svc.getInvoiceById(USER_B, INV_B)).resolves.toMatchObject({
        success: true,
        invoice: { id: INV_B },
      });
    });

    it('does not persist raw card digits or UPI IDs in preview invoice paymentMethod', async () => {
      process.env.NODE_ENV = 'test';
      const subRepo = {
        findOne: vi.fn().mockResolvedValue(null),
        create: vi.fn((x: any) => ({ id: 'sub-1', ...x })),
        save: vi.fn(async (s: any) => s),
      };
      const invRepo = {
        create: vi.fn((x: any) => ({ id: 'inv-1', ...x })),
        save: vi.fn(async (i: any) => i),
      };
      const svc = new BillingService(subRepo as any, invRepo as any);
      const res = await svc.createOrUpdateSubscription(USER_A, {
        tier: SubscriptionTier.PRO,
        cycle: 'monthly',
        paymentMethodId: 'card:4111222233334444',
      });
      expect(res.invoice.paymentMethod).not.toContain('4111');
      expect(res.invoice.status).toBe('Preview');
    });
  });

  describe('Atomic credit consumption & SuperAdmin-only adjustment', () => {
    it('restricts POST /billing/credits/adjust to SuperAdmin and validates AdjustCreditsDto', async () => {
      const roles = Reflect.getMetadata(ROLES_KEY, BillingController.prototype.adjustCredits) as string[];
      expect(roles).toEqual([UserRole.SUPER_ADMIN]);

      const badDto = plainToInstance(AdjustCreditsDto, {
        userId: 'not-a-uuid',
        delta: 9_999_999,
        reason: 'INVALID',
        idempotencyKey: 'x',
      });
      const errs = await validate(badDto);
      const props = new Set(errs.map((e) => e.property));
      expect(props.has('userId')).toBe(true);
      expect(props.has('delta')).toBe(true);
      expect(props.has('reason')).toBe(true);
      expect(props.has('idempotencyKey')).toBe(true);

      const svc = new BillingService({} as any, {} as any, { transaction: vi.fn() } as any);
      await expect(
        svc.adjustCredits(
          { id: USER_A, email: 'rd@uni.edu', role: UserRole.RD_DIRECTOR },
          { userId: USER_A, delta: 100, reason: 'ADMIN_ADJUSTMENT', idempotencyKey: 'adj-1234' },
        ),
      ).rejects.toThrow(ForbiddenException);

      await expect(
        svc.adjustCredits(
          { id: ADMIN_ID, email: 'admin@cambium.org', role: UserRole.SUPER_ADMIN },
          { userId: USER_A, delta: 0, reason: 'ADMIN_ADJUSTMENT', idempotencyKey: 'adj-zero' },
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects overdraft, canceled stale paid allowance, and double-spend via insert-first idempotency', async () => {
      const managerQuery = vi.fn();
      const txSubRepo = {
        findOne: vi.fn().mockResolvedValue({
          userId: USER_A,
          tier: SubscriptionTier.PRO,
          status: SubscriptionStatus.CANCELED,
          creditsAllowance: 10000,
          creditsBonus: 500,
          creditsUsed: 980,
        }),
      };
      const dataSource = {
        transaction: vi.fn(async (cb: any) =>
          cb({
            query: managerQuery,
            getRepository: vi.fn(() => txSubRepo),
          }),
        ),
      };
      const svc = new BillingService({} as any, {} as any, dataSource as any);

      // Snapshot adds bonus credits properly even on downgraded paid rows (1000 + 500 = 1500, not Math.max(1000, 500))
      const snap = svc.formatSubscriptionSnapshot({
        tier: SubscriptionTier.PRO,
        status: SubscriptionStatus.CANCELED,
        creditsAllowance: 10000,
        creditsBonus: 500,
        creditsUsed: 980,
      } as any);
      expect(snap.tokensTotal).toBe(1500);
      expect(snap.creditsRemaining).toBe(520);

      // Canceled Pro user cannot spend stale 10,000 allowance (effective pool is 1000 + 0 = 1000)
      managerQuery
        .mockResolvedValueOnce([]) // upsert default free row
        .mockResolvedValueOnce([{ id: 'sub-1', tier: 'pro', status: 'canceled', expires_at: null, credits_allowance: 10000, credits_bonus: 0, credits_used: 980 }])
        .mockResolvedValueOnce([[{ id: 'tx-claim' }], 1]); // insert-first claim
      await expect(
        svc.consumeCredits(USER_A, 50, 'AI_CONSUMPTION', 'idem-overdraft-1'),
      ).rejects.toThrow(ForbiddenException);

      // Valid deduction uses insert-first claim + UPDATE returning [[row], 1]
      managerQuery
        .mockResolvedValueOnce([]) // upsert
        .mockResolvedValueOnce([{ id: 'sub-1', tier: 'free', status: 'active', expires_at: null, credits_allowance: 1000, credits_bonus: 0, credits_used: 0 }])
        .mockResolvedValueOnce([[{ id: 'tx-claim-ok' }], 1])
        .mockResolvedValueOnce([[{ id: 'sub-1', credits_allowance: 1000, credits_bonus: 0, credits_used: 50 }], 1]);
      const ok = await svc.consumeCredits(USER_A, 50, 'AI_CONSUMPTION', 'idem-ok-1');
      expect(ok).toEqual({ applied: true, duplicate: false, creditsUsed: 50, creditsRemaining: 950 });

      // Duplicate idempotency key returns ON CONFLICT DO NOTHING ([[], 0]) without updating or throwing 23505
      managerQuery
        .mockResolvedValueOnce([]) // upsert
        .mockResolvedValueOnce([{ id: 'sub-1', tier: 'free', status: 'active', expires_at: null, credits_allowance: 1000, credits_bonus: 0, credits_used: 50 }])
        .mockResolvedValueOnce([[], 0]);
      const replay = await svc.consumeCredits(USER_A, 50, 'AI_CONSUMPTION', 'idem-ok-1');
      expect(replay.duplicate).toBe(true);
      expect(replay.applied).toBe(false);
    });

    it('blocks PAST_DUE cancellation bypass and rejects negative balance on adjustCredits with insert-first idempotency', async () => {
      // PAST_DUE cannot be canceled to bypass payment-resolution lock
      const pdRepo = {
        findOne: vi.fn().mockResolvedValue({
          id: 'sub-pd',
          userId: USER_A,
          tier: SubscriptionTier.PRO,
          status: SubscriptionStatus.PAST_DUE,
        }),
        save: vi.fn(),
      };
      const pdSvc = new BillingService(pdRepo as any, {} as any);
      await expect(pdSvc.cancelSubscription(USER_A)).rejects.toThrow(ConflictException);
      expect(pdRepo.save).not.toHaveBeenCalled();

      // adjustCredits claims idempotency first, then rejects negative balance when UPDATE returns [[], 0]
      const managerQuery = vi.fn()
        .mockResolvedValueOnce([{ id: 'sub-1', credits_allowance: 1000, credits_bonus: 0, credits_used: 0 }])
        .mockResolvedValueOnce([[{ id: 'tx-claim' }], 1])
        .mockResolvedValueOnce([[], 0]);
      const dataSource = {
        transaction: vi.fn(async (cb: any) => cb({ query: managerQuery, getRepository: vi.fn(() => ({})) })),
      };
      const svc = new BillingService({} as any, {} as any, dataSource as any);
      await expect(
        svc.adjustCredits(
          { id: ADMIN_ID, email: 'admin@cambium.org', role: UserRole.SUPER_ADMIN },
          { userId: USER_A, delta: -5000, reason: 'ADMIN_ADJUSTMENT', idempotencyKey: 'adj-neg-1' },
        ),
      ).rejects.toThrow(ConflictException);

      // Duplicate adjustCredits returns cleanly without double-update
      managerQuery
        .mockResolvedValueOnce([{ id: 'sub-1', credits_allowance: 1000, credits_bonus: 0, credits_used: 0 }])
        .mockResolvedValueOnce([[], 0]);
      const dupAdj = await svc.adjustCredits(
        { id: ADMIN_ID, email: 'admin@cambium.org', role: UserRole.SUPER_ADMIN },
        { userId: USER_A, delta: 500, reason: 'ADMIN_ADJUSTMENT', idempotencyKey: 'adj-dup-1' },
      );
      expect(dupAdj).toEqual({ success: true, applied: false, duplicate: true });
    });
  });

  describe('Migration 024 static invariants', () => {
    it('defines non-negative checks, idempotency unique index, and split RLS policies', () => {
      const sql = readFileSync(
        resolve(__dirname, '../../database/migrations/024_slice3_billing_integrity.sql'),
        'utf8',
      );
      expect(sql).toContain('subscriptions_credits_non_negative_check');
      expect(sql).toContain('uq_credit_transactions_user_idempotency');
      expect(sql).toContain('public.cambium_actor_uuid()');
      expect(sql).toContain('credit_transactions_select');
      expect(sql).toContain('credit_transactions_manage');
      expect(sql).not.toContain('app.current_organization_id');
    });
  });
});
