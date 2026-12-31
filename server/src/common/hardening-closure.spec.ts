import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ConflictException, ExecutionContext, HttpException, HttpStatus } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { firstValueFrom, of, throwError } from 'rxjs';
import { buildRedisTlsOptions } from './redis/redis-tls.util';
import { IdempotencyInterceptor } from './interceptors/idempotency.interceptor';
import { NetworkRateLimiterGuard } from '../modules/network/network-rate-limiter.guard';
import { TelemetryController } from './telemetry/telemetry.controller';
import { TelemetryService } from './telemetry/telemetry.service';
import { SamlService } from '../modules/auth/saml/saml.service';

function createHttpContext(options: {
  method?: string;
  path?: string;
  url?: string;
  headers?: Record<string, string>;
  user?: { id: string };
  ip?: string;
}) {
  const responseHeaders: Record<string, string> = {};
  let statusCode = 200;
  const ctx = {
    getType: () => 'http',
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => ({
        method: options.method ?? 'POST',
        path: options.path ?? '/api/v1/opportunities',
        url: options.url ?? '/api/v1/opportunities',
        headers: options.headers ?? {},
        user: options.user,
        ip: options.ip ?? '198.51.100.10',
        socket: {},
      }),
      getResponse: () => ({
        get statusCode() {
          return statusCode;
        },
        set statusCode(val: number) {
          statusCode = val;
        },
        status: (code: number) => {
          statusCode = code;
        },
        setHeader: (name: string, value: string) => {
          responseHeaders[name.toLowerCase()] = value;
        },
      }),
    }),
  } as unknown as ExecutionContext;
  return { ctx, responseHeaders, getStatus: () => statusCode };
}

