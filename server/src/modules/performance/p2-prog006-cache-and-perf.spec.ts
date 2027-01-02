import { describe, it, expect, vi } from 'vitest';
import { of } from 'rxjs';
import { lastValueFrom } from 'rxjs';
import { Reflector } from '@nestjs/core';
import { MultiTierCacheService } from './multi-tier-cache.service';
import { EdgeCacheInterceptor } from '../../common/interceptors/edge-cache.interceptor';
import { getMetadataArgsStorage } from 'typeorm';
import { ResearchOpportunity } from '../opportunities/entities/research-opportunity.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { IngestionService } from '../ingestion/ingestion.service';
import { OpportunityType } from '../opportunities/entities/research-opportunity.entity';

describe('P2 Programme 006 — Cache Correctness, Tenant Safety & Perf Regressions', () => {
  it('MultiTierCacheService reports hitRatio = 0 on cold start (not 1.0)', () => {
    const cache = new MultiTierCacheService();
    const metrics = cache.getMetrics();
    expect(metrics.hits).toBe(0);
    expect(metrics.misses).toBe(0);
    expect(metrics.hitRatio).toBe(0);
  });

  it('MultiTierCacheService performs true LRU eviction (promotes accessed key over older key)', async () => {
    const cache = new MultiTierCacheService();
    // Temporarily lower maxL1Entries for deterministic eviction check
    (cache as any).maxL1Entries = 2;

    await cache.set('k1', 'v1', 60);
    await cache.set('k2', 'v2', 60);
    // Access k1 -> k1 becomes MRU, k2 becomes LRU
    expect(await cache.get('k1')).toBe('v1');
    // Insert k3 -> k2 must be evicted, k1 retained
    await cache.set('k3', 'v3', 60);

    expect(await cache.get('k1')).toBe('v1');
    expect(await cache.get('k2')).toBeNull();
    expect(await cache.get('k3')).toBe('v3');
  });

  it('MultiTierCacheService.wrap coalesces concurrent cache misses (singleflight)', async () => {
    const cache = new MultiTierCacheService();
    let factoryCalls = 0;
    const factory = async () => {
      factoryCalls++;
      await new Promise((r) => setTimeout(r, 25));
      return { value: 'computed-once' };
    };

    const results = await Promise.all(
      Array.from({ length: 10 }, () => cache.wrap('hot:key', factory, 60)),
    );
    expect(factoryCalls).toBe(1);
    for (const r of results) {
      expect(r).toEqual({ value: 'computed-once' });
    }
  });

  it('MultiTierCacheService respects remaining L2 pttl when backfilling L1 and isolates tenant keys', async () => {
    const del = vi.fn().mockResolvedValue(1);
    const pttl = vi.fn().mockResolvedValue(5_000); // 5s remaining in Redis
    const mockRedis = {
      get: vi.fn().mockResolvedValue(JSON.stringify({ ok: true })),
      set: vi.fn().mockResolvedValue(undefined),
      del,
      getClient: () => ({ pttl, scan: vi.fn() }),
      isReady: () => true,
    } as any;
    const cache = new MultiTierCacheService(mockRedis);

    const kOrgA = cache.buildScopedKey('metrics', { organizationId: 'org-a', userId: 'u-1' }, 'dash');
    const kOrgB = cache.buildScopedKey('metrics', { organizationId: 'org-b', userId: 'u-1' }, 'dash');
    expect(kOrgA).not.toBe(kOrgB);

    const hit = await cache.get(kOrgA);
    expect(hit).toEqual({ ok: true });
    expect(pttl).toHaveBeenCalledWith(kOrgA);

    const entry = (cache as any).l1Cache.get(kOrgA);
    const remainingMs = entry.expiresAt - Date.now();
    expect(remainingMs).toBeGreaterThan(0);
    expect(remainingMs).toBeLessThanOrEqual(5_500);
  });

  it('EdgeCacheInterceptor never emits public CDN-Cache-Control on private or Authorization requests', async () => {
    const buildCtx = (headers: Record<string, string>) => {
      const setHeaders: Record<string, string> = {};
      return {
        setHeaders,
        ctx: {
          getHandler: () => ({}),
          getClass: () => ({}),
          switchToHttp: () => ({
            getRequest: () => ({ method: 'GET', headers }),
            getResponse: () => ({
              setHeader: (k: string, v: string) => {
                setHeaders[k] = v;
              },
              status: vi.fn(),
            }),
          }),
        } as any,
      };
    };

    const privateReflector = {
      getAllAndOverride: () => ({ public: false, maxAge: 300, sMaxAge: 3600 }),
    } as unknown as Reflector;
    const privateInterceptor = new EdgeCacheInterceptor(privateReflector);
    const privRun = buildCtx({});
    await lastValueFrom(privateInterceptor.intercept(privRun.ctx, { handle: () => of({ secret: true }) }));
    expect(privRun.setHeaders['Cache-Control']).toBe('private, no-store');
    expect(privRun.setHeaders['CDN-Cache-Control']).toBe('private, no-store');
    expect(privRun.setHeaders['Vary']).toContain('Authorization');

    const publicReflector = {
      getAllAndOverride: () => ({ public: true, maxAge: 300, sMaxAge: 3600 }),
    } as unknown as Reflector;
    const authInterceptor = new EdgeCacheInterceptor(publicReflector);
    const authRun = buildCtx({ authorization: 'Bearer tok' });
    await lastValueFrom(authInterceptor.intercept(authRun.ctx, { handle: () => of({ ok: true }) }));
    expect(authRun.setHeaders['Cache-Control']).toBe('private, no-store');
    expect(authRun.setHeaders['CDN-Cache-Control']).toBe('private, no-store');

    const anonRun = buildCtx({});
    await lastValueFrom(authInterceptor.intercept(anonRun.ctx, { handle: () => of({ catalog: [] }) }));
    expect(anonRun.setHeaders['Cache-Control']).toContain('public');
    expect(anonRun.setHeaders['ETag']).toMatch(/^"[a-f0-9]{32}"$/);
  });

  it('ResearchOpportunity.embedding column uses select: false to avoid 768-float transfer on list reads', () => {
    const col = getMetadataArgsStorage().columns.find(
      (c) => c.target === ResearchOpportunity && c.propertyName === 'embedding',
    );
    expect(col).toBeDefined();
    expect(col?.options?.select).toBe(false);
  });

  it('NotificationsService.findByUserId skips duplicate unread count query when unreadOnly=true', async () => {
    const notifRepo = {
      findAndCount: vi.fn().mockResolvedValue([[{ id: 'n-1' }], 7]),
      count: vi.fn().mockResolvedValue(99),
    };
    const svc = new NotificationsService(notifRepo as any, {} as any);
    const res = await svc.findByUserId('u-1', { unreadOnly: true });
    expect(res.total).toBe(7);
    expect(res.unreadCount).toBe(7);
    expect(notifRepo.count).not.toHaveBeenCalled();

    const allRes = await svc.findByUserId('u-1', { unreadOnly: false });
    expect(allRes.unreadCount).toBe(99);
    expect(notifRepo.count).toHaveBeenCalledTimes(1);
  });

  it('IngestionService invalidates opportunity catalog caches after archiving expired grants', async () => {
    const cacheService = {
      invalidate: vi.fn().mockResolvedValue(undefined),
      invalidateByPrefix: vi.fn().mockResolvedValue(0),
    };
    const oppRepo = {
      createQueryBuilder: () => ({
        update: () => ({
          set: () => ({
            where: () => ({
              execute: async () => ({ affected: 2 }),
            }),
          }),
        }),
      }),
    };
    const svc = new IngestionService(
      oppRepo as any,
      {} as any,
      {} as any,
      { crawl: vi.fn().mockResolvedValue([]) } as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      cacheService as any,
    );
    const res = await svc.archiveExpiredOpportunities();
    expect(res.archivedCount).toBe(2);
    expect(cacheService.invalidate).toHaveBeenCalledWith('opp:stats:global');
    expect(cacheService.invalidateByPrefix).toHaveBeenCalledWith('opp:list:');
    expect(cacheService.invalidateByPrefix).toHaveBeenCalledWith('opp:deadlines:');
    // Silence unused import warning if type-only check flags
    expect(OpportunityType.GRANT).toBeDefined();
  });
});
