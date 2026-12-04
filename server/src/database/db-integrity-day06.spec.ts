import { describe, it, expect, vi } from 'vitest';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { of } from 'rxjs';
import { RedisService } from '../common/redis/redis.service';
import { IdempotencyInterceptor } from '../common/interceptors/idempotency.interceptor';
import { FundingService } from '../modules/institution/funding.service';
import { BillingService } from '../modules/billing/billing.service';
import { SubscriptionTier } from '../modules/billing/entities/subscription.entity';
import { BookmarksService } from '../modules/bookmarks/bookmarks.service';
import { ConnectionsService } from '../modules/connections/connections.service';
import { ConnectionStatus } from '../modules/connections/entities/scholar-connection.entity';
import { UserRole } from '../modules/users/entities/user.entity';

describe('Day 06 — Database Constraints, Transactions & Idempotency Integrity', () => {
  it('RedisService.setIfNotExists enforces atomic mutual exclusion in memory fallback mode', async () => {
    const redis = new RedisService();
    const first = await redis.setIfNotExists('lock:day06:1', 'PROCESSING', 60);
    const second = await redis.setIfNotExists('lock:day06:1', 'PROCESSING', 60);

    expect(first).toBe(true);
    expect(second).toBe(false);

    await redis.del('lock:day06:1');
    const afterDel = await redis.setIfNotExists('lock:day06:1', 'PROCESSING', 60);
    expect(afterDel).toBe(true);
  });

  it('IdempotencyInterceptor blocks concurrent duplicate requests via atomic NX lock', async () => {
    const redis = new RedisService();
    const reflector = { getAllAndOverride: vi.fn().mockReturnValue({ required: true }) };
    const interceptor = new IdempotencyInterceptor(reflector as any, redis);

    const makeCtx = () =>
      ({
        getType: () => 'http',
        switchToHttp: () => ({
          getRequest: () => ({
            method: 'POST',
            path: '/api/v1/funding/expenses',
            headers: { 'idempotency-key': 'exp-race-1' },
            user: { id: 'pi-1' },
          }),
          getResponse: () => ({
            statusCode: 201,
            setHeader: vi.fn(),
            status: vi.fn(),
          }),
        }),
        getHandler: () => ({}),
        getClass: () => ({}),
      }) as any;

    const firstObs = await interceptor.intercept(makeCtx(), { handle: () => of({ ok: true }) });
    // Before subscribing/completing, key is PROCESSING -> second concurrent request must throw ConflictException
    await expect(
      interceptor.intercept(makeCtx(), { handle: vi.fn() }),
    ).rejects.toThrow(ConflictException);

    await new Promise<void>((resolve) => {
      firstObs.subscribe({ next: () => resolve() });
    });
  });

  it('FundingService acquires pessimistic_write lock inside transaction on expense creation & settlement', async () => {
    const accountRecord: any = {
      id: 'fa-1',
      organizationId: 'org-1',
      departmentId: 'dept-1',
      projectId: 'proj-1',
      piUserId: 'pi-1',
      financialState: 'SANCTIONED',
      sanctionedAmount: '1000',
      committedAmount: '200',
      spentAmount: '100',
    };
    const expenseRecord: any = {
      id: 'exp-1',
      fundingAccountId: 'fa-1',
      requesterId: 'pi-1',
      amount: '300',
      status: 'COMMITTED',
    };

    const setLockCalls: string[] = [];
    const makeQb = (row: any) => ({
      setLock: vi.fn((mode: string) => {
        setLockCalls.push(mode);
        return makeQb(row);
      }),
      where: vi.fn().mockReturnThis(),
      getOne: vi.fn().mockResolvedValue(row),
    });

    const txAccountRepo = {
      createQueryBuilder: vi.fn(() => makeQb(accountRecord)),
      findOne: vi.fn().mockResolvedValue(accountRecord),
      save: vi.fn(async (a) => a),
    };
    const txExpenseRepo = {
      createQueryBuilder: vi.fn(() => makeQb(expenseRecord)),
      findOne: vi.fn().mockResolvedValue(expenseRecord),
      create: vi.fn((x) => ({ id: 'exp-1', ...x })),
      save: vi.fn(async (e) => e),
    };
    const txLineRepo = { findOne: vi.fn(), save: vi.fn() };

    const mockDataSource: any = {
      transaction: vi.fn(async (cb: any) =>
        cb({
          getRepository: vi.fn((entity: any) => {
            if (entity.name === 'FundingAccount') return txAccountRepo;
            if (entity.name === 'ExpenseRequest') return txExpenseRepo;
            return txLineRepo;
          }),
        }),
      ),
    };

    const mockOutbox: any = { emitWithinTransaction: vi.fn().mockResolvedValue(null) };
    const service = new FundingService(
      {} as any,
      {} as any,
      {} as any,
      mockOutbox,
      mockDataSource,
    );

    const piUser: any = { id: 'pi-1', role: UserRole.PI, organizationId: 'org-1', departmentId: 'dept-1' };
    const created = await service.createExpenseRequest(piUser, {
      fundingAccountId: 'fa-1',
      title: 'HPLC Consumables',
      amount: 300,
    });
    expect(created.success).toBe(true);
    expect(accountRecord.committedAmount).toBe('500');
    expect(setLockCalls).toContain('pessimistic_write');

    // Overdraft attempt inside transaction must reject
    await expect(
      service.createExpenseRequest(piUser, {
        fundingAccountId: 'fa-1',
        title: 'Excess Purchase',
        amount: 500,
      }),
    ).rejects.toThrow(BadRequestException);

    // Concurrent/repeat settlement: first succeeds, second sees APPROVED_PAID under lock and rejects
    const financeUser: any = { id: 'fin-1', role: UserRole.FINANCE_OFFICER, organizationId: 'org-1' };
    const settled = await service.settleExpense('exp-1', financeUser, true);
    expect(settled.data.status).toBe('APPROVED_PAID');
    expect(accountRecord.committedAmount).toBe('200');
    expect(accountRecord.spentAmount).toBe('400');

    await expect(service.settleExpense('exp-1', financeUser, true)).rejects.toThrow(
      BadRequestException,
    );
  });

  it('BillingService runs subscription upsert and UUID-stamped invoice creation inside transaction', async () => {
    const txSubRepo = {
      findOne: vi.fn().mockResolvedValue(null),
      create: vi.fn((x) => ({ id: 'sub-1', ...x })),
      save: vi.fn(async (s) => s),
    };
    const txInvoiceRepo = {
      create: vi.fn((x) => ({ id: 'inv-1', ...x })),
      save: vi.fn(async (i) => i),
    };
    const mockDataSource: any = {
      transaction: vi.fn(async (cb: any) =>
        cb({
          getRepository: vi.fn((entity: any) =>
            entity.name === 'Subscription' ? txSubRepo : txInvoiceRepo,
          ),
        }),
      ),
    };

    const billing = new BillingService({} as any, {} as any, mockDataSource);
    const out = await billing.createOrUpdateSubscription('user-1', {
      tier: SubscriptionTier.PRO,
      cycle: 'monthly',
    });

    expect(mockDataSource.transaction).toHaveBeenCalledTimes(1);
    expect(out.success).toBe(true);
    expect(out.invoice.invoiceNumber).toMatch(/^CAMB-[A-Z0-9]{10}$/);
  });

  it('BookmarksService maps Postgres 23505 unique conflict to BadRequestException', async () => {
    const repo: any = {
      findOne: vi.fn().mockResolvedValue(null),
      create: vi.fn((x) => x),
      save: vi.fn().mockRejectedValue({ code: '23505' }),
    };
    const service = new BookmarksService(repo);

    await expect(
      service.create({ user: 'u-1', opportunity: 'opp-1' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('ConnectionsService reactivates previously declined connections without 23505 failure', async () => {
    const declinedConn: any = {
      id: 'conn-99',
      requesterId: 'u-1',
      addresseeId: 'u-2',
      status: ConnectionStatus.DECLINED,
      academicContext: 'Old request',
    };
    const connRepo: any = {
      findOne: vi.fn().mockResolvedValue(declinedConn),
      save: vi.fn(async (c) => c),
      create: vi.fn(),
    };
    const userRepo: any = {
      findOne: vi.fn().mockResolvedValue({ id: 'u-2', fullName: 'Mentor B' }),
    };

    const service = new ConnectionsService(connRepo, {} as any, userRepo);
    const res = await service.requestConnection('u-1', 'u-2', 'Follow-up research');

    expect(res.success).toBe(true);
    expect(res.data.status).toBe(ConnectionStatus.PENDING);
    expect(connRepo.create).not.toHaveBeenCalled();
    expect(connRepo.save).toHaveBeenCalledTimes(1);
  });
});