describe('Hardening Closure Regression Suite (EW-104, EW-106, EW-204, EW-205, EW-506)', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    NetworkRateLimiterGuard.clearBuckets();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  describe('buildRedisTlsOptions (EW-106)', () => {
    it('returns empty config for plain redis:// or undefined URLs', () => {
      expect(buildRedisTlsOptions(undefined)).toEqual({});
      expect(buildRedisTlsOptions('redis://localhost:6379')).toEqual({});
    });

    it('pins REDIS_TLS_CA and enforces rejectUnauthorized=true for rediss://', () => {
      process.env.REDIS_TLS_CA = '-----BEGIN CERTIFICATE-----\\nABC\\n-----END CERTIFICATE-----';
      delete process.env.REDIS_TLS_REJECT_UNAUTHORIZED;
      const cfg = buildRedisTlsOptions('rediss://cache.internal:6380');
      expect(cfg.tls?.rejectUnauthorized).toBe(true);
      expect(cfg.tls?.ca).toContain('\nABC\n');
    });

    it('honors explicit REDIS_TLS_REJECT_UNAUTHORIZED override', () => {
      delete process.env.REDIS_TLS_CA;
      process.env.REDIS_TLS_REJECT_UNAUTHORIZED = 'false';
      expect(buildRedisTlsOptions('rediss://cache.internal:6380').tls?.rejectUnauthorized).toBe(false);
      process.env.REDIS_TLS_REJECT_UNAUTHORIZED = 'true';
      expect(buildRedisTlsOptions('rediss://cache.internal:6380').tls?.rejectUnauthorized).toBe(true);
    });
  });

  describe('IdempotencyInterceptor PostgreSQL fallback (EW-204)', () => {
    it('stores MISS-STORED-PG on first call and replays HIT-IDEMPOTENCY-PG on duplicate key', async () => {
      const store = new Map<string, any>();
      const dataSource = {
        isInitialized: true,
        query: vi.fn(async (sql: string, params: any[]) => {
          if (sql.includes('SELECT state, status_code')) {
            const row = store.get(params[0]);
            return row ? [row] : [];
          }
          if (sql.includes('INSERT INTO public.idempotency_keys')) {
            if (sql.includes("'COMPLETED'")) {
              const existing = store.get(params[0]) ?? {};
              store.set(params[0], {
                ...existing,
                state: 'COMPLETED',
                status_code: params[1],
                response_body: JSON.parse(params[2]),
              });
              return [];
            }
            if (store.has(params[0])) return [];
            store.set(params[0], {
              state: 'PROCESSING',
              status_code: null,
              response_body: null,
              created_at: new Date().toISOString(),
            });
            return [{ key: params[0] }];
          }
          if (sql.includes('UPDATE public.idempotency_keys')) {
            const existing = store.get(params[0]) ?? {};
            store.set(params[0], {
              ...existing,
              state: 'COMPLETED',
              status_code: params[1],
              response_body: JSON.parse(params[2]),
            });
            return [];
          }
          if (sql.includes('DELETE FROM public.idempotency_keys')) {
            store.delete(params[0]);
            return [];
          }
          return [];
        }),
      } as any;

      const redisStub = { getClient: () => null } as any;
      const interceptor = new IdempotencyInterceptor(new Reflector(), redisStub, dataSource);

      const first = createHttpContext({
        headers: { 'idempotency-key': 'idem-pg-001' },
        user: { id: 'user-1' },
      });
      const firstResult = await firstValueFrom(
        await interceptor.intercept(first.ctx, { handle: () => of({ id: 'created-1' }) }),
      );
      expect(firstResult).toEqual({ id: 'created-1' });
      // Wait a microtask for tap async completion update
      await new Promise((r) => setTimeout(r, 10));
      expect(first.responseHeaders['x-cache']).toBe('MISS-STORED-PG');

      const second = createHttpContext({
        headers: { 'idempotency-key': 'idem-pg-001' },
        user: { id: 'user-1' },
      });
      const secondResult = await firstValueFrom(
        await interceptor.intercept(second.ctx, { handle: () => of({ id: 'should-not-run' }) }),
      );
      expect(secondResult).toEqual({ id: 'created-1' });
      expect(second.responseHeaders['x-cache']).toBe('HIT-IDEMPOTENCY-PG');
    });

    it('rejects concurrent PROCESSING request with ConflictException and clears lock on handler error', async () => {
      const store = new Map<string, any>();
      const dataSource = {
        isInitialized: true,
        query: vi.fn(async (sql: string, params: any[]) => {
          if (sql.includes('SELECT state')) {
            const row = store.get(params[0]);
            return row ? [row] : [];
          }
          if (sql.includes('INSERT INTO public.idempotency_keys')) {
            if (store.has(params[0])) return [];
            store.set(params[0], { state: 'PROCESSING', created_at: new Date().toISOString() });
            return [{ key: params[0] }];
          }
          if (sql.includes('DELETE FROM public.idempotency_keys')) {
            store.delete(params[0]);
            return [];
          }
          return [];
        }),
      } as any;

      const interceptor = new IdempotencyInterceptor(new Reflector(), { getClient: () => null } as any, dataSource);

      const failing = createHttpContext({ headers: { 'idempotency-key': 'idem-pg-err' } });
      await expect(
        firstValueFrom(await interceptor.intercept(failing.ctx, { handle: () => throwError(() => new Error('boom')) })),
      ).rejects.toThrow('boom');
      await new Promise((r) => setTimeout(r, 10));
      expect(store.size).toBe(0);

      // Simulate active PROCESSING entry
      store.set('idempotency:anonymous:POST:/api/v1/opportunities:idem-pg-busy', {
        state: 'PROCESSING',
        created_at: new Date().toISOString(),
      });
      const busy = createHttpContext({ headers: { 'idempotency-key': 'idem-pg-busy' } });
      await expect(
        interceptor.intercept(busy.ctx, { handle: () => of({ ok: true }) }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('NetworkRateLimiterGuard Redis and PostgreSQL backing (EW-205)', () => {
    it('prefers RedisService.checkRateLimit when Redis client is connected', async () => {
      const redisStub = {
        getClient: () => ({ status: 'ready' }),
        checkRateLimit: vi
          .fn()
          .mockResolvedValueOnce({ allowed: true, remaining: 119, resetTime: Date.now() + 60_000 })
          .mockResolvedValueOnce({ allowed: false, remaining: 0, resetTime: Date.now() + 30_000 }),
      } as any;

      const guard = new NetworkRateLimiterGuard(new Reflector(), redisStub, undefined);
      const first = createHttpContext({ user: { id: 'u-redis' } });
      expect(await guard.canActivate(first.ctx)).toBe(true);
      expect(first.responseHeaders['x-ratelimit-remaining']).toBe('119');

      const second = createHttpContext({ user: { id: 'u-redis' } });
      await expect(guard.canActivate(second.ctx)).rejects.toMatchObject({
        status: HttpStatus.TOO_MANY_REQUESTS,
      });
      expect(second.responseHeaders['retry-after']).toBeDefined();
    });

    it('uses durable PostgreSQL rate_limit_buckets when Redis is unavailable', async () => {
      let count = 119;
      const dataSource = {
        isInitialized: true,
        query: vi.fn(async () => {
          count += 1;
          return [{ request_count: count, expires_at: new Date(Date.now() + 60_000).toISOString() }];
        }),
      } as any;

      const guard = new NetworkRateLimiterGuard(new Reflector(), { getClient: () => null } as any, dataSource);
      const ok = createHttpContext({ ip: '203.0.113.77' });
      expect(await guard.canActivate(ok.ctx)).toBe(true);
      expect(ok.responseHeaders['x-ratelimit-remaining']).toBe('0');

      const blocked = createHttpContext({ ip: '203.0.113.77' });
      await expect(guard.canActivate(blocked.ctx)).rejects.toThrow(HttpException);
      expect(dataSource.query).toHaveBeenCalledTimes(2);
    });
  });

  describe('TelemetryController Prometheus exposition (EW-506)', () => {
    it('emits valid Prometheus text exposition metrics', async () => {
      const telemetry = new TelemetryService();
      const span = telemetry.startSpan('GET /health', { kind: 'SERVER' });
      span.end('OK');
      const controller = new TelemetryController(telemetry);
      const output = await controller.getPrometheusMetrics();

      expect(output).toContain('# TYPE cambium_http_requests_total counter');
      expect(output).toContain('cambium_http_requests_total 1');
      expect(output).toContain('cambium_http_latency_ms{quantile="0.95"}');
      expect(output).toContain('cambium_db_up');
      expect(output).toContain('cambium_uptime_seconds');
      expect(output.endsWith('\n')).toBe(true);
    });
  });

  describe('SamlService comment-injection & Issuer checks (EW-104)', () => {
    it('rejects XML comments in assertions and signature verification', () => {
      const saml = new SamlService();
      const commented = saml
        .generateMockIdpAssertion({ eppn: 'alice@stanford.edu' })
        .replace('alice@stanford.edu', 'alice@evil.com<!-- -->@stanford.edu');
      expect(() => saml.parseSamlAssertion(commented)).toThrow('XML comments');
      expect(() => saml.verifyXmlSignature(commented, 'dummy-cert')).toThrow('comments');
    });

    it('rejects unexpected SAML Issuer when SAML_IDP_ENTITY_ID is configured', () => {
      process.env.SAML_IDP_ENTITY_ID = 'https://idp.mit.edu/idp/shibboleth';
      const saml = new SamlService();
      const stanfordAssertion = saml.generateMockIdpAssertion({ eppn: 'alice@stanford.edu' });
      expect(() => saml.parseSamlAssertion(stanfordAssertion)).toThrow('Issuer mismatch');
    });
  });
});
