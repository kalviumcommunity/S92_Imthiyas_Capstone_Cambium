import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { RedisService } from './redis.service';

describe('RedisService', () => {
  let redisService: RedisService;

  beforeEach(async () => {
    redisService = new RedisService();
    await redisService.onModuleInit();
  });

  afterEach(async () => {
    await redisService.onModuleDestroy();
  });

  it('should store and retrieve key-value pairs in resilient memory mode', async () => {
    await redisService.set('test_key', 'cambium_value');
    const val = await redisService.get('test_key');
    expect(val).toBe('cambium_value');
  });

  it('should delete keys properly', async () => {
    await redisService.set('key_to_delete', 'value');
    await redisService.del('key_to_delete');
    const val = await redisService.get('key_to_delete');
    expect(val).toBeNull();
  });

  it('should blacklist and verify jti revocation status', async () => {
    const testJti = 'test-jti-uuid-9999';
    expect(await redisService.isBlacklisted(testJti)).toBe(false);

    await redisService.blacklistJti(testJti, 3600);
    expect(await redisService.isBlacklisted(testJti)).toBe(true);
  });

  it('should use an atomic Lua script for Redis checkRateLimit (CAN-11)', async () => {
    const evalSpy = vi.fn().mockResolvedValue([2, 45]);
    (redisService as any).isConnected = true;
    (redisService as any).client = {
      eval: evalSpy,
      quit: vi.fn().mockResolvedValue('OK'),
    };

    const result = await redisService.checkRateLimit('rl:user:u1', 10, 60);

    expect(evalSpy).toHaveBeenCalledTimes(1);
    const [script, numKeys, key, ttlArg] = evalSpy.mock.calls[0];
    expect(script).toContain("redis.call('INCR'");
    expect(script).toContain("redis.call('EXPIRE'");
    expect(numKeys).toBe(1);
    expect(key).toBe('cambium:rate-limit:rl:user:u1');
    expect(ttlArg).toBe('60');
    expect(result.allowed).toBe(true);
    expect(result.remaining).toBe(8);
    expect(result.resetTime).toBeGreaterThan(Date.now());
  });
});
