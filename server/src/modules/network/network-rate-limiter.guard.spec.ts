import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ExecutionContext, HttpException, HttpStatus } from '@nestjs/common';
import * as jwt from 'jsonwebtoken';
import { NetworkRateLimiterGuard } from './network-rate-limiter.guard';
import { getJwtSecret } from '../auth/jwt.config';

describe('NetworkRateLimiterGuard', () => {
  let guard: NetworkRateLimiterGuard;

  beforeEach(() => {
    NetworkRateLimiterGuard.clearBuckets();
    guard = new NetworkRateLimiterGuard();
  });

  const createMockContext = (
    ip = '198.51.100.1',
    extraHeaders: Record<string, string> = {},
    responseHeaders: Record<string, string> = {},
  ): ExecutionContext => {
    const headers: Record<string, string> = { ...extraHeaders };

    return {
      getType: () => 'http',
      switchToHttp: () => ({
        getRequest: () => ({ ip, headers, socket: {}, url: '/api/v1/projects' }),
        getResponse: () => ({
          setHeader: (name: string, value: string) => {
            responseHeaders[name.toLowerCase()] = value;
          },
        }),
      }),
      getHandler: () => ({}),
      getClass: () => ({}),
    } as unknown as ExecutionContext;
  };

  it('should allow requests within rate limit and set rate-limit headers', async () => {
    const responseHeaders: Record<string, string> = {};
    const context = createMockContext('198.51.100.1', {}, responseHeaders);
    const canActivate = await guard.canActivate(context);
    expect(canActivate).toBe(true);
    expect(responseHeaders['x-ratelimit-limit']).toBe('120');
    expect(responseHeaders['x-ratelimit-remaining']).toBe('120');
  });

  it('should prevent rate-limit bypass via spoofed x-user-id header', async () => {
    const ip = '203.0.113.99';
    for (let i = 0; i < 120; i++) {
      await guard.canActivate(createMockContext(ip, { 'x-user-id': `spoofed-${i}` }));
    }

    await expect(
      guard.canActivate(createMockContext(ip, { 'x-user-id': 'spoofed-new' })),
    ).rejects.toThrowError(HttpException);
  });

  it('should give independent rate-limit buckets to two distinct JWT users sharing the same IP (CAN-11)', async () => {
    const sharedIp = '198.51.100.42';
    const secret = getJwtSecret();
    const tokenA = jwt.sign({ id: 'user-alpha', type: 'access' }, secret, { algorithm: 'HS256', expiresIn: '5m' });
    const tokenB = jwt.sign({ id: 'user-beta', type: 'access' }, secret, { algorithm: 'HS256', expiresIn: '5m' });

    for (let i = 0; i < 120; i++) {
      await guard.canActivate(createMockContext(sharedIp, { authorization: `Bearer ${tokenA}` }));
    }

    // User A is exhausted
    await expect(
      guard.canActivate(createMockContext(sharedIp, { authorization: `Bearer ${tokenA}` })),
    ).rejects.toThrowError(HttpException);

    // User B on the exact same IP still has a fresh bucket
    const userBAllowed = await guard.canActivate(
      createMockContext(sharedIp, { authorization: `Bearer ${tokenB}` }),
    );
    expect(userBAllowed).toBe(true);
  });

  it('should ignore invalid JWT signatures and fall back to req.ip bucket', async () => {
    const sharedIp = '198.51.100.77';
    const badToken = jwt.sign({ id: 'attacker-spoof', type: 'access' }, 'wrong-secret', { algorithm: 'HS256' });

    for (let i = 0; i < 120; i++) {
      await guard.canActivate(createMockContext(sharedIp, { authorization: `Bearer ${badToken}` }));
    }

    await expect(guard.canActivate(createMockContext(sharedIp))).rejects.toThrowError(HttpException);
  });

  it('should pass rl:user:<id> to RedisService when a valid JWT cookie or header is present', async () => {
    const checkRateLimit = vi.fn().mockResolvedValue({
      allowed: true,
      remaining: 119,
      resetTime: Date.now() + 60_000,
    });
    const mockRedis = { getClient: () => ({}), checkRateLimit } as any;
    const redisGuard = new NetworkRateLimiterGuard(undefined, mockRedis);
    const token = jwt.sign({ id: 'redis-user-1', type: 'access' }, getJwtSecret(), { algorithm: 'HS256' });

    const allowed = await redisGuard.canActivate(
      createMockContext('192.0.2.10', { cookie: `cambium_access_token=${encodeURIComponent(token)}` }),
    );
    expect(allowed).toBe(true);
    expect(checkRateLimit).toHaveBeenCalledWith('rl:user:redis-user-1', 120, 60);
  });

  it('should throw 429 Too Many Requests when request burst exceeds configured limit', async () => {
    const ip = '203.0.113.50';
    // Exhaust 120 default requests
    for (let i = 0; i < 120; i++) {
      await guard.canActivate(createMockContext(ip));
    }

    // 121st request must trigger 429
    await expect(guard.canActivate(createMockContext(ip))).rejects.toThrowError(HttpException);

    try {
      await guard.canActivate(createMockContext(ip));
    } catch (err: any) {
      expect(err.getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
      expect(err.getResponse().retryAfterSeconds).toBeDefined();
    }
  });
});
