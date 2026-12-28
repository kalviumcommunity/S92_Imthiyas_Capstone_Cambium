import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { json, urlencoded } from 'express';
import * as fs from 'fs';
import * as path from 'path';
import * as dotenv from 'dotenv';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';
import { RedisIoAdapter } from './common/adapters/redis-io.adapter';
import { validateStartupEnvironment } from './config/env.validation';

// Clean environment initialization
const localEnv = path.resolve(process.cwd(), '.env');
const parentEnv = path.resolve(process.cwd(), '..', '.env');
if (fs.existsSync(localEnv)) {
  dotenv.config({ path: localEnv });
} else if (fs.existsSync(parentEnv)) {
  dotenv.config({ path: parentEnv });
} else {
  dotenv.config();
}

async function bootstrap() {
  if (process.env.NODE_ENV === 'production' && process.env.SKIP_STARTUP_MIGRATIONS !== 'true') {
    const migrationScriptPath = path.resolve(process.cwd(), 'scripts', 'run-migrations.js');
    if (fs.existsSync(migrationScriptPath)) {
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const runMigrations = require(migrationScriptPath);
        if (typeof runMigrations === 'function') {
          await runMigrations();
        }
      } catch (err: any) {
        console.error('[Cambium Startup] Fatal migration failure:', err?.message || err);
        throw err;
      }
    }
  }

  const envCheck = validateStartupEnvironment();
  for (const warning of envCheck.warnings) {
    console.warn(`[Cambium Env] ${warning}`);
  }
  const app = await NestFactory.create(AppModule);
  const expressApp = app.getHttpAdapter().getInstance() as {
    set?: (k: string, v: unknown) => void;
    disable?: (k: string) => void;
  };
  expressApp.set?.('trust proxy', 1);
  expressApp.disable?.('x-powered-by');

  // Express payload body limits to prevent memory exhaustion / DoS
  app.use(json({ limit: '2mb' }));
  app.use(urlencoded({ extended: true, limit: '2mb' }));

  // Cookie parser middleware for rotating refresh cookies
  app.use(cookieParser());

  // Enterprise Security Headers (X-Frame-Options, nosniff, Referrer, HSTS in prod)
  app.use((req: any, res: any, next: any) => {
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader(
      'Permissions-Policy',
      'camera=(), microphone=(), geolocation=(), interest-cohort=()',
    );
    if (process.env.NODE_ENV === 'production') {
      res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
    }
    next();
  });

  // Strict allowlist CORS configuration (no blanket wildcard fallback in production)
  const configuredOrigins = process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean)
    : ['http://localhost:3000', 'http://127.0.0.1:3000', 'https://cambium-research.vercel.app'];

  const isProd = process.env.NODE_ENV === 'production';

  // CSRF defense-in-depth for cross-site cookie-authenticated state-changing requests
  const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
  app.use((req: any, res: any, next: any) => {
    if (!STATE_CHANGING_METHODS.has(String(req.method || '').toUpperCase())) {
      return next();
    }
    const authHeader = String(req.headers?.authorization || '');
    const hasCookieAuth = Boolean(
      req.cookies?.cambium_access_token || req.cookies?.cambium_token || req.cookies?.cambium_refresh_token,
    );
    if (!authHeader.startsWith('Bearer ') && hasCookieAuth) {
      const originHeader = String(req.headers?.origin || '');
      const refererHeader = String(req.headers?.referer || '');
      let requestOrigin = originHeader;
      if (!requestOrigin && refererHeader) {
        try {
          requestOrigin = new URL(refererHeader).origin;
        } catch {
          requestOrigin = '';
        }
      }
      const allowedLocal =
        !isProd && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(requestOrigin);
      if ((!requestOrigin && isProd) || (requestOrigin && !configuredOrigins.includes(requestOrigin) && !allowedLocal)) {
        res.status(403).json({
          statusCode: 403,
          message: 'Cross-site cookie mutation blocked by origin policy.',
        });
        return;
      }
    }
    next();
  });

  app.enableCors({
    origin: (origin, callback) => {
      if (!origin) {
        callback(null, true);
        return;
      }
      if (configuredOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      if (!isProd && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error(`Origin ${origin} not permitted by Cambium CORS policy`), false);
    },
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
    exposedHeaders: [
      'X-Request-Id',
      'X-Trace-Id',
      'Traceparent',
      'X-RateLimit-Limit',
      'X-RateLimit-Remaining',
      'X-RateLimit-Reset',
      'Retry-After',
      'ETag',
    ],
  });

  // Strict schema validation aligned with SECURITY.md OWASP baseline
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  // Distributed Socket.io Gateway backed by Redis Adapter (with graceful local fallback)
  const redisIoAdapter = new RedisIoAdapter(app);
  await redisIoAdapter.connectToRedis();
  app.useWebSocketAdapter(redisIoAdapter);

  // OpenAPI (Swagger) Specification
  const swaggerConfig = new DocumentBuilder()
    .setTitle('Cambium API — Research Opportunity Discovery & Intelligence Platform')
    .setDescription(
      'Enterprise REST, SSE, and Distributed WebSockets API with Zero-Trust Auth, Outbox Consistency, and SRE Observability.',
    )
    .setVersion('2.0')
    .addBearerAuth()
    .addCookieAuth('cambium_refresh_token')
    .build();

  const swaggerEnabled =
    process.env.NODE_ENV !== 'production' || process.env.ENABLE_SWAGGER === 'true';
  if (swaggerEnabled) {
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document);
  }

  const port = process.env.PORT || 5000;
  const httpServer = await app.listen(port, '0.0.0.0');
  if (httpServer && typeof httpServer === 'object') {
    httpServer.keepAliveTimeout = 65000;
    httpServer.headersTimeout = 66000;
    httpServer.requestTimeout = 30000;
  }

  console.log(`Cambium NestJS API running on http://localhost:${port}`);
  if (swaggerEnabled) {
    console.log(`OpenAPI / Swagger documentation at http://localhost:${port}/api/docs`);
  } else {
    console.log('OpenAPI / Swagger documentation disabled in production (set ENABLE_SWAGGER=true to enable)');
  }
  console.log(`Distributed WebSockets (/chat) and SSE (/api/v1/events/stream) active`);
}

bootstrap().catch((error: unknown) => {
  const message = error instanceof Error ? error.stack || error.message : String(error);
  console.error('[Cambium API] Application startup failed:', message);
  process.exit(1);
});
