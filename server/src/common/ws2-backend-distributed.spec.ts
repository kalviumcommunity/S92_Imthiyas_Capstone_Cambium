import { describe, it, expect, vi, afterEach } from 'vitest';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { OutboxRelayService } from './outbox/outbox-relay.service';
import { QueueService } from './queues/queue.service';
import { CloudflarePurgeService } from './services/cloudflare-purge.service';
import { MultiTierCacheService } from '../modules/performance/multi-tier-cache.service';
import { FilterHybridOpportunityDto } from '../modules/opportunities/dto/filter-hybrid-opportunity.dto';
import { OpportunitiesService } from '../modules/opportunities/opportunities.service';

describe('WS2 — Backend, Database & Distributed Systems Regressions (EW-201..EW-206)', () => {
  const prevZone = process.env.CLOUDFLARE_ZONE_ID;
  const prevToken = process.env.CLOUDFLARE_API_TOKEN;

  afterEach(() => {
    if (prevZone === undefined) delete process.env.CLOUDFLARE_ZONE_ID;
    else process.env.CLOUDFLARE_ZONE_ID = prevZone;
    if (prevToken === undefined) delete process.env.CLOUDFLARE_API_TOKEN;
    else process.env.CLOUDFLARE_API_TOKEN = prevToken;
    vi.restoreAllMocks();
  });

  it('EW-203: OutboxRelayService applies exponential backoff and transitions to FAILED at 5 attempts', async () => {
    const saved: any[] = [];
    const failingEvent = {
      id: 'evt-1',
      eventType: 'GRANT_MATCH',
      aggregateType: 'Opportunity',
      aggregateId: 'opp-1',
      payload: { userId: 'u1' },
      status: 'PENDING',
      retryCount: 0,
      nextAttemptAt: null,
      lockedAt: new Date(),
    };
    const svc = new OutboxRelayService(
      {
        find: vi.fn().mockResolvedValue([failingEvent]),
        save: vi.fn(async (e) => {
          saved.push({ ...e });
          return e;
        }),
      } as any,
      {
        emit: vi.fn(() => {
          throw new Error('SSE unavailable');
        }),
      } as any,
    );

    await svc.processPendingBatch(10);
    expect(saved[0].status).toBe('PROCESSING');
    expect(saved[1].status).toBe('PENDING');
    expect(saved[1].retryCount).toBe(1);
    expect(saved[1].nextAttemptAt).toBeInstanceOf(Date);
    expect(saved[1].lockedAt).toBeNull();

    // Fifth attempt moves to FAILED (dead-letter)
    failingEvent.retryCount = 4;
    await svc.processPendingBatch(10);
    const finalState = saved[saved.length - 1];
    expect(finalState.status).toBe('FAILED');
    expect(finalState.nextAttemptAt).toBeNull();
  });

  it('EW-203: QueueService.enqueueDurableJob recovers cleanly from concurrent 23505 unique conflict', async () => {
    const err23505 = Object.assign(new Error('duplicate key'), { code: '23505' });
    const findOne = vi
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'existing-job-1' });
    const svc = new QueueService(
      {
        findOne,
        create: vi.fn((d) => d),
        save: vi.fn().mockRejectedValueOnce(err23505),
      } as any,
    );

    const res = await svc.enqueueDurableJob({
      queueName: 'ingestion',
      jobName: 'crawl',
      payload: {},
      idempotencyKey: 'idem-1',
    });
    expect(res).toEqual({ id: 'existing-job-1', isQueued: true, deduplicated: true });
  });

  it('EW-204: CloudflarePurgeService attaches AbortSignal timeout to fetch requests', async () => {
    process.env.CLOUDFLARE_ZONE_ID = 'zone-1';
    process.env.CLOUDFLARE_API_TOKEN = 'tok-1';
    const fetchSpy = vi
      .spyOn(global, 'fetch')
      .mockResolvedValue({ ok: true, text: async () => '' } as any);

    const svc = new CloudflarePurgeService();
    expect(await svc.purgeTags(['grants'])).toBe(true);
    expect(await svc.purgeUrls(['https://cambium-research.vercel.app/'])).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(fetchSpy.mock.calls[0][1]?.signal).toBeDefined();
    expect(fetchSpy.mock.calls[1][1]?.signal).toBeDefined();
  });

  it('EW-204: MultiTierCacheService.invalidateByPrefix uses SCAN instead of blocking KEYS', async () => {
    const scan = vi
      .fn()
      .mockResolvedValueOnce(['42', ['opp:list:1']])
      .mockResolvedValueOnce(['0', ['opp:list:2']]);
    const keys = vi.fn();
    const del = vi.fn().mockResolvedValue(undefined);
    const svc = new MultiTierCacheService({ client: { scan, keys }, del } as any);

    await svc.invalidateByPrefix('opp:list:');
    expect(scan).toHaveBeenCalledTimes(2);
    expect(keys).not.toHaveBeenCalled();
    expect(del).toHaveBeenCalledWith('opp:list:1');
    expect(del).toHaveBeenCalledWith('opp:list:2');
  });

  it('EW-206: FilterHybridOpportunityDto rejects invalid limit/type and accepts valid queries', async () => {
    const bad = plainToInstance(FilterHybridOpportunityDto, { limit: '999', type: 'Invalid' });
    const badErrors = await validate(bad);
    expect(badErrors.length).toBeGreaterThan(0);

    const good = plainToInstance(FilterHybridOpportunityDto, { q: 'quantum', limit: '15' });
    const goodErrors = await validate(good);
    expect(goodErrors).toHaveLength(0);
    expect(good.limit).toBe(15);
  });

  it('EW-206: OpportunitiesService.findAll applies filters.category SQL condition', async () => {
    const qb = {
      leftJoinAndSelect: vi.fn().mockReturnThis(),
      leftJoin: vi.fn().mockReturnThis(),
      addSelect: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      take: vi.fn().mockReturnThis(),
      skip: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      getManyAndCount: vi.fn().mockResolvedValue([[], 0]),
    };
    const svc = new OpportunitiesService(
      { createQueryBuilder: () => qb } as any,
      {} as any,
      {} as any,
    );

    await svc.findAll({ category: 'Biotech' });
    expect(qb.andWhere).toHaveBeenCalledWith(
      '(tag.name ILIKE :category OR opp.title ILIKE :category)',
      { category: '%Biotech%' },
    );
  });
});
