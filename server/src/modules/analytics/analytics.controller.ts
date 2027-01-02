import {
  Controller,
  Get,
  Post,
  Body,
  Query,
  Headers,
  HttpCode,
  HttpStatus,
  UseGuards,
  Optional,
  ForbiddenException,
  BadRequestException,
  OnModuleInit,
  OnModuleDestroy,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { DataSource } from 'typeorm';
import { ProductAnalyticsService } from './product-analytics.service';
import { AiObservabilityService } from './ai-observability.service';
import { AlertEvaluatorService } from './alert-evaluator.service';
import { AlertNotifierService } from './alert-notifier.service';
import { runDeterministicRagEvaluation } from './ai-eval-dataset';
import { RecordClientErrorDto, RecordClientEventDto } from './dto/analytics.dto';
import { JwtAuthGuard, AuthenticatedUser } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { UserRole } from '../users/entities/user.entity';
import { TelemetryService } from '../../common/telemetry/telemetry.service';
import { QueueService } from '../../common/queues/queue.service';
import { CircuitBreakerService } from '../../common/resilience/circuit-breaker.service';
import { RedisService } from '../../common/redis/redis.service';
import { UploadService } from '../upload/upload.service';
import { PrivacyService } from '../privacy/privacy.service';
import { StructuredLoggerService } from '../../common/logging/structured-logger.service';
import { withRlsContext } from '../../database/rls-context.util';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@ApiTags('Product Analytics & Observability')
@Controller('api/v1')
export class AnalyticsController implements OnModuleInit, OnModuleDestroy {
  private alertEvalTimer: NodeJS.Timeout | null = null;
  private isEvaluatingAlerts = false;

  constructor(
    private readonly productAnalytics: ProductAnalyticsService,
    private readonly aiObservability: AiObservabilityService,
    private readonly alertEvaluator: AlertEvaluatorService,
    @Optional() private readonly telemetryService?: TelemetryService,
    @Optional() private readonly queueService?: QueueService,
    @Optional() private readonly circuitBreaker?: CircuitBreakerService,
    @Optional() private readonly dataSource?: DataSource,
    @Optional() private readonly privacyService?: PrivacyService,
    @Optional() private readonly redisService?: RedisService,
    @Optional() private readonly uploadService?: UploadService,
    @Optional() private readonly alertNotifier?: AlertNotifierService,
    @Optional() private readonly structuredLogger?: StructuredLoggerService,
  ) {}

  onModuleInit() {
    if (process.env.NODE_ENV === 'test' || process.env.ALERT_EVAL_ENABLED === 'false') return;
    if (!this.alertNotifier) return;
    const rawInterval = Number.parseInt(process.env.ALERT_EVAL_INTERVAL_MS || '300000', 10);
    const intervalMs = Number.isFinite(rawInterval) && rawInterval >= 60_000 ? rawInterval : 300_000;
    this.alertEvalTimer = setInterval(() => {
      if (this.isEvaluatingAlerts) return;
      this.isEvaluatingAlerts = true;
      this.collectEngineeringSnapshot()
        .then((snapshot) =>
          snapshot.alerts.length > 0 ? this.alertNotifier?.dispatchAlerts(snapshot.alerts) : undefined,
        )
        .catch((err) => {
          this.structuredLogger?.emit({
            severity: 'WARN',
            operation: 'alert.background_eval_failed',
            errorCategory: 'ALERT_EVAL_ERROR',
            message: err?.message || String(err),
          });
        })
        .finally(() => {
          this.isEvaluatingAlerts = false;
        });
    }, intervalMs);
    this.alertEvalTimer.unref?.();
  }

  onModuleDestroy() {
    if (this.alertEvalTimer) {
      clearInterval(this.alertEvalTimer);
      this.alertEvalTimer = null;
    }
  }

  @Get('analytics/dashboards/product')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(
    UserRole.SUPER_ADMIN,
    UserRole.RD_DIRECTOR,
    UserRole.UNIVERSITY_LEADERSHIP,
    UserRole.COMPLIANCE_OFFICER,
  )
  @ApiOperation({
    summary: 'Product analytics dashboard: DAU/WAU/MAU, activation, funnels & cohort retention (TEST/SYSTEM excluded)',
  })
  async getProductDashboard(@Query('windowDays') windowDays?: string) {
    const parsedDays = Math.min(90, Math.max(1, Number(windowDays) || 30));
    return this.productAnalytics.getProductDashboardMetrics(parsedDays);
  }

  private async collectEngineeringSnapshot() {
    const alertCheckErrors: string[] = [];
    const telemetry = this.telemetryService?.getMetrics() || {
      totalRequests: 0,
      totalErrors: 0,
      errorRatePercent: 0,
      p50LatencyMs: 0,
      p90LatencyMs: 0,
      p95LatencyMs: 0,
      p99LatencyMs: 0,
      activeSpansCount: 0,
      recordedTracesCount: 0,
      uptimeSeconds: Math.floor(process.uptime()),
    };

    const rawPoolMax = Number.parseInt(process.env.DB_POOL_MAX || '20', 10);
    const maxConnections = Number.isFinite(rawPoolMax) && rawPoolMax > 0 ? rawPoolMax : 20;

    const [queueMetrics, dbStatsResult, aiSummary, redisHealth, backupAgeResult, cronAgeResult] =
      await Promise.all([
        this.queueService
          ? this.queueService.getMetrics()
          : Promise.resolve<any>({
              mode: 'unavailable',
              summary: { queued: 0, running: 0, completed: 0, dead: 0, oldestPendingAgeSeconds: 0 },
            }),
        this.dataSource?.isInitialized
          ? this.dataSource
              .query(
                `SELECT
                   COUNT(*) FILTER (WHERE state = 'active')::int AS active,
                   COUNT(*) FILTER (WHERE state = 'idle')::int AS idle,
                   COUNT(*) FILTER (WHERE wait_event_type = 'Lock')::int AS locks,
                   COUNT(*) FILTER (WHERE state = 'active' AND now() - query_start > interval '1 second')::int AS slow
                 FROM pg_stat_activity WHERE datname = current_database()`,
              )
              .then((rows) => ({ ok: true as const, rows }))
              .catch((err: any) => ({ ok: false as const, err }))
          : Promise.resolve(null),
        this.aiObservability.getSummary(24),
        this.redisService ? this.redisService.getHealthInfo() : Promise.resolve(null),
        this.dataSource?.isInitialized
          ? (async (): Promise<{ age: number | null | undefined; err?: string }> => {
              try {
                const bReg = await this.dataSource!.query(
                  `SELECT to_regclass('public.backup_runs') AS oid`,
                );
                if (!bReg?.[0]?.oid) return { age: undefined };
                const queryBackupRuns = (runner: { query: (sql: string) => Promise<any> }) =>
                  runner.query(
                    `SELECT verified_at, completed_at FROM backup_runs
                     WHERE lifecycle_state IN ('VERIFIED', 'COMPLETED', 'RETAINED')
                     ORDER BY COALESCE(verified_at, completed_at) DESC LIMIT 1`,
                  );
                const bRows =
                  typeof this.dataSource!.transaction === 'function'
                    ? await withRlsContext(
                        this.dataSource!,
                        { userId: 'system-health-monitor', role: UserRole.SUPER_ADMIN },
                        queryBackupRuns,
                      )
                    : await queryBackupRuns(this.dataSource!);
                const ts = bRows?.[0]?.verified_at || bRows?.[0]?.completed_at;
                return {
                  age: ts
                    ? Number(((Date.now() - new Date(ts).getTime()) / 3_600_000).toFixed(2))
                    : null,
                };
              } catch (err: any) {
                this.structuredLogger?.emit({
                  severity: 'WARN',
                  operation: 'analytics.backup_runs_check_failed',
                  errorCategory: 'ALERT_CHECK_DEGRADED',
                  message: err?.message || String(err),
                });
                return { age: undefined, err: 'backup_runs_query_failed' };
              }
            })()
          : Promise.resolve<{ age: number | null | undefined; err?: string }>({ age: undefined }),
        this.dataSource?.isInitialized
          ? (async (): Promise<{ age: number | null | undefined; err?: string }> => {
              try {
                const jReg = await this.dataSource!.query(
                  `SELECT to_regclass('public.background_jobs') AS oid`,
                );
                if (!jReg?.[0]?.oid) return { age: undefined };
                const jRows = await this.dataSource!.query(
                  `SELECT completed_at FROM background_jobs
                   WHERE queue_name = 'cron' AND job_name = 'archive-expired' AND status = 'COMPLETED'
                   ORDER BY completed_at DESC LIMIT 1`,
                );
                return {
                  age: jRows?.[0]?.completed_at
                    ? (Date.now() - new Date(jRows[0].completed_at).getTime()) / 86_400_000
                    : null,
                };
              } catch (err: any) {
                this.structuredLogger?.emit({
                  severity: 'WARN',
                  operation: 'analytics.cron_check_failed',
                  errorCategory: 'ALERT_CHECK_DEGRADED',
                  message: err?.message || String(err),
                });
                return { age: undefined, err: 'background_jobs_cron_check_failed' };
              }
            })()
          : Promise.resolve<{ age: number | null | undefined; err?: string }>({ age: undefined }),
      ]);

    let activeConnections = 0;
    let idleConnections = 0;
    let waitingLocksCount = 0;
    let slowQueriesCount = 0;
    if (dbStatsResult) {
      if (dbStatsResult.ok && dbStatsResult.rows?.[0]) {
        activeConnections = Number(dbStatsResult.rows[0].active || 0);
        idleConnections = Number(dbStatsResult.rows[0].idle || 0);
        waitingLocksCount = Number(dbStatsResult.rows[0].locks || 0);
        slowQueriesCount = Number(dbStatsResult.rows[0].slow || 0);
      } else if (!dbStatsResult.ok) {
        alertCheckErrors.push('pg_stat_activity_unavailable');
        this.structuredLogger?.emit({
          severity: 'WARN',
          operation: 'analytics.pg_stat_activity_failed',
          errorCategory: 'ALERT_CHECK_DEGRADED',
          message: dbStatsResult.err?.message || String(dbStatsResult.err),
        });
      }
    }
    if (backupAgeResult.err) alertCheckErrors.push(backupAgeResult.err);
    if (cronAgeResult.err) alertCheckErrors.push(cronAgeResult.err);

    const breakers = this.circuitBreaker?.getAllBreakers() || {};
    const openCircuitBreakers = Object.entries(breakers)
      .filter(([, b]) => b.state === 'OPEN')
      .map(([name]) => name);

    const storageStatus = this.uploadService ? this.uploadService.getStorageStatus() : null;
    const latestBackupAgeHours = backupAgeResult.age;
    const latestArchiveCronAgeDays = cronAgeResult.age;

    const alerts = this.alertEvaluator.evaluate({
      totalRequests: telemetry.totalRequests,
      errorRatePercent: telemetry.errorRatePercent,
      p95LatencyMs: telemetry.p95LatencyMs,
      activeConnections,
      maxConnections,
      activeLocks: waitingLocksCount,
      slowQueriesCount,
      oldestPendingJobAgeSeconds: queueMetrics?.summary?.oldestPendingAgeSeconds || 0,
      deadJobsCount: queueMetrics?.summary?.dead || 0,
      openCircuitBreakers,
      aiCallsCount: aiSummary.totalCalls,
      aiFailureOrFallbackRatePct:
        aiSummary.outcomes.fallbackRatePct + aiSummary.outcomes.failureRatePct,
      ...(redisHealth
        ? {
            redisStatus: redisHealth.status === 'CONNECTED' ? 'connected' : 'degraded',
            redisReason: redisHealth.reason,
          }
        : {}),
      ...(latestBackupAgeHours !== undefined ? { latestBackupAgeHours } : {}),
      ...(latestArchiveCronAgeDays !== undefined ? { latestArchiveCronAgeDays } : {}),
      ...(storageStatus ? { storageDurable: storageStatus.durable } : {}),
      isProduction: process.env.NODE_ENV === 'production',
    });

    return {
      telemetry,
      database: {
        connected: Boolean(this.dataSource?.isInitialized),
        maxConnections,
        activeConnections,
        idleConnections,
        waitingLocksCount,
        slowQueriesCount,
      },
      redisHealth,
      storageStatus,
      queueMetrics,
      breakers,
      alerts,
      alertCheckErrors,
    };
  }

  @Get('analytics/dashboards/engineering')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({
    summary: 'Engineering observability dashboard: API latency, DB connections/locks, queue lag, circuit breakers & alerts (SuperAdmin only)',
  })
  async getEngineeringDashboard() {
    const snapshot = await this.collectEngineeringSnapshot();
    const clientErrors = await this.productAnalytics.getRecentClientErrors(20);

    // Non-blocking dispatch so slow webhooks never hit RequestTimeoutInterceptor on dashboard load.
    if (this.alertNotifier && snapshot.alerts.length > 0) {
      void this.alertNotifier.dispatchAlerts(snapshot.alerts).catch(() => {});
    }

    return {
      generatedAt: new Date().toISOString(),
      telemetry: snapshot.telemetry,
      database: snapshot.database,
      ...(snapshot.redisHealth
        ? { redis: { status: snapshot.redisHealth.status, reason: snapshot.redisHealth.reason } }
        : {}),
      ...(snapshot.storageStatus ? { storage: snapshot.storageStatus } : {}),
      queues: snapshot.queueMetrics,
      circuitBreakers: snapshot.breakers,
      clientErrors,
      alerts: snapshot.alerts,
      ...(snapshot.alertCheckErrors.length > 0 ? { alertCheckErrors: snapshot.alertCheckErrors } : {}),
    };
  }

  @Get('analytics/dashboards/ai')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({
    summary: 'AI & RAG observability dashboard: live/fallback rates, estimated tokens/cost & versioned eval dataset scores (SuperAdmin only)',
  })
  async getAiDashboard(@Query('windowHours') windowHours?: string) {
    const hours = Math.min(168, Math.max(1, Number(windowHours) || 24));
    const runtime = await this.aiObservability.getSummary(hours);
    const offlineEvaluation = runDeterministicRagEvaluation();
    return {
      generatedAt: new Date().toISOString(),
      runtime,
      offlineEvaluation,
    };
  }

  @Get('analytics/dashboards/institution')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(
    UserRole.SUPER_ADMIN,
    UserRole.RD_DIRECTOR,
    UserRole.UNIVERSITY_LEADERSHIP,
    UserRole.COMPLIANCE_OFFICER,
    UserRole.DEPARTMENT_HEAD,
  )
  @ApiOperation({
    summary: 'Institutional aggregate usage summary strictly isolated to caller organization with k>=3 anonymity threshold',
  })
  async getInstitutionalDashboard(
    @CurrentUser() user: AuthenticatedUser,
    @Query('organizationId') requestedOrgId?: string,
    @Query('windowDays') windowDays?: string,
  ) {
    if (user.role === UserRole.SUPER_ADMIN && requestedOrgId && !UUID_REGEX.test(requestedOrgId)) {
      throw new BadRequestException('organizationId must be a valid UUID.');
    }

    const targetOrgId =
      user.role === UserRole.SUPER_ADMIN && requestedOrgId
        ? requestedOrgId
        : user.organizationId;

    if (!targetOrgId) {
      throw new ForbiddenException(
        'Institutional telemetry requires an organizational affiliation.',
      );
    }

    const parsedDays = Math.min(90, Math.max(1, Number(windowDays) || 30));
    return this.productAnalytics.getInstitutionalUsageSummary(targetOrgId, parsedDays);
  }

  @Post('analytics/client-events')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: 'Ingest optional UI interaction events when analytics consent is granted; blocks backend-only events',
  })
  async ingestClientEvent(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RecordClientEventDto,
    @Headers('x-cambium-analytics-consent') consentHeader?: string,
  ) {
    const headerGranted = (consentHeader || '').toLowerCase() === 'granted';
    const dbConsentGranted = this.privacyService
      ? (await this.privacyService.getPreferences(user.id)).optionalAnalyticsConsent
      : true;
    const consentGranted = headerGranted && dbConsentGranted;
    return this.productAnalytics.recordClientInteractionEvent(
      { id: user.id, email: user.email, organizationId: user.organizationId },
      dto,
      consentGranted,
    );
  }

  @Post('observability/client-errors')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: 'Sanitized frontend error boundary telemetry collector (zero PII or tokens persisted)',
  })
  async ingestClientError(@Body() dto: RecordClientErrorDto) {
    const recorded = await this.productAnalytics.recordClientError(dto);
    return {
      accepted: true,
      id: recorded?.id || null,
    };
  }
}
