import {
  Injectable,
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  SetMetadata,
  Optional,
  Inject,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { DataSource } from 'typeorm';
import * as jwt from 'jsonwebtoken';
import { RedisService } from '../../common/redis/redis.service';
import { extractAccessTokenFromHeaders, getJwtSecret } from '../auth/jwt.config';

export const RATE_LIMIT_KEY = 'cambium_rate_limit';
export const SKIP_RATE_LIMIT_KEY = 'cambium_skip_rate_limit';

export interface RateLimitOptions {
  limit: number;
  windowSeconds: number;
}

export const RateLimit = (limit: number, windowSeconds = 60) =>
  SetMetadata(RATE_LIMIT_KEY, { limit, windowSeconds } as RateLimitOptions);

export const SkipRateLimit = () => SetMetadata(SKIP_RATE_LIMIT_KEY, true);

interface ClientBucket {
  timestamps: number[];
  resetTime: number;
}

@Injectable()
export class NetworkRateLimiterGuard implements CanActivate {
  private static readonly buckets = new Map<string, ClientBucket>();
  private static readonly MAX_TRACKED_BUCKETS = 10000;
  private readonly defaultLimit = 120; // 120 req/min
  private readonly defaultWindowSeconds = 60;

  constructor(
    private readonly reflector?: Reflector,
    @Optional() @Inject(RedisService) private readonly redisService?: RedisService,
    @Optional() @Inject(DataSource) private readonly dataSource?: DataSource,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (typeof context.getType === 'function' && context.getType() !== 'http') {
      return true;
    }

    const skip = this.reflector?.getAllAndOverride<boolean>(SKIP_RATE_LIMIT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (skip) return true;

    const http = context.switchToHttp();
    const req = http.getRequest();
    const res = http.getResponse();
    if (!req) return true;

    const urlPath = req.url || req.originalUrl || '';
    if (urlPath.startsWith('/health') || urlPath === '/api/v1/network/ping') {
      return true;
    }

    const options = this.reflector?.getAllAndOverride<RateLimitOptions>(RATE_LIMIT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const limit = options?.limit ?? this.defaultLimit;
    const windowSeconds = options?.windowSeconds ?? this.defaultWindowSeconds;
    const windowMs = windowSeconds * 1000;
    const now = Date.now();

    // Key ONLY by authenticated JWT user ID or verified IP (never trust client x-user-id header).
    // Because APP_GUARD runs before controller-level JwtAuthGuard, verify the bearer/cookie JWT
    // signature directly when req.user has not yet been populated (no DB lookup on hot path).
    const clientIp =
      req.ip ||
      req.socket?.remoteAddress ||
      '127.0.0.1';
    let verifiedUserId: string | undefined = req.user?.id;
    if (!verifiedUserId) {
      const token = extractAccessTokenFromHeaders(req.headers || {}, req.cookies);
      if (token) {
        try {
          const decoded = jwt.verify(token, getJwtSecret(), {
            algorithms: ['HS256'],
          }) as Record<string, any> | string;
          if (
            decoded &&
            typeof decoded === 'object' &&
            decoded.type !== 'refresh' &&
            typeof (decoded.id || decoded.sub) === 'string'
          ) {
            verifiedUserId = decoded.id || decoded.sub;
          }
        } catch {
          // Invalid or expired JWT falls back to IP bucket
        }
      }
    }
    const clientKey = verifiedUserId ? `user:${verifiedUserId}` : `ip:${clientIp}`;

    // 1. Prefer distributed Redis counter when connected
    if (this.redisService?.getClient?.()) {
      const rl = await this.redisService.checkRateLimit(`rl:${clientKey}`, limit, windowSeconds);
      const resetSeconds = Math.max(1, Math.ceil((rl.resetTime - now) / 1000));
      if (res?.setHeader) {
        res.setHeader('X-RateLimit-Limit', limit.toString());
        res.setHeader('X-RateLimit-Remaining', rl.remaining.toString());
        res.setHeader('X-RateLimit-Reset', rl.resetTime.toString());
      }
      if (!rl.allowed) {
        if (res?.setHeader) res.setHeader('Retry-After', resetSeconds.toString());
        throw new HttpException(
          {
            statusCode: HttpStatus.TOO_MANY_REQUESTS,
            message: `Network rate limit exceeded. Maximum ${limit} requests per ${windowSeconds}s.`,
            retryAfterSeconds: resetSeconds,
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      return true;
    }

    // 2. Durable PostgreSQL fallback across restarts/replicas when Redis is absent
    if (this.dataSource?.isInitialized) {
      try {
        const rows = await this.dataSource.query(
          `INSERT INTO public.rate_limit_buckets (client_key, window_start, request_count, expires_at)
           VALUES ($1, NOW(), 1, NOW() + ($2::text || ' seconds')::interval)
           ON CONFLICT (client_key) DO UPDATE
             SET request_count = CASE
                   WHEN public.rate_limit_buckets.expires_at <= NOW() THEN 1
                   ELSE public.rate_limit_buckets.request_count + 1
                 END,
                 window_start = CASE
                   WHEN public.rate_limit_buckets.expires_at <= NOW() THEN NOW()
                   ELSE public.rate_limit_buckets.window_start
                 END,
                 expires_at = CASE
                   WHEN public.rate_limit_buckets.expires_at <= NOW()
                     THEN NOW() + ($2::text || ' seconds')::interval
                   ELSE public.rate_limit_buckets.expires_at
                 END
           RETURNING request_count, expires_at`,
          [clientKey, String(windowSeconds)],
        );
        if (rows?.[0]) {
          const count = Number(rows[0].request_count);
          const resetTime = new Date(rows[0].expires_at).getTime();
          const remaining = Math.max(0, limit - count);
          const resetSeconds = Math.max(1, Math.ceil((resetTime - now) / 1000));
          if (res?.setHeader) {
            res.setHeader('X-RateLimit-Limit', limit.toString());
            res.setHeader('X-RateLimit-Remaining', remaining.toString());
            res.setHeader('X-RateLimit-Reset', resetTime.toString());
          }
          if (count > limit) {
            if (res?.setHeader) res.setHeader('Retry-After', resetSeconds.toString());
            throw new HttpException(
              {
                statusCode: HttpStatus.TOO_MANY_REQUESTS,
                message: `Network rate limit exceeded. Maximum ${limit} requests per ${windowSeconds}s.`,
                retryAfterSeconds: resetSeconds,
              },
              HttpStatus.TOO_MANY_REQUESTS,
            );
          }
          return true;
        }
      } catch (err) {
        if (err instanceof HttpException) throw err;
        // Fall through to in-memory sliding window if PG table is unavailable
      }
    }

    // 3. In-memory sliding window fallback
    if (NetworkRateLimiterGuard.buckets.size > NetworkRateLimiterGuard.MAX_TRACKED_BUCKETS) {
      for (const [k, b] of NetworkRateLimiterGuard.buckets.entries()) {
        if (now > b.resetTime) {
          NetworkRateLimiterGuard.buckets.delete(k);
        }
      }
    }

    let bucket = NetworkRateLimiterGuard.buckets.get(clientKey);
    if (!bucket || now > bucket.resetTime) {
      bucket = {
        timestamps: [],
        resetTime: now + windowMs,
      };
      NetworkRateLimiterGuard.buckets.set(clientKey, bucket);
    }

    const windowStart = now - windowMs;
    bucket.timestamps = bucket.timestamps.filter((ts) => ts > windowStart);

    const remaining = Math.max(0, limit - bucket.timestamps.length);
    const resetSeconds = Math.max(1, Math.ceil((bucket.resetTime - now) / 1000));

    if (res?.setHeader) {
      res.setHeader('X-RateLimit-Limit', limit.toString());
      res.setHeader('X-RateLimit-Remaining', remaining.toString());
      res.setHeader('X-RateLimit-Reset', bucket.resetTime.toString());
    }

    if (bucket.timestamps.length >= limit) {
      if (res?.setHeader) {
        res.setHeader('Retry-After', resetSeconds.toString());
      }
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          message: `Network rate limit exceeded. Maximum ${limit} requests per ${windowSeconds}s.`,
          retryAfterSeconds: resetSeconds,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    bucket.timestamps.push(now);
    return true;
  }

  static clearBuckets() {
    NetworkRateLimiterGuard.buckets.clear();
  }
}
