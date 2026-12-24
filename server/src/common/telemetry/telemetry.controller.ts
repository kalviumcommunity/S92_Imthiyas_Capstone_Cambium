import { Controller, Get, Header, Inject, Optional, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { DataSource } from 'typeorm';
import { TelemetryService } from './telemetry.service';
import { JwtAuthGuard } from '../../modules/auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../modules/auth/guards/roles.guard';
import { Roles } from '../../modules/auth/decorators/roles.decorator';
import { UserRole } from '../../modules/users/entities/user.entity';

@ApiTags('Telemetry & Observability')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(
  UserRole.SUPER_ADMIN,
  UserRole.RD_DIRECTOR,
  UserRole.UNIVERSITY_LEADERSHIP,
  UserRole.COMPLIANCE_OFFICER,
)
@Controller(['api/telemetry', 'api/v1/telemetry'])
export class TelemetryController {
  constructor(
    private readonly telemetryService: TelemetryService,
    @Optional() @Inject(DataSource) private readonly dataSource?: DataSource,
  ) {}

  private async measureDbHealth(): Promise<{ up: number; pingLatencyMs: number }> {
    if (!this.dataSource?.isInitialized) {
      return { up: 0, pingLatencyMs: -1 };
    }
    const start = Date.now();
    try {
      await this.dataSource.query('SELECT 1');
      return { up: 1, pingLatencyMs: Date.now() - start };
    } catch {
      return { up: 0, pingLatencyMs: -1 };
    }
  }

  @Get('slis')
  @ApiOperation({ summary: 'Retrieve live Four Golden Signals & DB ping SLI snapshot (Milestone 03)' })
  @ApiResponse({ status: 200, description: 'Live SLI metrics for operational review' })
  async getSlis() {
    const metrics = this.telemetryService.getMetrics();
    const db = await this.measureDbHealth();
    return {
      success: true,
      observedAt: new Date().toISOString(),
      slis: {
        requestTotal: metrics.totalRequests,
        errorRatePercent: metrics.errorRatePercent,
        p50LatencyMs: metrics.p50LatencyMs,
        p95LatencyMs: metrics.p95LatencyMs,
        p99LatencyMs: metrics.p99LatencyMs,
        dbUp: Boolean(db.up),
        dbPingLatencyMs: db.pingLatencyMs,
        uptimeSeconds: metrics.uptimeSeconds,
      },
    };
  }

  @Get('metrics')
  @ApiOperation({ summary: 'Retrieve high-level latency percentiles (p50, p90, p95, p99) and request metrics' })
  @ApiResponse({ status: 200, description: 'Calculated distributed telemetry metrics' })
  getMetrics() {
    return this.telemetryService.getMetrics();
  }

  @Get('prometheus')
  @Header('Content-Type', 'text/plain; version=0.0.4; charset=utf-8')
  @ApiOperation({ summary: 'RBAC-gated Prometheus exposition format telemetry scrape endpoint' })
  @ApiResponse({ status: 200, description: 'Prometheus text metrics exposition payload' })
  async getPrometheusMetrics(): Promise<string> {
    const m = this.telemetryService.getMetrics();
    const db = await this.measureDbHealth();
    return [
      '# HELP cambium_http_requests_total Total recorded request spans.',
      '# TYPE cambium_http_requests_total counter',
      `cambium_http_requests_total ${m.totalRequests}`,
      '# HELP cambium_http_errors_total Total recorded error spans.',
      '# TYPE cambium_http_errors_total counter',
      `cambium_http_errors_total ${m.totalErrors}`,
      '# HELP cambium_http_error_rate_percent Current request error rate percentage.',
      '# TYPE cambium_http_error_rate_percent gauge',
      `cambium_http_error_rate_percent ${m.errorRatePercent}`,
      '# HELP cambium_http_latency_ms HTTP latency percentile gauges in milliseconds.',
      '# TYPE cambium_http_latency_ms gauge',
      `cambium_http_latency_ms{quantile="0.5"} ${m.p50LatencyMs}`,
      `cambium_http_latency_ms{quantile="0.9"} ${m.p90LatencyMs}`,
      `cambium_http_latency_ms{quantile="0.95"} ${m.p95LatencyMs}`,
      `cambium_http_latency_ms{quantile="0.99"} ${m.p99LatencyMs}`,
      '# HELP cambium_db_up PostgreSQL connectivity gauge (1=up, 0=down).',
      '# TYPE cambium_db_up gauge',
      `cambium_db_up ${db.up}`,
      '# HELP cambium_db_ping_latency_ms PostgreSQL SELECT 1 ping latency in milliseconds.',
      '# TYPE cambium_db_ping_latency_ms gauge',
      `cambium_db_ping_latency_ms ${db.pingLatencyMs}`,
      '# HELP cambium_active_spans Current active tracing spans.',
      '# TYPE cambium_active_spans gauge',
      `cambium_active_spans ${m.activeSpansCount}`,
      '# HELP cambium_uptime_seconds Process uptime in seconds.',
      '# TYPE cambium_uptime_seconds gauge',
      `cambium_uptime_seconds ${m.uptimeSeconds}`,
      '',
    ].join('\n');
  }

  @Get('traces')
  @ApiOperation({ summary: 'Retrieve recent distributed tracing spans and hierarchy' })
  @ApiResponse({ status: 200, description: 'Recent in-memory trace spans' })
  getTraces(@Query('limit') limit?: string) {
    const rawLimit = limit ? parseInt(limit, 10) : 50;
    const parsedLimit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 200) : 50;
    return this.telemetryService.getRecentSpans(parsedLimit);
  }

  @Get('otlp/v1/traces')
  @ApiOperation({ summary: 'Export traces in OpenTelemetry OTLP JSON format (Jaeger / Tempo / Grafana)' })
  @ApiResponse({ status: 200, description: 'OTLP JSON trace payload' })
  getOtlpTraces() {
    return this.telemetryService.getOtlpPayload();
  }
}
