import * as fs from 'fs';
import * as path from 'path';

const ROOT = path.resolve(__dirname, '../..');

describe('Suite 31 — Scalability, Performance & Resilience Guards', () => {
  test('MultiTierCacheService checks redisService.isReady() and exposes tenant-scoped key builder', () => {
    const src = fs.readFileSync(
      path.join(ROOT, 'server/src/modules/performance/multi-tier-cache.service.ts'),
      'utf8',
    );
    expect(src).toContain('this.redisService.isReady()');
    expect(src).toContain("l2Connected ? 'CONNECTED' : 'IN_MEMORY_FALLBACK'");
    expect(src).toContain('buildScopedKey(');
  });

  test('RedisService exposes synchronous isReady() reflecting live client state', () => {
    const src = fs.readFileSync(
      path.join(ROOT, 'server/src/common/redis/redis.service.ts'),
      'utf8',
    );
    expect(src).toContain('isReady(): boolean');
    expect(src).toContain('return this.isConnected && Boolean(this.client);');
  });

  test('CircuitBreakerService persists per-breaker cooldownMs for getState()', () => {
    const src = fs.readFileSync(
      path.join(ROOT, 'server/src/common/resilience/circuit-breaker.service.ts'),
      'utf8',
    );
    expect(src).toContain('metrics.cooldownMs = opts.cooldownMs;');
    expect(src).toContain('Date.now() - (metrics.lastFailureTime || 0) >= metrics.cooldownMs');
  });

  test('RequestTimeoutInterceptor bypasses SSE and uploads while bounding standard routes', () => {
    const src = fs.readFileSync(
      path.join(ROOT, 'server/src/common/interceptors/request-timeout.interceptor.ts'),
      'utf8',
    );
    expect(src).toContain("accept.includes('text/event-stream')");
    expect(src).toContain("url.includes('/upload')");
    expect(src).toContain('GatewayTimeoutException');
  });
});
