import 'reflect-metadata';
import fs from 'fs';
import path from 'path';
import { describe, it, expect, vi } from 'vitest';
import { BadRequestException, HttpStatus } from '@nestjs/common';
import { OptimisticLockVersionMismatchError } from 'typeorm';
import { FundingService } from '../modules/institution/funding.service';
import { MultiTierCacheService } from '../modules/performance/multi-tier-cache.service';
import { AllExceptionsFilter } from '../common/filters/all-exceptions.filter';
import { UserRole } from '../modules/users/entities/user.entity';

describe('Day 4 — Database Integrity, N+1 Elimination, Cache Isolation & Optimistic Lock 409', () => {
  it('batches BudgetLineItem lookup via In(...) in FundingService.listAccounts (no N+1 queries)', async () => {
    const accounts = [
      {
        id: 'fa-1',
        organizationId: 'org-1',
        departmentId: 'dept-1',
        piUserId: 'pi-1',
        sanctionedAmount: '100000',
        committedAmount: '25000',
        spentAmount: '10000',
      },
      {
        id: 'fa-2',
        organizationId: 'org-1',
        departmentId: 'dept-1',
        piUserId: 'pi-1',
        sanctionedAmount: '50000',
        committedAmount: '50000',
        spentAmount: '0',
      },
    ];

    const qb: any = {
      orderBy: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      getMany: vi.fn().mockResolvedValue(accounts),
    };

    const accountRepo: any = {
      createQueryBuilder: vi.fn(() => qb),
    };

    const lineItemRepo: any = {
      find: vi.fn().mockResolvedValue([
        { id: 'li-1', fundingAccountId: 'fa-1', category: 'Equipment' },
        { id: 'li-2', fundingAccountId: 'fa-1', category: 'Materials' },
        { id: 'li-3', fundingAccountId: 'fa-2', category: 'Travel' },
      ]),
    };

    const service = new FundingService(accountRepo, lineItemRepo, {} as any);
    const result = await service.listAccounts({
      id: 'pi-1',
      email: 'pi@cambium.research',
      role: UserRole.PI,
      organizationId: 'org-1',
      departmentId: 'dept-1',
    });

    expect(result.success).toBe(true);
    expect(result.count).toBe(2);
    expect(lineItemRepo.find).toHaveBeenCalledTimes(1);
    expect(result.data[0].lineItems).toHaveLength(2);
    expect(result.data[0].availableBalance).toBe(65000);
    expect(result.data[1].lineItems).toHaveLength(1);
    expect(result.data[1].availableBalance).toBe(0);
  });

  it('skips BudgetLineItem query when FundingService.listAccounts finds 0 accounts', async () => {
    const qb: any = {
      orderBy: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      getMany: vi.fn().mockResolvedValue([]),
    };
    const accountRepo: any = { createQueryBuilder: vi.fn(() => qb) };
    const lineItemRepo: any = { find: vi.fn() };

    const service = new FundingService(accountRepo, lineItemRepo, {} as any);
    const result = await service.listAccounts({
      id: 'pi-empty',
      email: 'empty@cambium.research',
      role: UserRole.RESEARCHER,
    });

    expect(result.count).toBe(0);
    expect(lineItemRepo.find).not.toHaveBeenCalled();
  });

  it('rejects over-budget expense commitment atomically inside DataSource transaction', async () => {
    const storedAccount = {
      id: 'fa-cap',
      organizationId: 'org-1',
      departmentId: 'dept-1',
      piUserId: 'pi-1',
      sanctionedAmount: '10000',
      committedAmount: '9000',
      spentAmount: '0',
      financialState: 'SANCTIONED',
    };

    const aRepo: any = {
      createQueryBuilder: vi.fn(() => ({
        setLock: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        getOne: vi.fn().mockResolvedValue(storedAccount),
      })),
      save: vi.fn(),
    };
    const eRepo: any = { save: vi.fn(), create: vi.fn((v) => v) };
    const lRepo: any = { findOne: vi.fn() };

    const manager: any = {
      getRepository: vi.fn((entity: any) => {
        if (entity.name === 'FundingAccount') return aRepo;
        if (entity.name === 'ExpenseRequest') return eRepo;
        return lRepo;
      }),
    };

    const dataSource: any = {
      transaction: vi.fn(async (cb: (m: any) => Promise<any>) => cb(manager)),
    };

    const service = new FundingService({} as any, {} as any, {} as any, undefined, dataSource);
    await expect(
      service.createExpenseRequest(
        {
          id: 'pi-1',
          email: 'pi@cambium.research',
          role: UserRole.PI,
          organizationId: 'org-1',
          departmentId: 'dept-1',
        },
        {
          fundingAccountId: 'fa-cap',
          title: 'Cryo-probe',
          amount: 1500,
        },
      ),
    ).rejects.toThrow(BadRequestException);

    expect(aRepo.save).not.toHaveBeenCalled();
    expect(eRepo.save).not.toHaveBeenCalled();
  });

  it('isolates cache namespaces across tenants, workspaces, and users via buildScopedKey', async () => {
    const cache = new MultiTierCacheService();
    const orgAKey = cache.buildScopedKey(
      'opp-search',
      { organizationId: 'org-alpha', workspaceId: 'ws-1', userId: 'usr-1' },
      'quantum',
    );
    const orgBKey = cache.buildScopedKey(
      'opp-search',
      { organizationId: 'org-beta', workspaceId: 'ws-1', userId: 'usr-1' },
      'quantum',
    );

    expect(orgAKey).not.toBe(orgBKey);
    await cache.set(orgAKey, { tenant: 'alpha' });
    await cache.set(orgBKey, { tenant: 'beta' });

    expect(await cache.get(orgAKey)).toEqual({ tenant: 'alpha' });
    expect(await cache.get(orgBKey)).toEqual({ tenant: 'beta' });
  });

  it('maps OptimisticLockVersionMismatchError to HTTP 409 Conflict without leaking internals', () => {
    const filter = new AllExceptionsFilter();
    const statusMock = vi.fn().mockReturnValue({ json: vi.fn() });
    const jsonMock = vi.fn();
    statusMock.mockReturnValue({ json: jsonMock });
    const setHeaderMock = vi.fn();

    const host: any = {
      getType: () => 'http',
      switchToHttp: () => ({
        getRequest: () => ({ method: 'PATCH', originalUrl: '/api/v1/proposals/123', headers: {} }),
        getResponse: () => ({ status: statusMock, setHeader: setHeaderMock }),
      }),
    };

    const err = new OptimisticLockVersionMismatchError('Proposal', 2, 1);
    filter.catch(err, host);

    expect(statusMock).toHaveBeenCalledWith(HttpStatus.CONFLICT);
    expect(jsonMock).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        statusCode: 409,
        message: 'The record was modified concurrently. Refresh and retry your update.',
      }),
    );
  });

  it('ensures 003_ai_rag_and_memory.sql cleanly supports both native pgvector and vector text fallback', () => {
    const sqlPath = path.resolve(__dirname, '..', 'database', 'migrations', '003_ai_rag_and_memory.sql');
    const sql = fs.readFileSync(sqlPath, 'utf8');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS document_chunks');
    expect(sql).toContain('ALTER TABLE document_chunks ADD COLUMN IF NOT EXISTS embedding vector(768);');
    expect(sql).toContain('ALTER TABLE document_chunks ADD COLUMN IF NOT EXISTS embedding vector;');
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY');
    expect(sql).toContain('CONSTRAINT uq_doc_chunk_idx UNIQUE (document_id, chunk_index)');
  });
});
