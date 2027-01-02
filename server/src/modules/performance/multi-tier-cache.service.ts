import { Injectable, Logger, Optional } from '@nestjs/common';
import { RedisService } from '../../common/redis/redis.service';

interface L1CacheEntry<T> {
  value: T;
  expiresAt: number;
  tags: string[];
}

export interface CacheMetrics {
  hits: number;
  misses: number;
  hitRatio: number;
  l1Entries: number;
  l2Status: 'CONNECTED' | 'IN_MEMORY_FALLBACK';
}

const DEFAULT_L2_BACKFILL_MAX_TTL_SECONDS = 60;

@Injectable()
export class MultiTierCacheService {
  private readonly logger = new Logger(MultiTierCacheService.name);

  // L1 In-Memory High-Speed Cache (true LRU via Map insertion-order promotion)
  private readonly l1Cache = new Map<string, L1CacheEntry<any>>();
  private readonly maxL1Entries = 1000;

  // Singleflight map to coalesce concurrent misses on the same cache key
  private readonly inFlight = new Map<string, Promise<any>>();

  // Performance telemetry counters
  private hitsCount = 0;
  private missesCount = 0;

  constructor(
    @Optional()
    private readonly redisService?: RedisService,
  ) {}

  private getRedisClient(): any {
    if (!this.redisService) return null;
    if (typeof this.redisService.getClient === 'function') {
      return this.redisService.getClient();
    }
    return (this.redisService as any).client ?? null;
  }

  /**
   * Retrieve value checking L1 memory first (with LRU promotion), falling back to L2 Redis.
   */
  async get<T>(key: string): Promise<T | null> {
    const now = Date.now();

    // 1. Check L1 Memory Cache (Sub-millisecond, True LRU promotion)
    const l1Entry = this.l1Cache.get(key);
    if (l1Entry) {
      if (now < l1Entry.expiresAt) {
        // Promote key to MRU position in insertion-ordered Map
        this.l1Cache.delete(key);
        this.l1Cache.set(key, l1Entry);
        this.hitsCount++;
        return l1Entry.value as T;
      }
      // Expired L1 entry
      this.l1Cache.delete(key);
    }

    // 2. Check L2 Redis Cache
    if (this.redisService) {
      try {
        const l2Value = await this.redisService.get(key);
        if (l2Value) {
          const parsed = JSON.parse(l2Value) as T;
          // Respect remaining L2 TTL where pttl() is available (capped at 60s for L1 freshness)
          let backfillTtl = DEFAULT_L2_BACKFILL_MAX_TTL_SECONDS;
          const client = this.getRedisClient();
          if (client && typeof client.pttl === 'function') {
            const pttlMs = Number(await client.pttl(key));
            if (Number.isFinite(pttlMs) && pttlMs > 0) {
              backfillTtl = Math.min(backfillTtl, Math.max(1, Math.floor(pttlMs / 1000)));
            }
          }
          this.setL1(key, parsed, backfillTtl, []);
          this.hitsCount++;
          return parsed;
        }
      } catch (err) {
        this.logger.debug(`L2 Redis read bypassed: ${(err as Error).message}`);
      }
    }

    this.missesCount++;
    return null;
  }

  /**
   * Set value into L1 memory and L2 Redis with TTL.
   */
  async set<T>(
    key: string,
    value: T,
    ttlSeconds = 300,
    tags: string[] = [],
  ): Promise<void> {
    this.setL1(key, value, ttlSeconds, tags);

    if (this.redisService) {
      try {
        await this.redisService.set(key, JSON.stringify(value), ttlSeconds);
      } catch (err) {
        this.logger.debug(`L2 Redis write bypassed: ${(err as Error).message}`);
      }
    }
  }

