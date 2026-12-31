import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { Reflector } from '@nestjs/core';
import { BadRequestException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { JwtAuthGuard } from '../../modules/auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../modules/auth/guards/roles.guard';
import {
  CronOrAdminGuard,
  getAllowedCronKeyHashes,
} from '../../modules/auth/guards/cron-or-admin.guard';
import { StructuredLoggerService } from '../logging/structured-logger.service';
import { AlertEvaluatorService } from '../../modules/analytics/alert-evaluator.service';
import {
  AlertNotifierService,
  validateAlertWebhookUrl,
} from '../../modules/analytics/alert-notifier.service';
import { AnalyticsController } from '../../modules/analytics/analytics.controller';
import { TelemetryController } from './telemetry.controller';
import { IngestionController } from '../../modules/ingestion/ingestion.controller';
import { QueueService, formatIsoWeekKey } from '../queues/queue.service';
import { DeadlineDigestWorker } from '../../modules/email/workers/deadline-digest.worker';
import { RedisService } from '../redis/redis.service';
import { validateStartupEnvironment } from '../../config/env.validation';
import { UserRole } from '../../modules/users/entities/user.entity';
import { ROLES_KEY } from '../../modules/auth/decorators/roles.decorator';

function makeExecCtx(req: any): any {
  return {
    switchToHttp: () => ({
      getRequest: () => req,
    }),
  };
}

describe('Remediation 008 — Observability, Cron Auth, Job Reliability & Alerting', () => {
  const originalEnv = { ...process.env };
  const originalFetch = global.fetch;

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.CRON_API_KEY;
    delete process.env.CRON_API_KEY_SHA256;
    delete process.env.ALERT_WEBHOOK_URL;
    delete process.env.ALERT_COOLDOWN_MS;
    delete process.env.JOB_EXECUTION_TIMEOUT_MS;
    vi.restoreAllMocks();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    global.fetch = originalFetch;
  });

  it('CronOrAdminGuard supports rotated SHA-256 hashes, rejects weak/invalid/unconfigured keys, and gates JWT fallback to SuperAdmin', async () => {
    const key1 = 'k'.repeat(40);
    const key2 = 'm'.repeat(40);
    const hash1 = createHash('sha256').update(key1).digest('hex');
    const hash2 = createHash('sha256').update(key2).digest('hex');

    expect(getAllowedCronKeyHashes({ CRON_API_KEY: 'short' })).toEqual([]);
    expect(getAllowedCronKeyHashes({ CRON_API_KEY: 'replace_with_' + 'x'.repeat(30) })).toEqual([]);

    const jwtGuard: any = { canActivate: vi.fn().mockResolvedValue(true) };
    const guard = new CronOrAdminGuard(jwtGuard);

    // Unconfigured env rejects with uniform error message
    await expect(
      guard.canActivate(makeExecCtx({ headers: { 'x-cambium-cron-key': key1 } })),
    ).rejects.toThrow(UnauthorizedException);

    process.env.CRON_API_KEY_SHA256 = `${hash1}, ${hash2}`;

    // Valid rotated key passes (including array header) without touching JWT guard
    const req1: any = { headers: { 'x-cambium-cron-key': [key2] } };
    expect(await guard.canActivate(makeExecCtx(req1))).toBe(true);
    expect(req1.authType).toBe('cron_machine_key');
    expect(req1.principal).toBe('cron:archive-expired');
    expect(jwtGuard.canActivate).not.toHaveBeenCalled();

    // Invalid key rejected 401
    await expect(
      guard.canActivate(makeExecCtx({ headers: { 'x-cambium-cron-key': 'z'.repeat(40) } })),
    ).rejects.toThrow(UnauthorizedException);

    // Ordinary Researcher JWT rejected 403
    await expect(
      guard.canActivate(makeExecCtx({ headers: {}, user: { role: 'Researcher' } })),
    ).rejects.toThrow(ForbiddenException);

    // Missing JWT guard fails closed
    const brokenGuard = new CronOrAdminGuard(undefined as any);
    await expect(brokenGuard.canActivate(makeExecCtx({ headers: {} }))).rejects.toThrow(
      UnauthorizedException,
    );

    // SuperAdmin JWT allowed
    expect(
      await guard.canActivate(makeExecCtx({ headers: {}, user: { role: 'SuperAdmin' } })),
    ).toBe(true);
  });

  it('IngestionController keeps archiveExpired free of class-level JwtAuthGuard and records durable COMPLETED/FAILED heartbeats', async () => {
    // Regression check for B6-R1: class-level guards concatenate with method-level guards in NestJS
    expect(Reflect.getMetadata(GUARDS_METADATA, IngestionController)).toBeUndefined();
    expect(Reflect.getMetadata(ROLES_KEY, IngestionController)).toBeUndefined();
    expect(Reflect.getMetadata(GUARDS_METADATA, IngestionController.prototype.triggerCrawl)).toEqual([
      JwtAuthGuard,
      RolesGuard,
    ]);
    expect(Reflect.getMetadata(GUARDS_METADATA, IngestionController.prototype.getStatus)).toEqual([
      JwtAuthGuard,
      RolesGuard,
    ]);
    expect(Reflect.getMetadata(GUARDS_METADATA, IngestionController.prototype.archiveExpired)).toEqual([
      CronOrAdminGuard,
    ]);

    const query = vi.fn().mockResolvedValue([]);
    const ingestionService: any = {
      archiveExpiredOpportunities: vi.fn().mockResolvedValueOnce({ archivedCount: 3 }).mockRejectedValueOnce(new Error('DB boom')),
    };
    const ctrl = new IngestionController(
      ingestionService,
      new StructuredLoggerService(),
      { isInitialized: true, query } as any,
    );

    const ok = await ctrl.archiveExpired();
    expect(ok.status).toBe('completed');
    expect(ok.archivedCount).toBe(3);
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('ON CONFLICT (idempotency_key)'),
      expect.arrayContaining(['cron', 'archive-expired']),
    );

    await expect(ctrl.archiveExpired()).rejects.toThrow('DB boom');
    expect(query).toHaveBeenLastCalledWith(
      expect.stringContaining("'FAILED'"),
      expect.arrayContaining(['cron', 'archive-expired', expect.stringContaining('DB boom')]),
    );
  });

  it('StructuredLoggerService redacts snake_case/kebab-case keys, URI creds, Resend keys, Cookie/Basic, JWTs, and Errors', () => {
    const logger = new StructuredLoggerService();
    const scrubbed = logger.scrubObject({
      api_key: 'sk-test-1',
      'set-cookie': 'sid=abc',
      cron_key: 'secret-cron-value',
      secret_access_key: 'aws-secret',
      audit_hmac_secret: 'hmac-secret',
      database_url: 'postgresql://u:p@host/db',
      err: new Error('Failed https://user:secret@example.com/hook?token=abc re_1234567890abcdef1234 Cookie: sid=xyz Basic dXNlcjpwYXNz'),
      note: 'rediss://user:pass@redis.example.com:6379 sk-1234567890abcdef1234 ghp_12345678901234567890 eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signature123456',
    });
    expect(scrubbed?.api_key).toBe('[REDACTED]');
    expect(scrubbed?.['set-cookie']).toBe('[REDACTED]');
    expect(scrubbed?.cron_key).toBe('[REDACTED]');
    expect(scrubbed?.secret_access_key).toBe('[REDACTED]');
    expect(scrubbed?.audit_hmac_secret).toBe('[REDACTED]');
    expect(scrubbed?.database_url).toBe('[REDACTED]');
    expect(scrubbed?.err?.message).not.toContain('user:secret');
    expect(scrubbed?.err?.message).not.toContain('re_1234567890abcdef1234');
    expect(scrubbed?.err?.message).not.toContain('sid=xyz');
    expect(scrubbed?.err?.message).not.toContain('dXNlcjpwYXNz');
    expect(logger.scrubString('Cookie: a=1; b=secret2')).toBe('Cookie: [REDACTED]');
    expect(scrubbed?.note).not.toContain('pass@redis.example.com');
    expect(scrubbed?.note).toContain('[REDACTED_DSN]');
    expect(scrubbed?.note).toContain('[REDACTED_SECRET]');
    expect(scrubbed?.note).toContain('[REDACTED_JWT]');
  });

  it('QueueService uses createdAt lag, ISO-week digest key, BullMQ summary metrics, and marks timed-out jobs DEAD', async () => {
    const tenMinutesAgo = new Date(Date.now() - 600_000);
    const jobRepo: any = {
      count: vi.fn().mockResolvedValue(2),
      findOne: vi
        .fn()
        .mockResolvedValueOnce({ createdAt: tenMinutesAgo, runAt: new Date() })
        .mockResolvedValueOnce(null),
      create: vi.fn((x: any) => ({ id: 'job-1', ...x })),
      save: vi.fn(async (x: any) => x),
    };
    const q = new QueueService(jobRepo);
    const metrics: any = await q.getMetrics();
    expect(metrics.summary.oldestPendingAgeSeconds).toBeGreaterThanOrEqual(590);

    await q.addDigestJob({ lookaheadDays: 14, scheduledTime: '2026-12-28T08:00:00.000Z' });
    expect(jobRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        idempotencyKey: `weekly-digest:${formatIsoWeekKey(new Date('2026-12-28T08:00:00.000Z'))}`,
      }),
    );

    // Timeout marks job DEAD (no concurrent zombie retry) and aborts processor signal
    vi.useFakeTimers();
    try {
      process.env.JOB_EXECUTION_TIMEOUT_MS = '5000';
      let aborted = false;
      const timeoutJob: any = {
        id: 'job-timeout',
        queueName: 'digest',
        jobName: 'run',
        payload: {},
        status: 'QUEUED',
        attempts: 0,
        maxAttempts: 3,
        runAt: new Date(Date.now() - 1000),
      };
      const timeoutRepo: any = {
        find: vi.fn().mockResolvedValue([timeoutJob]),
        save: vi.fn(async (x: any) => x),
      };
      const q2 = new QueueService(timeoutRepo);
      q2.registerProcessor('digest', async (_job, signal) => {
        await new Promise<void>((resolve) => {
          signal?.addEventListener('abort', () => {
            aborted = true;
            resolve();
          });
        });
      });
      const pendingRun = q2.processPendingDatabaseJobs(1);
      await vi.advanceTimersByTimeAsync(5_500);
      await pendingRun;
      expect(aborted).toBe(true);
      expect(timeoutJob.status).toBe('DEAD');
      expect(timeoutJob.lastError).toMatch(/timed out/i);
    } finally {
      vi.useRealTimers();
    }

    // Verify direct Redis BullMQ summary aggregation:
    (q as any).isRedisAvailable = true;
    (q as any).ingestionQueue = {
      getJobCounts: vi.fn().mockResolvedValue({ active: 1, completed: 2, failed: 3, delayed: 4, waiting: 5 }),
      getWaiting: vi.fn().mockResolvedValue([{ timestamp: Date.now() - 120_000 }]),
    };
    const redisMetrics: any = await q.getMetrics();
    expect(redisMetrics.summary.queued).toBe(9);
    expect(redisMetrics.summary.running).toBe(1);
    expect(redisMetrics.summary.dead).toBe(3);
    expect(redisMetrics.summary.oldestPendingAgeSeconds).toBeGreaterThanOrEqual(115);
  });

  it('DeadlineDigestWorker keyset-paginates ordered non-archived bookmarks and isolates per-recipient errors', async () => {
    const emailService: any = {
      sendWeeklyDeadlineDigest: vi
        .fn()
        .mockRejectedValueOnce(new Error('Resend 429'))
        .mockResolvedValueOnce({ status: 'sent' }),
    };
    const bookmarkFind = vi
      .fn()
      .mockResolvedValueOnce([
        { id: 'bm-1', user: { id: 'u1', email: 'u1@mit.edu', fullName: 'Ada' }, opportunity: { id: 'o1' } },
        { id: 'bm-2', user: { id: 'u2', email: 'u2@mit.edu', fullName: 'Grace' }, opportunity: { id: 'o2' } },
      ]);

    const worker = new DeadlineDigestWorker(
      { count: vi.fn().mockResolvedValue(2) } as any,
      { find: bookmarkFind } as any,
      {} as any,
      emailService,
      { registerProcessor: vi.fn(), addDigestJob: vi.fn() } as any,
    );
    const summary = await worker.runWeeklyDeadlineDigest(14);
    expect(bookmarkFind).toHaveBeenCalledWith(
      expect.objectContaining({
        order: { id: 'ASC' },
        where: expect.objectContaining({
          opportunity: expect.objectContaining({ isArchived: false }),
        }),
      }),
    );
    expect(summary.failedRecipients).toBe(1);
    expect(summary.scholarsWithDeadlines).toBe(1);
    expect(summary.totalDeadlinesNotified).toBe(1);
    expect(emailService.sendWeeklyDeadlineDigest).not.toHaveBeenCalledWith(
      'scholar@cambium.edu',
      expect.anything(),
      expect.anything(),
    );
  });

  it('RedisService classifies TLS error codes and reports unconfigured cleanly in production', async () => {
    process.env.NODE_ENV = 'production';
    delete process.env.REDIS_URL;
    delete process.env.REDIS_HOST;
    const redis = new RedisService();
    await redis.onModuleInit();
    const info = await redis.getHealthInfo();
    expect(info.status).toBe('IN_MEMORY_FALLBACK');
    expect(info.reason).toBe('unconfigured');

    expect((redis as any).classifyErrorReason({ code: 'UNABLE_TO_VERIFY_LEAF_SIGNATURE', message: 'fail' })).toBe('tls_error');
    expect((redis as any).classifyErrorReason({ code: 'EPROTO', message: 'protocol' })).toBe('tls_error');
    await redis.onModuleDestroy();
  });

  it('AlertEvaluatorService & AlertNotifierService block full SSRF range, prevent cooldown poisoning, reject redirects, and handle NaN cooldown', async () => {
    const evaluator = new AlertEvaluatorService();
    const alerts = evaluator.evaluate({
      totalRequests: 0,
      errorRatePercent: 0,
      p95LatencyMs: 0,
      activeConnections: 1,
      maxConnections: 50,
      redisStatus: 'degraded',
      redisReason: 'connection_failed',
      latestBackupAgeHours: 80,
      latestArchiveCronAgeDays: null, // never run must still alert!
      openCircuitBreakers: ['gemini'],
      storageDurable: false,
      isProduction: true,
    });
    const ids = alerts.map((a) => a.id);
    expect(ids).toContain('REDIS_DEGRADED');
    expect(ids).toContain('BACKUP_STALE_OR_MISSING');
    expect(ids).toContain('CRON_JOB_MISSED');
    expect(ids).toContain('STORAGE_NON_DURABLE');
    expect(alerts.find((a) => a.id === 'DB_SATURATION_OR_LOCKS')).toBeUndefined();
    expect(alerts.find((a) => a.id === 'CIRCUIT_BREAKER_OPEN')?.runbookId).toBe('RB-OBS-07');

    // SSRF validation matrix
    for (const bad of [
      'http://169.254.169.254/latest/meta-data',
      'http://127.0.0.1:8080/hook',
      'http://localhost/hook',
      'http://10.0.0.5/hook',
      'http://192.168.1.1/hook',
      'http://[::1]/hook',
      'http://[::ffff:127.0.0.1]/hook',
      'http://[::ffff:7f00:1]/hook',
      'https://user:pass@hooks.example.com/hook',
    ]) {
      expect(validateAlertWebhookUrl(bad, false)).toBeNull();
    }
    expect(validateAlertWebhookUrl('http://hooks.example.com/hook', true)).toBeNull();

    const cancel = vi.fn().mockResolvedValue(undefined);
    const fetchSpy = vi.fn().mockResolvedValue({ ok: true, status: 200, body: { cancel } });
    global.fetch = fetchSpy as any;
    process.env.ALERT_COOLDOWN_MS = 'NaN';
    const logger = new StructuredLoggerService();
    const emitSpy = vi.spyOn(logger, 'emit');
    const notifier = new AlertNotifierService(logger);
    const safeLookup = vi.fn().mockResolvedValue([{ address: '93.184.216.34' }]);

    // Blocked webhook logs ERROR, fails cleanly, and does NOT poison cooldown
    const ssrfRes = await notifier.dispatchAlerts(alerts, {
      webhookUrl: 'http://[::ffff:169.254.169.254]/latest',
      nowMs: 1_000_000,
      lookup: safeLookup,
    });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(ssrfRes.failed).toBe(5);
    expect(emitSpy).toHaveBeenCalledWith(
      expect.objectContaining({ errorCategory: 'ALERT_WEBHOOK_URL_BLOCKED' }),
    );

    // DNS rebinding to loopback must also be rejected
    const rebindRes = await notifier.dispatchAlerts(alerts, {
      webhookUrl: 'https://rebind.example.com/hook',
      nowMs: 1_100_000,
      lookup: vi.fn().mockResolvedValue([{ address: '127.0.0.1' }]),
    });
    expect(rebindRes.failed).toBe(5);
    expect(fetchSpy).not.toHaveBeenCalled();

    // Valid HTTPS webhook sends with redirect: 'error', cancels body, and deduplicates inside cooldown
    const first = await notifier.dispatchAlerts(alerts, {
      webhookUrl: 'https://hooks.example.com/cambium',
      nowMs: 2_000_000,
      lookup: safeLookup,
    });
    expect(first.sent).toBe(5);
    expect(fetchSpy).toHaveBeenCalledWith(
      'https://hooks.example.com/cambium',
      expect.objectContaining({ redirect: 'error' }),
    );
    expect(cancel).toHaveBeenCalledTimes(5);

    const second = await notifier.dispatchAlerts(alerts, {
      webhookUrl: 'https://hooks.example.com/cambium',
      nowMs: 2_005_000,
      lookup: safeLookup,
    });
    expect(second.sent).toBe(0);
    expect(second.suppressed).toBe(5);
  });

  it('AnalyticsController & TelemetryController enforce SuperAdmin RBAC, surface alertCheckErrors, and validate org UUID', async () => {
    const reflector = new Reflector();
    expect(reflector.get(ROLES_KEY, AnalyticsController.prototype.getEngineeringDashboard)).toEqual([
      UserRole.SUPER_ADMIN,
    ]);
    expect(reflector.get(ROLES_KEY, AnalyticsController.prototype.getAiDashboard)).toEqual([
      UserRole.SUPER_ADMIN,
    ]);
    expect(reflector.get(ROLES_KEY, TelemetryController)).toEqual([UserRole.SUPER_ADMIN]);

    const query = vi
      .fn()
      .mockRejectedValueOnce(new Error('pg_stat denied'))
      .mockRejectedValueOnce(new Error('backup_runs denied'))
      .mockResolvedValueOnce([{ oid: 123 }]) // background_jobs exists
      .mockResolvedValueOnce([]); // zero rows -> CRON_JOB_MISSED!
    const ctrl = new AnalyticsController(
      { getRecentClientErrors: vi.fn().mockResolvedValue([]) } as any,
      { getSummary: vi.fn().mockResolvedValue({ totalCalls: 0, outcomes: { fallbackRatePct: 0, failureRatePct: 0 } }) } as any,
      new AlertEvaluatorService(),
      undefined,
      undefined,
      undefined,
      { isInitialized: true, query } as any,
      undefined,
      undefined,
      undefined,
      undefined,
      new StructuredLoggerService(),
    );

    const dash = await ctrl.getEngineeringDashboard();
    expect(dash.alertCheckErrors).toEqual(['pg_stat_activity_unavailable', 'backup_runs_query_failed']);
    expect(dash.alerts.map((a) => a.id)).toContain('CRON_JOB_MISSED');

    await expect(
      ctrl.getInstitutionalDashboard(
        { id: 'sa', role: UserRole.SUPER_ADMIN, organizationId: null },
        'not-a-uuid',
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('validateStartupEnvironment enforces AUDIT_HMAC_SECRET, CRON_API_KEY_SHA256, ALERT_WEBHOOK_URL, REDIS_URL, CORS wildcard, and S3 creds', () => {
    const base = {
      NODE_ENV: 'production',
      JWT_SECRET: 'a'.repeat(40),
      JWT_REFRESH_SECRET: 'b'.repeat(40),
      AUDIT_HMAC_SECRET: 'c'.repeat(40),
      DATABASE_URL: 'postgresql://u:p@db.example.com/cambium',
      CORS_ORIGIN: 'https://cambium-research.vercel.app',
    };

    expect(() => validateStartupEnvironment({ ...base, AUDIT_HMAC_SECRET: undefined })).toThrow(/AUDIT_HMAC_SECRET/);
    expect(() => validateStartupEnvironment({ ...base, ARTIFACT_STORAGE_BACKEND: 's3' })).toThrow(/ARTIFACT_S3_ENDPOINT/);
    expect(() => validateStartupEnvironment({ ...base, CRON_API_KEY: 'too-short' })).toThrow(/CRON_API_KEY/);
    expect(() => validateStartupEnvironment({ ...base, CRON_API_KEY_SHA256: 'bad-hash' })).toThrow(/CRON_API_KEY_SHA256/);
    expect(() => validateStartupEnvironment({ ...base, ALERT_WEBHOOK_URL: 'http://127.0.0.1/hook' })).toThrow(/ALERT_WEBHOOK_URL/);
    expect(() => validateStartupEnvironment({ ...base, REDIS_URL: 'http://redis.example.com' })).toThrow(/REDIS_URL/);
    expect(() => validateStartupEnvironment({ ...base, CORS_ORIGIN: 'https://a.com, *' })).toThrow(/CORS_ORIGIN/);
    expect(() => validateStartupEnvironment({ ...base, DATABASE_URL: undefined, POSTGRES_HOST: '   ', POSTGRES_DB: 'db', POSTGRES_USER: 'u' })).toThrow(/database configuration/);
  });
});
