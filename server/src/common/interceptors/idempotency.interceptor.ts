import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  BadRequestException,
  ConflictException,
  ServiceUnavailableException,
  Logger,
  Optional,
  Inject,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { Observable, of, throwError, from } from 'rxjs';
import { switchMap, map, catchError } from 'rxjs/operators';
import { Request, Response } from 'express';
import { RedisService } from '../redis/redis.service';
import { IDEMPOTENT_METADATA_KEY, IdempotentOptions } from '../decorators/idempotent.decorator';

interface CachedIdempotencyRecord {
  state: 'PROCESSING' | 'COMPLETED';
  statusCode?: number;
  body?: any;
  createdAt: string;
}

@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  private readonly logger = new Logger(IdempotencyInterceptor.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly redisService: RedisService,
    @Optional() @Inject(DataSource) private readonly dataSource?: DataSource,
  ) {}

  private get usePgFallback(): boolean {
    const redisAvailable =
      typeof this.redisService?.getClient === 'function'
        ? Boolean(this.redisService.getClient())
        : false;
    return Boolean(!redisAvailable && this.dataSource?.isInitialized);
  }

  private async pgGet(key: string): Promise<string | null> {
    if (!this.dataSource?.isInitialized) return null;
    try {
      const rows = await this.dataSource.query(
        `SELECT state, status_code, response_body, created_at
         FROM public.idempotency_keys
         WHERE key = $1 AND expires_at > NOW()
         LIMIT 1`,
        [key],
      );
      if (!rows?.[0]) return null;
      const r = rows[0];
      return JSON.stringify({
        state: r.state,
        statusCode: r.status_code ?? undefined,
        body: r.response_body ?? undefined,
        createdAt: r.created_at,
      } satisfies CachedIdempotencyRecord);
    } catch (err: any) {
      this.logger.warn(`PG idempotency lookup failed: ${err?.message}`);
      return null;
    }
  }

  private async pgAcquire(key: string, lockSeconds: number): Promise<boolean> {
    if (!this.dataSource?.isInitialized) {
      throw new ServiceUnavailableException(
        'Idempotency store unavailable; please retry this mutation safely.',
      );
    }
    try {
      const rows = await this.dataSource.query(
        `INSERT INTO public.idempotency_keys (key, state, expires_at, created_at, updated_at)
         VALUES ($1, 'PROCESSING', NOW() + ($2::text || ' seconds')::interval, NOW(), NOW())
         ON CONFLICT (key) DO UPDATE
           SET state = 'PROCESSING', status_code = NULL, response_body = NULL,
               expires_at = NOW() + ($2::text || ' seconds')::interval, updated_at = NOW()
           WHERE public.idempotency_keys.expires_at <= NOW()
         RETURNING key`,
        [key, String(lockSeconds)],
      );
      return Array.isArray(rows) && rows.length > 0;
    } catch (err: any) {
      this.logger.warn(`PG idempotency acquire failed (failing closed): ${err?.message}`);
      throw new ServiceUnavailableException(
        'Idempotency store temporarily unavailable; please retry this mutation.',
      );
    }
  }

  private async pgComplete(key: string, statusCode: number, body: any, ttlSeconds: number): Promise<void> {
    if (!this.dataSource?.isInitialized) return;
    try {
      // Upsert so a mid-request Redis -> PG failover never drops completion as a 0-row UPDATE.
      await this.dataSource.query(
        `INSERT INTO public.idempotency_keys (key, state, status_code, response_body, expires_at, created_at, updated_at)
         VALUES ($1, 'COMPLETED', $2, $3::jsonb, NOW() + ($4::text || ' seconds')::interval, NOW(), NOW())
         ON CONFLICT (key) DO UPDATE
           SET state = 'COMPLETED', status_code = EXCLUDED.status_code,
               response_body = EXCLUDED.response_body, expires_at = EXCLUDED.expires_at,
               updated_at = NOW()`,
        [key, statusCode, JSON.stringify(body ?? null), String(ttlSeconds)],
      );
    } catch (err: any) {
      this.logger.warn(`Failed to persist completed idempotency key in PG: ${err?.message}`);
    }
  }

  private async pgDelete(key: string): Promise<void> {
    if (!this.dataSource?.isInitialized) return;
    await this.dataSource.query(`DELETE FROM public.idempotency_keys WHERE key = $1`, [key]).catch(() => {});
  }

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<any>> {
    // Only apply to HTTP requests
    if (typeof context.getType === 'function' && context.getType() !== 'http') {
      return next.handle();
    }

    const httpContext = typeof context.switchToHttp === 'function' ? context.switchToHttp() : null;
    const req = httpContext?.getRequest ? httpContext.getRequest<Request>() : null;
    const res = httpContext?.getResponse ? httpContext.getResponse<Response>() : null;

    if (!req || !req.headers) {
      return next.handle();
    }

    // Idempotency applies only to mutating state operations
    if (req.method && !['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      return next.handle();
    }

    const options =
      this.reflector?.getAllAndOverride<IdempotentOptions>(IDEMPOTENT_METADATA_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) || {};

    const rawKey = req.headers['idempotency-key'] || req.headers['x-idempotency-key'];
    const idempotencyKey = Array.isArray(rawKey) ? rawKey[0] : rawKey;

    // Check if idempotency is mandatory for this mutation
    if (options.required && !idempotencyKey) {
      throw new BadRequestException(
        'Idempotency-Key header is mandatory for this mutation to prevent duplicate grant submissions',
      );
    }

    // If no key provided and not strictly required, pass through
    if (!idempotencyKey) {
      return next.handle();
    }

    // Build unique cache key scoped by user and endpoint
    const userId = (req as any).user?.id || 'anonymous';
    const redisKey = `idempotency:${userId}:${req.method}:${req.path}:${idempotencyKey}`;
    const ttlSeconds = options.ttlSeconds || 86400; // Default 24 hours
    let activeUsePg = this.usePgFallback;
    const rawRedisClient =
      typeof this.redisService?.getClient === 'function' ? this.redisService.getClient() : null;
    const hasDurablePg = Boolean(this.dataSource?.isInitialized);

    const readRecord = async (key: string): Promise<string | null> => {
      if (activeUsePg) return this.pgGet(key);
      // When PG is initialized, call the raw Redis client directly so a mid-request Redis error
      // triggers PG fallback instead of silently falling back to per-process memory cache.
      if (hasDurablePg && rawRedisClient) {
        try {
          return await rawRedisClient.get(key);
        } catch (err: any) {
          this.logger.warn(`Redis idempotency get failed (${err?.message}); switching to PostgreSQL store.`);
          activeUsePg = true;
          return this.pgGet(key);
        }
      }
      try {
        return await this.redisService.get(key);
      } catch (err: any) {
        if (hasDurablePg) {
          this.logger.warn(`Redis idempotency get failed (${err?.message}); switching to PostgreSQL store.`);
          activeUsePg = true;
          return this.pgGet(key);
        }
        throw err;
      }
    };

    const acquireLock = async (key: string, value: string, lockSeconds: number): Promise<boolean> => {
      if (activeUsePg) return this.pgAcquire(key, lockSeconds);
      if (hasDurablePg && rawRedisClient) {
        try {
          const result = await rawRedisClient.set(key, value, 'EX', lockSeconds, 'NX');
          return result === 'OK';
        } catch (err: any) {
          this.logger.warn(`Redis idempotency acquire failed (${err?.message}); switching to PostgreSQL store.`);
          activeUsePg = true;
          return this.pgAcquire(key, lockSeconds);
        }
      }
      try {
        if (typeof this.redisService.setIfNotExists === 'function') {
          return await this.redisService.setIfNotExists(key, value, lockSeconds);
        }
        await this.redisService.set(key, value, lockSeconds);
        return true;
      } catch (err: any) {
        if (hasDurablePg) {
          this.logger.warn(`Redis idempotency acquire failed (${err?.message}); switching to PostgreSQL store.`);
          activeUsePg = true;
          return this.pgAcquire(key, lockSeconds);
        }
        throw err;
      }
    };

    const completeRecord = async (
      key: string,
      statusCode: number,
      body: any,
      serialized: string,
    ): Promise<void> => {
      if (activeUsePg) {
        return this.pgComplete(key, statusCode, body, ttlSeconds);
      }
      if (hasDurablePg && rawRedisClient) {
        try {
          await rawRedisClient.set(key, serialized, 'EX', ttlSeconds);
          return;
        } catch (err: any) {
          this.logger.warn(`Redis idempotency complete failed (${err?.message}); persisting to PostgreSQL store.`);
          activeUsePg = true;
          return this.pgComplete(key, statusCode, body, ttlSeconds);
        }
      }
      try {
        await this.redisService.set(key, serialized, ttlSeconds);
      } catch (err: any) {
        if (hasDurablePg) {
          this.logger.warn(`Redis idempotency complete failed (${err?.message}); persisting to PostgreSQL store.`);
          activeUsePg = true;
          return this.pgComplete(key, statusCode, body, ttlSeconds);
        }
        throw err;
      }
    };

    const replayOrThrowConflict = (rawRecord: string): Observable<any> | null => {
      try {
        const record: CachedIdempotencyRecord = JSON.parse(rawRecord);

        if (record.state === 'PROCESSING') {
          throw new ConflictException(
            'A mutation with this Idempotency-Key is currently in progress. Please retry momentarily.',
          );
        }

        if (record.state === 'COMPLETED') {
          this.logger.log(`Idempotency HIT for key "${idempotencyKey}" on ${req.method} ${req.path}`);
          if (res && !res.headersSent) {
            res.setHeader?.('X-Cache', activeUsePg ? 'HIT-IDEMPOTENCY-PG' : 'HIT-IDEMPOTENCY');
            res.setHeader?.('X-Idempotency-Key', idempotencyKey);
            if (record.statusCode) {
              res.status?.(record.statusCode);
            }
          }
          return of(record.body);
        }
      } catch (err: any) {
        if (err instanceof ConflictException) throw err;
        this.logger.warn(`Failed to parse cached idempotency record: ${err?.message}`);
      }
      return null;
    };

    // Inspect durable store (Redis, or PG fallback when Redis is absent/fails)
    const existingRaw = await readRecord(redisKey);
    if (existingRaw) {
      const hit = replayOrThrowConflict(existingRaw);
      if (hit) return hit;
    }

    // Acquire atomic PROCESSING lock (NX / PG upsert) with 60s timeout
    const initialRecord: CachedIdempotencyRecord = {
      state: 'PROCESSING',
      createdAt: new Date().toISOString(),
    };
    const serializedLock = JSON.stringify(initialRecord);
    const acquired = await acquireLock(redisKey, serializedLock, 60);
    if (!acquired) {
      const concurrentRaw = await readRecord(redisKey);
      if (concurrentRaw) {
        const concurrentHit = replayOrThrowConflict(concurrentRaw);
        if (concurrentHit) return concurrentHit;
      }
      throw new ConflictException(
        'A mutation with this Idempotency-Key is currently in progress. Please retry momentarily.',
      );
    }

    return next.handle().pipe(
      switchMap((responseBody) => {
        const statusCode = res?.statusCode ?? 200;
        const completedRecord: CachedIdempotencyRecord = {
          state: 'COMPLETED',
          statusCode,
          body: responseBody,
          createdAt: new Date().toISOString(),
        };
        const persist = completeRecord(redisKey, statusCode, responseBody, JSON.stringify(completedRecord));

        return from(persist).pipe(
          map(() => {
            if (res && !res.headersSent) {
              res.setHeader?.('X-Cache', activeUsePg ? 'MISS-STORED-PG' : 'MISS-STORED');
              res.setHeader?.('X-Idempotency-Key', idempotencyKey);
            }
            return responseBody;
          }),
          catchError(() => of(responseBody)),
        );
      }),
      catchError((err) => {
        // Clear lock on server error to permit scholar to retry
        if (activeUsePg) {
          this.pgDelete(redisKey).catch(() => {});
        } else if (hasDurablePg && rawRedisClient) {
          rawRedisClient.del(redisKey).catch(() => this.pgDelete(redisKey).catch(() => {}));
        } else {
          this.redisService.del(redisKey).catch(() => {});
        }
        return throwError(() => err);
      }),
    );
  }
}