  /**
   * Wrap an expensive query/factory with multi-tier caching + singleflight miss coalescing.
   */
  async wrap<T>(
    key: string,
    factory: () => Promise<T>,
    ttlSeconds = 300,
    tags: string[] = [],
  ): Promise<T> {
    const cached = await this.get<T>(key);
    if (cached !== null) {
      return cached;
    }

    const existingPromise = this.inFlight.get(key);
    if (existingPromise) {
      return existingPromise as Promise<T>;
    }

    const pending = (async () => {
      const fresh = await factory();
      await this.set(key, fresh, ttlSeconds, tags);
      return fresh;
    })();
    this.inFlight.set(key, pending);
    try {
      return await pending;
    } finally {
      this.inFlight.delete(key);
    }
  }

  /**
   * Invalidate a single key across L1 and L2.
   */
  async invalidate(key: string): Promise<void> {
    this.l1Cache.delete(key);
    if (this.redisService) {
      try {
        await this.redisService.del(key);
      } catch (err: any) {
        this.logger.warn(`L2 cache invalidation failed for key ${key}: ${err?.message || err}`);
      }
    }
  }

  /**
   * Invalidate all keys matching a prefix using non-blocking SCAN on L2.
   */
  async invalidateByPrefix(prefix: string): Promise<number> {
    let count = 0;
    for (const key of this.l1Cache.keys()) {
      if (key.startsWith(prefix)) {
        this.l1Cache.delete(key);
        count++;
      }
    }

    const client = this.getRedisClient();
    if (client && typeof client.scan === 'function') {
      try {
        let cursor = '0';
        do {
          const [nextCursor, keys]: [string, string[]] = await client.scan(
            cursor,
            'MATCH',
            `${prefix}*`,
            'COUNT',
            100,
          );
          cursor = nextCursor;
          if (keys.length > 0) {
            await Promise.all(keys.map((k) => this.redisService!.del(k)));
          }
        } while (cursor !== '0');
      } catch (err: any) {
        this.logger.warn(`L2 prefix invalidation failed for ${prefix}: ${err?.message || err}`);
      }
    }

    return count;
  }

  private setL1<T>(key: string, value: T, ttlSeconds: number, tags: string[]) {
    if (this.l1Cache.has(key)) {
      this.l1Cache.delete(key);
    } else if (this.l1Cache.size >= this.maxL1Entries) {
      const oldestKey = this.l1Cache.keys().next().value;
      if (oldestKey !== undefined) {
        this.l1Cache.delete(oldestKey);
      }
    }

    this.l1Cache.set(key, {
      value,
      expiresAt: Date.now() + ttlSeconds * 1000,
      tags,
    });
  }

  getMetrics(): CacheMetrics {
    const total = this.hitsCount + this.missesCount;
    const hitRatio = total > 0 ? Number((this.hitsCount / total).toFixed(4)) : 0;

    const l2Connected =
      this.redisService && typeof this.redisService.isReady === 'function'
        ? this.redisService.isReady()
        : Boolean(this.redisService);

    return {
      hits: this.hitsCount,
      misses: this.missesCount,
      hitRatio,
      l1Entries: this.l1Cache.size,
      l2Status: l2Connected ? 'CONNECTED' : 'IN_MEMORY_FALLBACK',
    };
  }

  /**
   * Builds a strict tenant- and user-isolated cache key so multi-tenant records
   * never collide or leak across organizations, workspaces, or users.
   */
  buildScopedKey(
    domain: string,
    scope: { organizationId?: string | null; workspaceId?: string | null; userId?: string | null },
    key: string,
  ): string {
    const clean = (val?: string | null) =>
      val && String(val).trim().length > 0 ? String(val).trim().replace(/[^a-zA-Z0-9._-]/g, '_') : 'none';
    return `${clean(domain)}:org=${clean(scope.organizationId)}:ws=${clean(scope.workspaceId)}:usr=${clean(scope.userId)}:${clean(key)}`;
  }

  /**
   * Clear L1 cache entries and reset telemetry counters.
   */
  clear(): void {
    this.l1Cache.clear();
    this.inFlight.clear();
    this.hitsCount = 0;
    this.missesCount = 0;
  }
}
