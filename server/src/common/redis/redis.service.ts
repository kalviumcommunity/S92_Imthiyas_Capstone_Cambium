import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import Redis from 'ioredis';
import { buildRedisTlsOptions } from './redis-tls.util';

interface CacheEntry {
  value: string;
  expiresAt: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetTime: number;
}

export type RedisHealthReason =
  | 'connected'
  | 'unconfigured'
  | 'connection_failed'
  | 'tls_error'
  | 'disconnected';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client: Redis | null = null;
  private isConnected = false;
  private destroyed = false;
  private lastReason: RedisHealthReason = 'unconfigured';
  private reconnectTimer: NodeJS.Timeout | null = null;
  private reconnectAttempts = 0;

  // In-memory fallback cache for development/test environments without Redis
  private readonly memoryCache = new Map<string, CacheEntry>();
  private readonly rateLimitStore = new Map<string, { count: number; resetAt: number }>();
  private cleanupInterval: NodeJS.Timeout | null = null;

  private static readonly RATE_LIMIT_LUA_SCRIPT = `
    local c = redis.call('INCR', KEYS[1])
    if c == 1 or redis.call('TTL', KEYS[1]) < 0 then
      redis.call('EXPIRE', KEYS[1], ARGV[1])
    end
    return {c, redis.call('TTL', KEYS[1])}
  `;

  private classifyErrorReason(err: unknown): RedisHealthReason {
    const code = String((err as any)?.code || '').toUpperCase();
    const msg = String((err as any)?.message || err || '').toLowerCase();
    if (
      code.startsWith('ERR_TLS_') ||
      code === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' ||
      code === 'DEPTH_ZERO_SELF_SIGNED_CERT' ||
      code === 'SELF_SIGNED_CERT_IN_CHAIN' ||
      code === 'CERT_HAS_EXPIRED' ||
      code === 'ERR_TLS_CERT_ALTNAME_INVALID' ||
      code === 'EPROTO' ||
      msg.includes('tls') ||
      msg.includes('ssl') ||
      msg.includes('cert') ||
      msg.includes('self-signed')
    ) {
      return 'tls_error';
    }
    return 'connection_failed';
  }

  private scheduleReconnect(redisUrl?: string) {
    if (this.destroyed || this.reconnectTimer || process.env.NODE_ENV === 'test') return;
    if (!redisUrl && !process.env.REDIS_HOST?.trim()) return;
    const delayMs = Math.min(60_000, 5_000 * Math.pow(2, Math.min(this.reconnectAttempts, 4)));
    this.reconnectAttempts += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.destroyed) return;
      this.probeAndConnect(redisUrl).catch(() => {});
    }, delayMs);
    this.reconnectTimer.unref?.();
  }

  private async probeAndConnect(redisUrl?: string) {
    if (this.destroyed) return;
    const redisHost = process.env.REDIS_HOST || '127.0.0.1';
    const redisPort = parseInt(process.env.REDIS_PORT || '6379', 10);
    const redisPassword = process.env.REDIS_PASSWORD || undefined;
    const shouldReconnect = Boolean(redisUrl || process.env.REDIS_HOST?.trim());

    try {
      const redisOptions = {
        lazyConnect: true,
        maxRetriesPerRequest: 1,
        enableOfflineQueue: false,
        connectTimeout: 2000,
        retryStrategy: () => null,
        reconnectOnError: () => false,
        ...buildRedisTlsOptions(redisUrl),
      };

      if (this.client) {
        this.client.removeAllListeners('error');
        this.client.disconnect(false);
      }

      this.client = redisUrl
        ? new Redis(redisUrl, redisOptions)
        : new Redis({
            host: redisHost,
            port: redisPort,
            password: redisPassword,
            ...redisOptions,
          });

      this.client.on('connect', () => {
        if (this.destroyed) {
          this.client?.disconnect(false);
          return;
        }
        this.isConnected = true;
        this.lastReason = 'connected';
        this.reconnectAttempts = 0;
        this.logger.log(' Connected to Redis distributed cache & message broker');
      });

      this.client.on('error', (err) => {
        this.lastReason = this.classifyErrorReason(err);
        if (this.isConnected) {
          this.logger.warn(`Redis connection dropped (${this.lastReason}). Operating in resilient memory mode.`);
          this.isConnected = false;
          if (shouldReconnect) this.scheduleReconnect(redisUrl);
        }
      });

      this.client.on('close', () => {
        if (this.isConnected) {
          this.isConnected = false;
          this.lastReason = 'disconnected';
          if (shouldReconnect) this.scheduleReconnect(redisUrl);
        }
      });

      await this.client.connect().catch((err) => {
        if (this.destroyed) return;
        this.lastReason = this.classifyErrorReason(err);
        this.logger.warn(`Redis server unavailable (${this.lastReason}). Using resilient in-memory fallback.`);
        this.isConnected = false;
        if (this.client) {
          this.client.removeAllListeners('error');
          this.client.disconnect(false);
        }
        if (shouldReconnect) this.scheduleReconnect(redisUrl);
      });
    } catch (err: any) {
      if (this.destroyed) return;
      this.lastReason = this.classifyErrorReason(err);
      this.logger.warn(`Failed to initialize Redis client (${this.lastReason}). Fallback enabled.`);
      this.isConnected = false;
      if (shouldReconnect) this.scheduleReconnect(redisUrl);
    }
  }

  async onModuleInit() {
    const redisUrl = process.env.REDIS_URL?.trim();
    const hasDiscreteHost = Boolean(process.env.REDIS_HOST?.trim());

    if (process.env.NODE_ENV === 'production' && !redisUrl && !hasDiscreteHost) {
      this.isConnected = false;
      this.lastReason = 'unconfigured';
      this.logger.warn(
        'REDIS_URL is not configured in production; operating in single-replica in-memory fallback.',
      );
    } else {
      await this.probeAndConnect(redisUrl);
    }

    // Interval to purge expired memory entries every 60s
    this.cleanupInterval = setInterval(() => {
      const now = Date.now();
      for (const [key, entry] of this.memoryCache.entries()) {
        if (entry.expiresAt > 0 && entry.expiresAt <= now) {
          this.memoryCache.delete(key);
        }
      }
      for (const [key, record] of this.rateLimitStore.entries()) {
        if (record.resetAt <= now) {
          this.rateLimitStore.delete(key);
        }
      }
    }, 60000);
    this.cleanupInterval.unref?.();
  }

  async onModuleDestroy() {
    this.destroyed = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
    if (this.client) {
      const client = this.client;
      this.client = null;
      this.isConnected = false;
      client.removeAllListeners?.('error');
      client.removeAllListeners?.('close');
      await client.quit?.().catch(() => {});
      client.disconnect?.(false);
    }
  }

  /**
   * BullMQ queue connection configuration
   */
  getBullConnection() {
    const redisHost = process.env.REDIS_HOST || '127.0.0.1';
    const redisPort = parseInt(process.env.REDIS_PORT || '6379', 10);
    const redisPassword = process.env.REDIS_PASSWORD || undefined;

    return {
      host: redisHost,
      port: redisPort,
      password: redisPassword,
      maxRetriesPerRequest: null,
    };
  }

  /**
   * Retrieves raw client for adapter or pub/sub creation
   */
  getClient(): Redis | null {
    return this.isConnected ? this.client : null;
  }

  /**
   * Creates a dedicated sub/pub client for Socket.io adapter
   */
  createDuplicateClient(): Redis | null {
    if (!this.client || !this.isConnected) return null;
    return this.client.duplicate();
  }

  /**
   * Generic key-value get
   */
  async get(key: string): Promise<string | null> {
    if (this.isConnected && this.client) {
      try {
        return await this.client.get(key);
      } catch (err) {
        this.logger.warn(`Redis get failed for prefix "${key.split(':')[0]}", checking memory cache.`);
      }
    }

    const entry = this.memoryCache.get(key);
    if (!entry) return null;
    if (entry.expiresAt > 0 && entry.expiresAt <= Date.now()) {
      this.memoryCache.delete(key);
      return null;
    }
    return entry.value;
  }

  /**
   * Generic key-value set with optional TTL in seconds
   */
  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (this.isConnected && this.client) {
      try {
        if (ttlSeconds && ttlSeconds > 0) {
          await this.client.set(key, value, 'EX', ttlSeconds);
        } else {
          await this.client.set(key, value);
        }
        return;
      } catch (err) {
        this.logger.warn(`Redis set failed for prefix "${key.split(':')[0]}", using memory cache fallback.`);
      }
    }

    const expiresAt = ttlSeconds && ttlSeconds > 0 ? Date.now() + ttlSeconds * 1000 : 0;
    this.memoryCache.set(key, { value, expiresAt });
  }

  /**
   * Atomic Set-If-Not-Exists (NX) lock acquisition with TTL in seconds.
   * Returns true if the lock/key was acquired, false if an unexpired key already existed.
   */
  async setIfNotExists(key: string, value: string, ttlSeconds = 60): Promise<boolean> {
    if (this.isConnected && this.client) {
      try {
        const res = await this.client.set(key, value, 'EX', ttlSeconds, 'NX');
        return res === 'OK';
      } catch (err) {
        this.logger.warn(`Redis setIfNotExists failed for prefix "${key.split(':')[0]}", using memory cache fallback.`);
      }
    }

    const existing = this.memoryCache.get(key);
    const now = Date.now();
    if (existing && (existing.expiresAt === 0 || existing.expiresAt > now)) {
      return false;
    }

    const expiresAt = ttlSeconds > 0 ? now + ttlSeconds * 1000 : 0;
    this.memoryCache.set(key, { value, expiresAt });
    return true;
  }

  /**
   * Generic key delete
   */
  async del(key: string): Promise<void> {
    if (this.isConnected && this.client) {
      try {
        await this.client.del(key);
      } catch (err) {
        this.logger.warn(`Redis del failed for prefix "${key.split(':')[0]}".`);
      }
    }
    this.memoryCache.delete(key);
  }

  /**
   * L2 Cache Segment: Get cached object by subkey
   */
  async l2Get<T = any>(key: string): Promise<T | null> {
    const raw = await this.get(`cambium:cache:l2:${key}`);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return raw as any;
    }
  }

  /**
   * L2 Cache Segment: Store object in L2 cache
   */
  async l2Set(key: string, value: any, ttlSeconds = 3600): Promise<void> {
    const serialized = typeof value === 'string' ? value : JSON.stringify(value);
    await this.set(`cambium:cache:l2:${key}`, serialized, ttlSeconds);
  }

  /**
   * L2 Cache Segment: Invalidate L2 key
   */
  async l2Del(key: string): Promise<void> {
    await this.del(`cambium:cache:l2:${key}`);
  }

  /**
   * Rate Limiting Segment: Sliding window rate limiting
   */
  async checkRateLimit(
    identifier: string,
    limit: number,
    windowSeconds: number,
  ): Promise<RateLimitResult> {
    const key = `cambium:rate-limit:${identifier}`;
    const now = Date.now();
    const windowMs = windowSeconds * 1000;

    if (this.isConnected && this.client) {
      try {
        const result = (await this.client.eval(
          RedisService.RATE_LIMIT_LUA_SCRIPT,
          1,
          key,
          String(windowSeconds),
        )) as [number | string, number | string];

        const count = Number(result?.[0] ?? 1);
        const ttl = Number(result?.[1] ?? windowSeconds);

        const remaining = Math.max(0, limit - count);
        return {
          allowed: count <= limit,
          remaining,
          resetTime: now + (ttl > 0 ? ttl * 1000 : windowMs),
        };
      } catch (err) {
        this.logger.warn(`Redis rate limit error: ${err}. Falling back to memory rate limiter.`);
      }
    }

    // In-memory rate limiting fallback
    const record = this.rateLimitStore.get(key);
    if (!record || record.resetAt <= now) {
      this.rateLimitStore.set(key, { count: 1, resetAt: now + windowMs });
      return { allowed: true, remaining: limit - 1, resetTime: now + windowMs };
    }

    record.count++;
    const allowed = record.count <= limit;
    const remaining = Math.max(0, limit - record.count);
    return { allowed, remaining, resetTime: record.resetAt };
  }

  /**
   * Non-destructive lockout check before password verification.
   * Only genuine failed credential attempts should increment the lockout counter.
   */
  async isLoginLocked(
    emailOrUsername: string,
    maxAttempts = 5,
  ): Promise<{ locked: boolean; remaining: number }> {
    const key = `lockout:failed:${emailOrUsername.toLowerCase()}`;
    const fullKey = `cambium:rate-limit:${key}`;

    if (this.isConnected && this.client) {
      try {
        const raw = await this.client.get(fullKey);
        const count = raw ? parseInt(raw, 10) || 0 : 0;
        const remaining = Math.max(0, maxAttempts - count);
        return { locked: count >= maxAttempts, remaining };
      } catch (err) {
        this.logger.warn(`Redis lockout check error: ${err}. Falling back to memory store.`);
      }
    }

    const now = Date.now();
    const record = this.rateLimitStore.get(fullKey);
    if (!record || record.resetAt <= now) {
      return { locked: false, remaining: maxAttempts };
    }
    const remaining = Math.max(0, maxAttempts - record.count);
    return { locked: record.count >= maxAttempts, remaining };
  }

  /**
   * Account Lockout Security: Records failed login attempts.
   * After maxAttempts (default 5), locks account for lockoutSeconds (default 15 minutes).
   */
  async recordFailedLogin(emailOrUsername: string, maxAttempts = 5, lockoutSeconds = 900): Promise<{ locked: boolean; remaining: number }> {
    const key = `lockout:failed:${emailOrUsername.toLowerCase()}`;
    const result = await this.checkRateLimit(key, maxAttempts, lockoutSeconds);
    return {
      locked: !result.allowed,
      remaining: result.remaining,
    };
  }

  /**
   * Clears failed login counter upon successful authentication
   */
  async resetFailedLogins(emailOrUsername: string): Promise<void> {
    const key = `lockout:failed:${emailOrUsername.toLowerCase()}`;
    const fullKey = `cambium:rate-limit:${key}`;
    if (this.isConnected && this.client) {
      await this.client.del(fullKey);
    }
    this.rateLimitStore.delete(fullKey);
  }

  /**
   * Zero-Trust JWT Blacklist: Revokes a JWT ID (jti) until token expiration
   */
  async blacklistJti(jti: string, ttlSeconds: number): Promise<void> {
    const key = `blacklist:jti:${jti}`;
    await this.set(key, 'revoked', Math.max(ttlSeconds, 1));
  }

  /**
   * Checks if a JWT ID (jti) has been revoked
   */
  async isBlacklisted(jti: string): Promise<boolean> {
    const key = `blacklist:jti:${jti}`;
    const status = await this.get(key);
    return status === 'revoked';
  }

  isReady(): boolean {
    return this.isConnected && Boolean(this.client);
  }

  /**
   * Health & Diagnostic Telemetry for Redis Cluster / In-Memory Store
   */
  async getHealthInfo(): Promise<{
    status: 'CONNECTED' | 'IN_MEMORY_FALLBACK';
    mode: 'DISTRIBUTED_REDIS' | 'RESILIENT_MEMORY';
    reason: RedisHealthReason;
    pingMs: number;
    memoryCacheEntries: number;
    rateLimitEntries: number;
  }> {
    if (this.isConnected && this.client) {
      const start = Date.now();
      try {
        await this.client.ping();
        this.lastReason = 'connected';
        return {
          status: 'CONNECTED',
          mode: 'DISTRIBUTED_REDIS',
          reason: 'connected',
          pingMs: Date.now() - start,
          memoryCacheEntries: this.memoryCache.size,
          rateLimitEntries: this.rateLimitStore.size,
        };
      } catch (err) {
        this.lastReason = this.classifyErrorReason(err);
        this.logger.warn(`Redis ping check failed (${this.lastReason})`);
      }
    }

    return {
      status: 'IN_MEMORY_FALLBACK',
      mode: 'RESILIENT_MEMORY',
      reason: this.lastReason === 'connected' ? 'disconnected' : this.lastReason,
      pingMs: 0,
      memoryCacheEntries: this.memoryCache.size,
      rateLimitEntries: this.rateLimitStore.size,
    };
  }
}
