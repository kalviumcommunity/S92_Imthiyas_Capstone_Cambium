import { describe, it, expect, vi } from 'vitest';
import { GatewayTimeoutException, CallHandler } from '@nestjs/common';
import { of, delay, lastValueFrom } from 'rxjs';
import { OpportunitiesService } from '../opportunities/opportunities.service';
import { MultiTierCacheService } from './multi-tier-cache.service';
import { PerformanceController } from './performance.controller';
import { RequestTimeoutInterceptor } from '../../common/interceptors/request-timeout.interceptor';

describe('Performance Regression & Request Timeout Verification', () => {
  it('OpportunitiesService.findAll clamps limit <= 100 and caches identical slices', async () => {
    const mockQb: any = {
      leftJoinAndSelect: vi.fn().mockReturnThis(),
      leftJoin: vi.fn().mockReturnThis(),
      addSelect: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      take: vi.fn().mockReturnThis(),
      skip: vi.fn().mockReturnThis(),
      getManyAndCount: vi.fn().mockResolvedValue([[{ id: 'o1', title: 'Grant 1' }], 1]),
    };
    const mockOppRepo: any = {
      createQueryBuilder: vi.fn(() => mockQb),
      create: vi.fn((d: any) => d),
      save: vi.fn(async (d: any) => d),
      findOne: vi.fn(async () => ({ id: 'o1' })),
      remove: vi.fn(async () => ({})),
    };
    const mockTagRepo: any = {
      find: vi.fn().mockResolvedValue([]),
      findOne: vi.fn().mockResolvedValue(null),
      create: vi.fn((d: any) => d),
      save: vi.fn(async (d: any) => d),
    };
    const cache = new MultiTierCacheService();
    const service = new OpportunitiesService(mockOppRepo, mockTagRepo, {} as any, cache);

    const res = await service.findAll({ limit: 9999 as any });
    expect(mockQb.take).toHaveBeenCalledWith(100);
    expect(res.data).toHaveLength(1);

    await service.findAll({ limit: 9999 as any });
    expect(mockOppRepo.createQueryBuilder).toHaveBeenCalledTimes(1);
    expect(cache.getMetrics().hits).toBeGreaterThanOrEqual(1);
  });

  it('MultiTierCacheService supports scoped get/set and prefix invalidation', async () => {
    const cache = new MultiTierCacheService();
    await cache.set('user:uA:profile', { secret: 'A' }, 60);
    await cache.set('user:uB:profile', { secret: 'B' }, 60);

    expect(await cache.get('user:uA:profile')).toEqual({ secret: 'A' });
    expect(await cache.get('user:uB:profile')).toEqual({ secret: 'B' });

    const invalidated = await cache.invalidateByPrefix('user:uA:');
    expect(invalidated).toBe(1);
    expect(await cache.get('user:uA:profile')).toBeNull();
    expect(await cache.get('user:uB:profile')).toEqual({ secret: 'B' });
  });

  it('PerformanceController reports memory and cache telemetry cleanly', () => {
    const controller = new PerformanceController(new MultiTierCacheService());
    const metrics = controller.getMetrics();
    expect(metrics.memory.rssMb).toBeGreaterThan(0);
    expect(metrics.cache).toBeDefined();
    expect(metrics.optimizationTier.pgvectorIndex).toContain('HNSW');
  });

  it('RequestTimeoutInterceptor bypasses SSE streams and rejects stalled HTTP handlers with GatewayTimeoutException', async () => {
    const prevTimeout = process.env.API_REQUEST_TIMEOUT_MS;
    process.env.API_REQUEST_TIMEOUT_MS = '30';
    vi.resetModules();
    const { RequestTimeoutInterceptor: TimeoutInterceptor } = await import(
      '../../common/interceptors/request-timeout.interceptor'
    );
    const interceptor = new TimeoutInterceptor();

    try {
      const sseCtx: any = {
        getType: () => 'http',
        switchToHttp: () => ({
          getRequest: () => ({ url: '/api/v1/events', headers: { accept: 'text/event-stream' } }),
        }),
      };
      const slowButSse: CallHandler = { handle: () => of({ ok: true }).pipe(delay(50)) };
      const sseVal = await lastValueFrom(interceptor.intercept(sseCtx, slowButSse));
      expect(sseVal).toEqual({ ok: true });

      const standardCtx: any = {
        getType: () => 'http',
        switchToHttp: () => ({
          getRequest: () => ({ url: '/api/v1/opportunities', headers: {} }),
        }),
      };
      const quickVal = await lastValueFrom(
        interceptor.intercept(standardCtx, { handle: () => of({ ok: true }) }),
      );
      expect(quickVal).toEqual({ ok: true });

      const stalledNext: CallHandler = { handle: () => of({ ok: true }).pipe(delay(150)) };
      await expect(lastValueFrom(interceptor.intercept(standardCtx, stalledNext))).rejects.toThrow(
        GatewayTimeoutException,
      );
    } finally {
      if (prevTimeout === undefined) delete process.env.API_REQUEST_TIMEOUT_MS;
      else process.env.API_REQUEST_TIMEOUT_MS = prevTimeout;
    }
  });

  it('SR-CACHE-01: reports honest L2 Redis status and builds tenant-isolated cache keys', () => {
    const disconnectedRedis = { isReady: () => false } as any;
    const connectedRedis = { isReady: () => true } as any;

    const fallbackCache = new MultiTierCacheService(disconnectedRedis);
    expect(fallbackCache.getMetrics().l2Status).toBe('IN_MEMORY_FALLBACK');

    const liveCache = new MultiTierCacheService(connectedRedis);
    expect(liveCache.getMetrics().l2Status).toBe('CONNECTED');

    const keyA = liveCache.buildScopedKey('grants', { organizationId: 'org-a', workspaceId: 'ws-1', userId: 'u-1' }, 'list');
    const keyB = liveCache.buildScopedKey('grants', { organizationId: 'org-b', workspaceId: 'ws-1', userId: 'u-1' }, 'list');
    expect(keyA).not.toBe(keyB);
    expect(keyA).toContain('org=org-a');
    expect(keyB).toContain('org=org-b');
  });
});
