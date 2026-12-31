import { Controller, Post, Get, Body, HttpCode, HttpStatus, Inject, Optional, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { IngestionService } from './ingestion.service';
import { TriggerIngestionDto } from './dto/trigger-ingestion.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CronOrAdminGuard } from '../auth/guards/cron-or-admin.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '../users/entities/user.entity';
import { StructuredLoggerService } from '../../common/logging/structured-logger.service';
import { DataSource } from 'typeorm';

@ApiTags('Academic Crawlers & Ingestion (BullMQ)')
@ApiBearerAuth()
@Controller('api/v1/ingestion')
export class IngestionController {
  constructor(
    @Inject(IngestionService)
    private readonly ingestionService: IngestionService,
    @Optional() private readonly structuredLogger?: StructuredLoggerService,
    @Optional() private readonly dataSource?: DataSource,
  ) {}

  @Post('trigger')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Trigger automated academic crawler for Grants.gov, OpenAlex, arXiv, Crossref, & DOAJ' })
  @ApiResponse({ status: 200, description: 'Crawler execution finished or enqueued' })
  async triggerCrawl(@Body() body: TriggerIngestionDto) {
    const source = body?.source || 'all';
    const limit = body?.limit ? Math.min(body.limit, 50) : 10;
    const isAsync = body?.async ?? false;

    if (isAsync) {
      const job = await this.ingestionService.triggerAsyncCrawl(source, limit);
      return {
        status: 'enqueued',
        jobId: job.id,
        source,
        limit,
        message: 'Crawl job queued on BullMQ ingestion queue.',
      };
    }

    return this.ingestionService.crawlAndIngest(source, limit);
  }

  @Get('status')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Get crawler metrics, queue status, and historical totals' })
  @ApiResponse({ status: 200, description: 'Current crawler status and queue depth' })
  async getStatus() {
    return this.ingestionService.getStatus();
  }

  @Post('archive-expired')
  @UseGuards(CronOrAdminGuard)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Archive expired research opportunities past their deadline (Cron key or SuperAdmin)' })
  @ApiResponse({ status: 200, description: 'Count of newly archived expired opportunities' })
  async archiveExpired() {
    const startedAtMs = Date.now();
    const startedAtIso = new Date(startedAtMs).toISOString();
    const dayKey = `archive-expired:${startedAtIso.slice(0, 10)}`;

    try {
      const result = await this.ingestionService.archiveExpiredOpportunities();
      const executedAt = new Date().toISOString();

      this.structuredLogger?.emit({
        severity: 'INFO',
        operation: 'cron.archive_expired',
        durationMs: Date.now() - startedAtMs,
        context: { archivedCount: result.archivedCount },
      });

      // Record durable completion heartbeat into background_jobs so CRON_JOB_MISSED alerts work across restarts.
      if (this.dataSource?.isInitialized) {
        try {
          await this.dataSource.query(
            `INSERT INTO background_jobs (queue_name, job_name, payload, idempotency_key, status, attempts, max_attempts, run_at, started_at, completed_at, last_error)
             VALUES ($1, $2, $3::jsonb, $4, 'COMPLETED', 1, 1, $5, $5, NOW(), NULL)
             ON CONFLICT (idempotency_key) WHERE idempotency_key IS NOT NULL
             DO UPDATE SET payload = EXCLUDED.payload, status = 'COMPLETED', completed_at = NOW(), last_error = NULL, attempts = background_jobs.attempts + 1`,
            ['cron', 'archive-expired', JSON.stringify({ archivedCount: result.archivedCount }), dayKey, startedAtIso],
          );
        } catch (hbErr: any) {
          this.structuredLogger?.emit({
            severity: 'WARN',
            operation: 'cron.archive_expired.heartbeat_failed',
            errorCategory: 'HEARTBEAT_WRITE_FAILED',
            message: `Failed to persist archive-expired completion heartbeat: ${hbErr?.message || hbErr}`,
          });
        }
      }

      return {
        status: 'completed',
        archivedCount: result.archivedCount,
        executedAt,
      };
    } catch (err: any) {
      const safeErr = this.structuredLogger
        ? this.structuredLogger.scrubString(err?.message || String(err))
        : String(err?.message || err).slice(0, 300);
      this.structuredLogger?.emit({
        severity: 'ERROR',
        operation: 'cron.archive_expired.failed',
        durationMs: Date.now() - startedAtMs,
        errorCategory: 'CRON_EXECUTION_FAILED',
        message: safeErr,
      });
      if (this.dataSource?.isInitialized) {
        try {
          await this.dataSource.query(
            `INSERT INTO background_jobs (queue_name, job_name, payload, idempotency_key, status, attempts, max_attempts, run_at, started_at, last_error)
             VALUES ($1, $2, '{}'::jsonb, $3, 'FAILED', 1, 1, $4, $4, $5)
             ON CONFLICT (idempotency_key) WHERE idempotency_key IS NOT NULL
             DO UPDATE SET status = 'FAILED', last_error = EXCLUDED.last_error, attempts = background_jobs.attempts + 1`,
            ['cron', 'archive-expired', dayKey, startedAtIso, safeErr],
          );
        } catch (hbErr: any) {
          this.structuredLogger?.emit({
            severity: 'WARN',
            operation: 'cron.archive_expired.heartbeat_failed',
            errorCategory: 'HEARTBEAT_WRITE_FAILED',
            message: `Failed to persist archive-expired failure heartbeat: ${hbErr?.message || hbErr}`,
          });
        }
      }
      throw err;
    }
  }
}
