import { describe, it, expect, vi, beforeEach } from 'vitest';
import { IdempotencyInterceptor } from './idempotency.interceptor';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { of } from 'rxjs';

describe('IdempotencyInterceptor', () => {
  let interceptor: IdempotencyInterceptor;
  let mockReflector: any;
  let mockRedisService: any;
  let inMemoryStore: Map<string, string>;

  beforeEach(() => {
    inMemoryStore = new Map();
    mockReflector = {
      getAllAndOverride: vi.fn().mockReturnValue(null),
    };
    mockRedisService = {
      get: vi.fn().mockImplementation(async (key: string) => inMemoryStore.get(key) || null),
      set: vi.fn().mockImplementation(async (key: string, val: string) => {
        inMemoryStore.set(key, val);
      }),
      del: vi.fn().mockImplementation(async (key: string) => {
        inMemoryStore.delete(key);
      }),
    };

    interceptor = new IdempotencyInterceptor(mockReflector as any, mockRedisService as any);
  });

  const createMockContext = (headers: Record<string, string> = {}, method = 'POST', path = '/api/grants') => {
    const req = {
      headers,
      method,
      path,
      user: { id: 'scholar-1' },
    };
    const res = {
      statusCode: 201,
      setHeader: vi.fn(),
      status: vi.fn(),
    };

    return {
      switchToHttp: () => ({
        getRequest: () => req,
        getResponse: () => res,
      }),
      getHandler: () => ({}),
      getClass: () => ({}),
    } as any;
  };

  it('should throw BadRequestException if required but no Idempotency-Key header is provided', async () => {
    mockReflector.getAllAndOverride.mockReturnValue({ required: true });
    const context = createMockContext({});
    const next = { handle: () => of({ success: true }) };

    await expect(interceptor.intercept(context, next)).rejects.toThrow(BadRequestException);
  });

  it('should execute next handler and store COMPLETED record on first submission', async () => {
    const context = createMockContext({ 'idempotency-key': 'grant-sub-101' });
    const next = { handle: () => of({ grantId: 'grant-xyz', amount: 50000 }) };

    const observable = await interceptor.intercept(context, next);
    observable.subscribe((result) => {
      expect(result).toEqual({ grantId: 'grant-xyz', amount: 50000 });
      expect(inMemoryStore.size).toBe(1);
    });
  });

  it('should replay cached response on duplicate request with same Idempotency-Key', async () => {
    const redisKey = 'idempotency:scholar-1:POST:/api/grants:grant-sub-101';
    inMemoryStore.set(
      redisKey,
      JSON.stringify({
        state: 'COMPLETED',
        statusCode: 201,
        body: { grantId: 'grant-xyz', amount: 50000 },
        createdAt: new Date().toISOString(),
      }),
    );

    const context = createMockContext({ 'idempotency-key': 'grant-sub-101' });
    const next = { handle: vi.fn() };

    const observable = await interceptor.intercept(context, next);
    observable.subscribe((result) => {
      expect(result).toEqual({ grantId: 'grant-xyz', amount: 50000 });
      expect(next.handle).not.toHaveBeenCalled();
    });
  });

  it('should throw ConflictException if request is still PROCESSING', async () => {
    const redisKey = 'idempotency:scholar-1:POST:/api/grants:grant-sub-101';
    inMemoryStore.set(
      redisKey,
      JSON.stringify({
        state: 'PROCESSING',
        createdAt: new Date().toISOString(),
      }),
    );

    const context = createMockContext({ 'idempotency-key': 'grant-sub-101' });
    const next = { handle: vi.fn() };

    await expect(interceptor.intercept(context, next)).rejects.toThrow(ConflictException);
  });

  it('should not call res.setHeader or res.status on replay when headersSent is true (S1-QA-06)', async () => {
    const redisKey = 'idempotency:scholar-1:POST:/api/grants:grant-sent';
    inMemoryStore.set(
      redisKey,
      JSON.stringify({
        state: 'COMPLETED',
        statusCode: 201,
        body: { ok: true },
        createdAt: new Date().toISOString(),
      }),
    );

    const res = { headersSent: true, statusCode: 200, setHeader: vi.fn(), status: vi.fn() };
    const context = {
      switchToHttp: () => ({
        getRequest: () => ({
          headers: { 'idempotency-key': 'grant-sent' },
          method: 'POST',
          path: '/api/grants',
          user: { id: 'scholar-1' },
        }),
        getResponse: () => res,
      }),
      getHandler: () => ({}),
      getClass: () => ({}),
    } as any;

    const observable = await interceptor.intercept(context, { handle: vi.fn() });
    observable.subscribe((result) => {
      expect(result).toEqual({ ok: true });
    });
    expect(res.setHeader).not.toHaveBeenCalled();
    expect(res.status).not.toHaveBeenCalled();
  });

  it('should fall back to PostgreSQL idempotency_keys on mid-request Redis error instead of memory cache (S1-QA-06)', async () => {
    const failingRedisClient = {
      get: vi.fn().mockRejectedValue(new Error('READONLY connection reset')),
      set: vi.fn().mockRejectedValue(new Error('READONLY connection reset')),
      del: vi.fn().mockResolvedValue(1),
    };
    const redisWithClient = {
      getClient: () => failingRedisClient,
      get: vi.fn(),
      set: vi.fn(),
      del: vi.fn(),
    };
    const pgQuery = vi.fn().mockImplementation(async (sql: string) => {
      if (sql.includes('SELECT state')) return [];
      if (sql.includes('INSERT INTO public.idempotency_keys')) return [{ key: 'k' }];
      return [];
    });
    const mockDataSource = { isInitialized: true, query: pgQuery };

    const pgInterceptor = new IdempotencyInterceptor(
      mockReflector as any,
      redisWithClient as any,
      mockDataSource as any,
    );

    const context = createMockContext({ 'idempotency-key': 'mid-fail-1' });
    const observable = await pgInterceptor.intercept(context, { handle: () => of({ saved: true }) });

    await new Promise<void>((resolve, reject) => {
      observable.subscribe({
        next: (val) => {
          try {
            expect(val).toEqual({ saved: true });
            resolve();
          } catch (err) {
            reject(err);
          }
        },
        error: reject,
      });
    });

    expect(pgQuery).toHaveBeenCalled();
    expect(redisWithClient.get).not.toHaveBeenCalled();
    expect(redisWithClient.set).not.toHaveBeenCalled();
  });
});
